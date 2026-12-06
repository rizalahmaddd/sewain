import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
    AlertCircleIcon,
    ArrowLeftIcon,
    BanIcon,
    CheckCircleIcon,
    ChevronRightIcon,
    CloseIcon,
    ExternalLinkIcon,
    FileTextIcon,
    LockIcon,
    PrinterIcon,
    RefreshIcon,
    WhatsAppIcon,
} from '@/components/Icons';
import { toast } from '@/components/Toast';
import {
    CopyButton,
    ErrorState,
    SkeletonBlock,
    StatusBadge,
    UnitPhoto,
    categoryLabel,
    transmissionLabel,
} from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import {
    buildCustomerWhatsAppLink,
    formatDateTimeWIB,
    formatDateWithDayID,
    formatRupiah,
    formatThousandsID,
    isPdfUrl,
    normalizePhoneID,
    parseThousandsDigits,
} from '@/lib/format';
import type { AdminBookingDetail, PaymentMethod, SharedPageProps } from '@/types';

interface AdminBookingDetailResponse {
    booking: AdminBookingDetail;
    customer_blacklisted?: boolean;
    customer_blacklist_reason?: string | null;
}

interface Props {
    code: string;
}

type ActiveDialog = 'verify' | 'reject' | 'pickup' | 'return' | 'cancel' | null;

export default function AdminBookingShow({ code }: Props) {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { refreshCounts } = useAdmin();

    const [booking, setBooking] = useState<AdminBookingDetail | null>(null);
    const [customerBlacklisted, setCustomerBlacklisted] = useState(false);
    const [customerBlacklistReason, setCustomerBlacklistReason] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [adminNote, setAdminNote] = useState('');
    const [savingNote, setSavingNote] = useState(false);

    const [dialog, setDialog] = useState<ActiveDialog>(null);
    const [verifyMethod, setVerifyMethod] = useState<PaymentMethod>('transfer');
    const [refundAmountDigits, setRefundAmountDigits] = useState('');
    const [refundError, setRefundError] = useState<string | null>(null);
    const [actionLoading, setActionLoading] = useState(false);

    const [lightboxUrl, setLightboxUrl] = useState<{ url: string; title: string } | null>(null);
    const [proofImgFailed, setProofImgFailed] = useState(false);

    const applyBookingResponse = useCallback((res: AdminBookingDetailResponse) => {
        setBooking(res.booking);
        setAdminNote(res.booking.admin_note ?? '');
        if (res.booking.customer_blacklisted !== undefined || res.customer_blacklisted !== undefined) {
            setCustomerBlacklisted(Boolean(res.booking.customer_blacklisted ?? res.customer_blacklisted));
            setCustomerBlacklistReason(res.booking.customer_blacklist_reason ?? res.customer_blacklist_reason ?? null);
        }
    }, []);

    const fetchDetail = useCallback(
        async (signal?: AbortSignal) => {
            try {
                const res = await apiRequest<AdminBookingDetailResponse>(
                    `/api/admin/bookings/${encodeURIComponent(code)}`,
                    { auth: true, signal },
                );
                setCustomerBlacklisted(Boolean(res.booking.customer_blacklisted ?? res.customer_blacklisted));
                setCustomerBlacklistReason(
                    res.booking.customer_blacklist_reason ?? res.customer_blacklist_reason ?? null,
                );
                applyBookingResponse(res);
                setProofImgFailed(false);
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat detail booking.';
                setError(message);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [code, applyBookingResponse],
    );

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        void fetchDetail(controller.signal);
        return () => controller.abort();
    }, [fetchDetail]);

    useEffect(() => {
        if (!lightboxUrl) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setLightboxUrl(null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [lightboxUrl]);

    async function handleSaveNote(event: React.FormEvent) {
        event.preventDefault();
        if (!booking || savingNote) {
            return;
        }
        setSavingNote(true);
        try {
            const res = await apiRequest<AdminBookingDetailResponse>(
                `/api/admin/bookings/${encodeURIComponent(booking.code)}`,
                {
                    method: 'PATCH',
                    auth: true,
                    body: { admin_note: adminNote.trim() },
                },
            );
            applyBookingResponse(res);
            toast.success('Catatan internal berhasil disimpan.');
        } catch (err: unknown) {
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal menyimpan catatan admin.';
            toast.error(msg);
        } finally {
            setSavingNote(false);
        }
    }

    async function runBookingAction(type: Exclude<ActiveDialog, null>, reason?: string) {
        if (!booking || actionLoading) {
            return;
        }

        let cancelBody: { reason: string; refund_amount?: string } | undefined;
        if (type === 'cancel') {
            cancelBody = { reason: reason || '' };
            if (booking.paid_at) {
                if (refundAmountDigits === '') {
                    setRefundError('Masukkan nominal refund (isi 0 jika tanpa pengembalian dana).');
                    return;
                }
                const refundNumeric = Number(refundAmountDigits);
                const totalNumeric = Number(booking.total_price);
                if (!Number.isFinite(refundNumeric) || refundNumeric < 0) {
                    setRefundError('Nominal refund tidak valid.');
                    return;
                }
                if (Number.isFinite(totalNumeric) && refundNumeric > totalNumeric) {
                    setRefundError(
                        `Nominal refund tidak boleh melebihi total pembayaran (${formatRupiah(booking.total_price)}).`,
                    );
                    return;
                }
                cancelBody.refund_amount = refundNumeric.toFixed(2);
            }
            setRefundError(null);
        }

        setActionLoading(true);
        const encoded = encodeURIComponent(booking.code);

        try {
            let res: AdminBookingDetailResponse;
            if (type === 'verify') {
                res = await apiRequest(`/api/admin/bookings/${encoded}/verification`, {
                    method: 'POST',
                    auth: true,
                    body: { payment_method: verifyMethod },
                });
                toast.success('Pembayaran terkonfirmasi! Jadwal unit kini terkunci.');
            } else if (type === 'reject') {
                res = await apiRequest(`/api/admin/bookings/${encoded}/verification`, {
                    method: 'DELETE',
                    auth: true,
                    body: { reason: reason || '' },
                });
                toast.success('Bukti pembayaran ditolak. Status dikembalikan ke Menunggu Pembayaran.');
            } else if (type === 'pickup') {
                res = await apiRequest(`/api/admin/bookings/${encoded}/pickup`, {
                    method: 'POST',
                    auth: true,
                });
                toast.success('Unit tercatat sudah diambil penyewa.');
            } else if (type === 'return') {
                res = await apiRequest(`/api/admin/bookings/${encoded}/return`, {
                    method: 'POST',
                    auth: true,
                });
                toast.success('Unit telah dikembalikan. Booking selesai.');
            } else {
                res = await apiRequest(`/api/admin/bookings/${encoded}/cancellation`, {
                    method: 'POST',
                    auth: true,
                    body: cancelBody,
                });
                toast.success('Booking berhasil dibatalkan.');
            }

            applyBookingResponse(res);
            setDialog(null);
            void refreshCounts();
        } catch (err: unknown) {
            if (err instanceof ApiRequestError && err.status === 422 && err.fieldErrors.refund_amount?.[0]) {
                setRefundError(err.fieldErrors.refund_amount[0]);
            }
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal memproses aksi booking.';
            toast.error(msg);
            if (err instanceof ApiRequestError && err.status === 409) {
                setDialog(null);
                void fetchDetail();
                void refreshCounts();
            }
        } finally {
            setActionLoading(false);
        }
    }

    const normalizedCustomerPhone = booking ? normalizePhoneID(booking.customer_phone) : '';
    const customerHref = normalizedCustomerPhone
        ? `/admin/customers/${encodeURIComponent(normalizedCustomerPhone)}`
        : '/admin/customers';

    const canVerify = booking?.status === 'waiting_verification' || booking?.status === 'pending_payment';
    const canRejectProof = booking?.status === 'waiting_verification';
    const canPickup = booking?.status === 'confirmed';
    const canReturn = booking?.status === 'ongoing';
    const canCancel =
        booking !== null &&
        booking.status !== 'completed' &&
        booking.status !== 'cancelled' &&
        booking.status !== 'expired';

    return (
        <AdminLayout
            title={`Booking ${code}`}
            subtitle="Detail lengkap pesanan, verifikasi dokumen & pembayaran, dan riwayat status"
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <Link
                        href="/admin/bookings"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <ArrowLeftIcon className="size-4" />
                        Semua Booking
                    </Link>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void fetchDetail()}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <RefreshIcon className="size-3.5 text-slate-500" />
                            Refresh
                        </button>
                        {booking && (
                            <Link
                                href={`/booking/${encodeURIComponent(booking.code)}/print`}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                            >
                                <PrinterIcon className="size-4 text-slate-500" />
                                Cetak Bukti
                            </Link>
                        )}
                    </div>
                </div>
            }
        >
            <Head title={`Detail Booking ${code} | ${shopName}`} />

            {loading ? (
                <div className="space-y-4">
                    <SkeletonBlock className="h-28 rounded-2xl" />
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <SkeletonBlock className="h-64 rounded-2xl" />
                        <SkeletonBlock className="h-64 rounded-2xl" />
                    </div>
                </div>
            ) : error || !booking ? (
                <ErrorState
                    message={error || 'Detail booking tidak ditemukan.'}
                    onRetry={() => {
                        setLoading(true);
                        void fetchDetail();
                    }}
                />
            ) : (
                <div className="space-y-6">
                    {customerBlacklisted && (
                        <div
                            role="alert"
                            className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-4 sm:flex-row sm:items-center"
                        >
                            <div className="flex items-start gap-3">
                                <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                                    <BanIcon className="size-5" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-rose-950">
                                        Penyewa Terdaftar dalam Daftar Hitam
                                    </p>
                                    <p className="mt-0.5 text-xs text-rose-800">
                                        {customerBlacklistReason
                                            ? `Alasan: ${customerBlacklistReason}`
                                            : 'Pelanggan ini diblokir untuk pemesanan online baru.'}
                                    </p>
                                </div>
                            </div>
                            <Link
                                href={customerHref}
                                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 text-xs font-bold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                            >
                                Lihat Profil Pelanggan
                                <ChevronRightIcon className="size-4" />
                            </Link>
                        </div>
                    )}

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="font-mono text-lg font-extrabold text-slate-900">
                                        {booking.code}
                                    </span>
                                    <CopyButton value={booking.code} label="Salin" />
                                    <StatusBadge status={booking.status} />
                                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 uppercase">
                                        {booking.source === 'manual' ? 'Manual' : 'Online'}
                                    </span>
                                </div>
                                <p className="mt-1.5 text-xs text-slate-500">
                                    Dibuat {formatDateTimeWIB(booking.created_at)}
                                    {booking.status === 'pending_payment' && booking.expires_at
                                        ? ` · Batas bayar ${formatDateTimeWIB(booking.expires_at)}`
                                        : ''}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <a
                                    href={buildCustomerWhatsAppLink(booking)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                                >
                                    <WhatsAppIcon className="size-4 text-emerald-600" />
                                    Hubungi via WhatsApp
                                </a>

                                {canVerify && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setVerifyMethod(booking.payment_proof_url ? 'transfer' : 'cash');
                                            setDialog('verify');
                                        }}
                                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-emerald-700"
                                    >
                                        <CheckCircleIcon className="size-4" />
                                        Konfirmasi Pembayaran
                                    </button>
                                )}

                                {canRejectProof && (
                                    <button
                                        type="button"
                                        onClick={() => setDialog('reject')}
                                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                                    >
                                        Tolak Bukti
                                    </button>
                                )}

                                {canPickup && (
                                    <button
                                        type="button"
                                        onClick={() => setDialog('pickup')}
                                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-indigo-700"
                                    >
                                        Tandai Diambil (Pickup)
                                    </button>
                                )}

                                {canReturn && (
                                    <button
                                        type="button"
                                        onClick={() => setDialog('return')}
                                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-xs font-bold text-white shadow-xs hover:bg-slate-800"
                                    >
                                        Tandai Dikembalikan (Selesai)
                                    </button>
                                )}

                                {canCancel && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (booking.paid_at) {
                                                const defaultRefund = Math.round(Number(booking.total_price) * 0.5);
                                                setRefundAmountDigits(
                                                    Number.isFinite(defaultRefund) ? String(defaultRefund) : '0',
                                                );
                                            } else {
                                                setRefundAmountDigits('');
                                            }
                                            setRefundError(null);
                                            setDialog('cancel');
                                        }}
                                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                                    >
                                        Batalkan
                                    </button>
                                )}
                            </div>
                        </div>

                        {booking.rejection_reason && booking.status === 'pending_payment' && (
                            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                                <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-amber-600" />
                                <div>
                                    <span className="font-bold">Bukti sebelumnya ditolak: </span>
                                    <span>{booking.rejection_reason}</span>
                                </div>
                            </div>
                        )}

                        {booking.status === 'cancelled' && (booking.cancel_reason || booking.refund_amount != null) && (
                            <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900">
                                <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                                <div className="space-y-1">
                                    {booking.cancel_reason && (
                                        <p>
                                            <span className="font-bold">Alasan pembatalan: </span>
                                            <span>{booking.cancel_reason}</span>
                                        </p>
                                    )}
                                    {booking.refund_amount != null && (
                                        <p>
                                            <span className="font-bold">Pengembalian dana (refund): </span>
                                            <span className="font-semibold">{formatRupiah(booking.refund_amount)}</span>
                                            {booking.paid_at && (
                                                <span className="text-rose-800">
                                                    {' '}
                                                    · Sisa pendapatan tersimpan:{' '}
                                                    {formatRupiah(
                                                        Math.max(
                                                            0,
                                                            Number(booking.total_price) - Number(booking.refund_amount),
                                                        ),
                                                    )}
                                                </span>
                                            )}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}
                    </section>

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                        <div className="space-y-6 lg:col-span-7">
                            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                                <h2 className="text-sm font-bold text-slate-900">Unit & Jadwal Sewa</h2>
                                <div className="mt-3 flex flex-col gap-4 sm:flex-row">
                                    <div className="w-full overflow-hidden rounded-xl border border-slate-200 sm:w-44 sm:shrink-0">
                                        <UnitPhoto
                                            photoUrl={booking.unit.photo_url}
                                            name={booking.unit.name}
                                            category={booking.unit.category}
                                            className="aspect-[4/3] w-full"
                                        />
                                    </div>
                                    <div className="flex-1 space-y-1.5 text-xs">
                                        <p className="text-base font-bold text-slate-900">{booking.unit.name}</p>
                                        <p className="text-slate-600">
                                            {categoryLabel(booking.unit.category)} ·{' '}
                                            <span className="font-mono font-semibold text-slate-800">
                                                {booking.unit.plate_number}
                                            </span>{' '}
                                            · {transmissionLabel(booking.unit.transmission)} · {booking.unit.seats}{' '}
                                            kursi
                                        </p>
                                        <div className="pt-2">
                                            <p className="text-slate-500">
                                                Ambil:{' '}
                                                <strong className="text-slate-900">
                                                    {formatDateWithDayID(booking.start_on)}, {booking.pickup_time} WIB
                                                </strong>
                                            </p>
                                            <p className="mt-0.5 text-slate-500">
                                                Kembali:{' '}
                                                <strong className="text-slate-900">
                                                    {formatDateWithDayID(booking.end_on)}, {booking.return_time} WIB
                                                </strong>
                                            </p>
                                        </div>
                                        <p className="pt-1 text-sm font-extrabold text-emerald-700">
                                            {formatRupiah(booking.total_price)}{' '}
                                            <span className="text-xs font-normal text-slate-500">
                                                ({booking.days} hari × {formatRupiah(booking.daily_price)})
                                            </span>
                                        </p>
                                    </div>
                                </div>
                            </section>

                            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                                <h2 className="text-sm font-bold text-slate-900">Data Penyewa & Identitas (KTP)</h2>
                                <dl className="mt-3 divide-y divide-slate-100 text-xs sm:text-sm">
                                    <div className="flex justify-between gap-4 py-2">
                                        <dt className="text-slate-500">Nama Lengkap</dt>
                                        <dd className="text-right font-semibold text-slate-900">
                                            <Link
                                                href={customerHref}
                                                className="inline-flex items-center gap-1 text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                            >
                                                <span>{booking.customer_name}</span>
                                                <ChevronRightIcon className="size-3.5 shrink-0" />
                                            </Link>
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-4 py-2">
                                        <dt className="text-slate-500">No. WhatsApp</dt>
                                        <dd className="text-right font-medium text-slate-900">
                                            <Link
                                                href={customerHref}
                                                className="font-mono text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                            >
                                                {booking.customer_phone}
                                            </Link>
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-4 py-2">
                                        <dt className="text-slate-500">Email</dt>
                                        <dd className="text-slate-800">{booking.customer_email || '-'}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4 py-2">
                                        <dt className="text-slate-500">NIK KTP</dt>
                                        <dd className="font-mono font-semibold text-slate-900">
                                            {booking.id_number || '-'}
                                        </dd>
                                    </div>
                                    {booking.notes && (
                                        <div className="flex justify-between gap-4 py-2">
                                            <dt className="text-slate-500">Catatan Penyewa</dt>
                                            <dd className="max-w-xs text-right text-slate-700">{booking.notes}</dd>
                                        </div>
                                    )}
                                </dl>

                                <div className="mt-4">
                                    <p className="text-xs font-semibold text-slate-700">Foto KTP</p>
                                    {booking.identity_photo_url ? (
                                        <div className="mt-2 flex flex-col items-start gap-2">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setLightboxUrl({
                                                        url: booking.identity_photo_url!,
                                                        title: `Foto KTP — ${booking.customer_name}`,
                                                    })
                                                }
                                                className="group relative overflow-hidden rounded-xl border border-slate-200"
                                            >
                                                <img
                                                    src={booking.identity_photo_url}
                                                    alt={`KTP ${booking.customer_name}`}
                                                    className="max-h-52 w-auto object-contain transition group-hover:opacity-90"
                                                />
                                            </button>
                                            <a
                                                href={booking.identity_photo_url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:min-h-0 lg:px-0"
                                            >
                                                Buka gambar di tab baru
                                                <ExternalLinkIcon className="size-3.5" />
                                            </a>
                                        </div>
                                    ) : (
                                        <p className="mt-1 text-xs text-slate-500">Tidak ada foto KTP terlampir.</p>
                                    )}
                                </div>
                            </section>

                            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="text-sm font-bold text-slate-900">Bukti & Status Pembayaran</h2>
                                    {booking.paid_at && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                                            <LockIcon className="size-3" />
                                            Lunas ({booking.payment_method === 'cash' ? 'Tunai' : 'Transfer'})
                                        </span>
                                    )}
                                </div>

                                <dl className="mt-3 divide-y divide-slate-100 text-xs">
                                    <div className="flex justify-between gap-4 py-2">
                                        <dt className="text-slate-500">Nama Pengirim</dt>
                                        <dd className="font-semibold text-slate-900">
                                            {booking.payment_sender_name || '-'}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-4 py-2">
                                        <dt className="text-slate-500">Bank / E-Wallet Pengirim</dt>
                                        <dd className="font-semibold text-slate-900">
                                            {booking.payment_sender_bank || '-'}
                                        </dd>
                                    </div>
                                    {booking.payment_proof_uploaded_at && (
                                        <div className="flex justify-between gap-4 py-2">
                                            <dt className="text-slate-500">Waktu Upload Bukti</dt>
                                            <dd className="text-slate-800">
                                                {formatDateTimeWIB(booking.payment_proof_uploaded_at)}
                                            </dd>
                                        </div>
                                    )}
                                    {booking.paid_at && (
                                        <div className="flex justify-between gap-4 py-2">
                                            <dt className="text-slate-500">Diverifikasi / Lunas Pada</dt>
                                            <dd className="font-medium text-emerald-700">
                                                {formatDateTimeWIB(booking.paid_at)}
                                            </dd>
                                        </div>
                                    )}
                                    {booking.refund_amount != null && (
                                        <>
                                            <div className="flex justify-between gap-4 py-2">
                                                <dt className="text-slate-500">Pengembalian Dana (Refund)</dt>
                                                <dd className="font-bold text-rose-700">
                                                    {formatRupiah(booking.refund_amount)}
                                                </dd>
                                            </div>
                                            {booking.paid_at && (
                                                <div className="flex justify-between gap-4 py-2">
                                                    <dt className="text-slate-500">Pendapatan Bersih Tersimpan</dt>
                                                    <dd className="font-bold text-slate-900">
                                                        {formatRupiah(
                                                            Math.max(
                                                                0,
                                                                Number(booking.total_price) -
                                                                    Number(booking.refund_amount),
                                                            ),
                                                        )}
                                                    </dd>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </dl>

                                <div className="mt-4">
                                    <p className="text-xs font-semibold text-slate-700">Lampiran Bukti Pembayaran</p>
                                    {booking.payment_proof_url ? (
                                        isPdfUrl(booking.payment_proof_url) || proofImgFailed ? (
                                            <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                                                <div className="flex items-center gap-2.5 text-xs">
                                                    <FileTextIcon className="size-5 text-emerald-600" />
                                                    <span className="font-semibold text-slate-800">
                                                        Dokumen Bukti Pembayaran (PDF / Berkas)
                                                    </span>
                                                </div>
                                                <a
                                                    href={booking.payment_proof_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 lg:min-h-9"
                                                >
                                                    Buka File
                                                    <ExternalLinkIcon className="size-3.5" />
                                                </a>
                                            </div>
                                        ) : (
                                            <div className="mt-2 flex flex-col items-start gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setLightboxUrl({
                                                            url: booking.payment_proof_url!,
                                                            title: `Bukti Pembayaran — ${booking.code}`,
                                                        })
                                                    }
                                                    className="overflow-hidden rounded-xl border border-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                                >
                                                    <img
                                                        src={booking.payment_proof_url}
                                                        alt={`Bukti pembayaran ${booking.code}`}
                                                        onError={() => setProofImgFailed(true)}
                                                        className="max-h-72 w-auto object-contain"
                                                    />
                                                </button>
                                                <a
                                                    href={booking.payment_proof_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:min-h-0 lg:px-0"
                                                >
                                                    Buka ukuran penuh
                                                    <ExternalLinkIcon className="size-3.5" />
                                                </a>
                                            </div>
                                        )
                                    ) : (
                                        <p className="mt-1 text-xs text-slate-500">
                                            Belum ada bukti pembayaran yang diunggah.
                                        </p>
                                    )}
                                </div>
                            </section>
                        </div>

                        <div className="space-y-6 lg:col-span-5">
                            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                                <h2 className="text-sm font-bold text-slate-900">Catatan Internal Admin</h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Hanya terlihat oleh tim admin (tidak tampil ke penyewa).
                                </p>
                                <form onSubmit={(e) => void handleSaveNote(e)} className="mt-3 space-y-3">
                                    <label htmlFor="admin-internal-note" className="sr-only">
                                        Catatan Internal Admin
                                    </label>
                                    <textarea
                                        id="admin-internal-note"
                                        rows={3}
                                        value={adminNote}
                                        onChange={(e) => setAdminNote(e.target.value)}
                                        placeholder="Catat info serah terima, kondisi BBM, dsb..."
                                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                    />
                                    <button
                                        type="submit"
                                        disabled={savingNote}
                                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-4 text-xs font-bold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 sm:w-auto"
                                    >
                                        {savingNote ? 'Menyimpan...' : 'Simpan Catatan'}
                                    </button>
                                </form>
                            </section>

                            <section className="rounded-2xl border border-slate-200 bg-white p-5">
                                <h2 className="text-sm font-bold text-slate-900">Timeline Aktivitas</h2>
                                {booking.events && booking.events.length > 0 ? (
                                    <ol className="mt-4 space-y-4">
                                        {booking.events.map((ev, idx) => (
                                            <li key={`${ev.type}-${ev.created_at}-${idx}`} className="flex gap-3">
                                                <div className="flex flex-col items-center">
                                                    <span className="mt-1 size-2.5 shrink-0 rounded-full bg-emerald-600" />
                                                    {idx < booking.events.length - 1 && (
                                                        <span className="mt-1 w-px flex-1 bg-slate-200" />
                                                    )}
                                                </div>
                                                <div className="pb-2">
                                                    <p className="text-xs font-semibold text-slate-900">
                                                        {ev.label}
                                                        {ev.user && (
                                                            <span className="ml-1.5 font-normal text-slate-500">
                                                                oleh {ev.user}
                                                            </span>
                                                        )}
                                                    </p>
                                                    {ev.note && (
                                                        <p className="mt-0.5 text-xs text-slate-600">{ev.note}</p>
                                                    )}
                                                    {ev.type === 'cancelled' && booking.refund_amount != null && (
                                                        <p className="mt-1 inline-flex flex-wrap items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                                                            <span>Refund: {formatRupiah(booking.refund_amount)}</span>
                                                            {booking.paid_at && (
                                                                <span className="font-normal text-rose-700">
                                                                    · Pendapatan tersimpan:{' '}
                                                                    {formatRupiah(
                                                                        Math.max(
                                                                            0,
                                                                            Number(booking.total_price) -
                                                                                Number(booking.refund_amount),
                                                                        ),
                                                                    )}
                                                                </span>
                                                            )}
                                                        </p>
                                                    )}
                                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                                        {formatDateTimeWIB(ev.created_at)}
                                                    </p>
                                                </div>
                                            </li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p className="mt-3 text-xs text-slate-500">Belum ada aktivitas.</p>
                                )}
                            </section>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={dialog === 'verify'}
                onClose={() => setDialog(null)}
                onConfirm={() => void runBookingAction('verify')}
                title="Konfirmasi Pembayaran"
                description={`Pembayaran sebesar ${booking ? formatRupiah(booking.total_price) : ''} akan diverifikasi dan jadwal unit langsung dikunci.`}
                confirmLabel="Ya, Konfirmasi & Kunci Jadwal"
                loading={actionLoading}
            >
                <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-700">Metode Pembayaran</p>
                    <div className="grid grid-cols-2 gap-2">
                        {(
                            [
                                { value: 'transfer', label: 'Transfer Bank' },
                                { value: 'cash', label: 'Tunai (Cash)' },
                            ] as const
                        ).map((opt) => (
                            <label
                                key={opt.value}
                                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                                    verifyMethod === opt.value
                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                                        : 'border-slate-200 bg-white text-slate-700'
                                }`}
                            >
                                <input
                                    type="radio"
                                    name="verify-method"
                                    value={opt.value}
                                    checked={verifyMethod === opt.value}
                                    onChange={() => setVerifyMethod(opt.value)}
                                    className="text-emerald-600"
                                />
                                <span>{opt.label}</span>
                            </label>
                        ))}
                    </div>
                </div>
            </ConfirmDialog>

            <ConfirmDialog
                open={dialog === 'reject'}
                onClose={() => setDialog(null)}
                onConfirm={(reason) => void runBookingAction('reject', reason)}
                title="Tolak Bukti Pembayaran?"
                description="Status booking akan kembali ke Menunggu Pembayaran dan penyewa diminta mengunggah ulang bukti transfer yang valid."
                confirmLabel="Tolak Bukti"
                variant="danger"
                loading={actionLoading}
                reasonMode="required"
                reasonLabel="Alasan penolakan"
                reasonPlaceholder="Contoh: Nominal transfer kurang atau foto bukti buram"
            />

            <ConfirmDialog
                open={dialog === 'pickup'}
                onClose={() => setDialog(null)}
                onConfirm={() => void runBookingAction('pickup')}
                title="Konfirmasi Pengambilan Unit"
                description="Pastikan dokumen KTP asli penyewa sudah diperiksa dan unit diserahkan dalam kondisi baik."
                confirmLabel="Ya, Unit Diambil"
                loading={actionLoading}
            />

            <ConfirmDialog
                open={dialog === 'return'}
                onClose={() => setDialog(null)}
                onConfirm={() => void runBookingAction('return')}
                title="Konfirmasi Pengembalian Unit"
                description="Tandai unit sudah kembali dan selesaikan transaksi sewa ini."
                confirmLabel="Ya, Selesaikan Sewa"
                loading={actionLoading}
            />

            <ConfirmDialog
                open={dialog === 'cancel'}
                onClose={() => setDialog(null)}
                onConfirm={(reason) => void runBookingAction('cancel', reason)}
                title="Batalkan Booking?"
                description="Booking yang dibatalkan akan melepas jadwal unit agar bisa dipesan penyewa lain."
                confirmLabel="Ya, Batalkan Booking"
                variant="danger"
                loading={actionLoading}
                reasonMode="required"
                reasonLabel="Alasan pembatalan"
                reasonPlaceholder="Contoh: Pelanggan membatalkan via WhatsApp"
            >
                {booking?.paid_at && (
                    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-700">Total Sudah Dibayar</span>
                            <span className="font-bold text-slate-900">{formatRupiah(booking.total_price)}</span>
                        </div>

                        <div>
                            <label
                                htmlFor="cancel-refund-amount"
                                className="block text-xs font-semibold text-slate-700"
                            >
                                Nominal Pengembalian Dana (Refund)
                            </label>
                            <div className="relative mt-1.5">
                                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-semibold text-slate-500">
                                    Rp
                                </span>
                                <input
                                    id="cancel-refund-amount"
                                    type="text"
                                    inputMode="numeric"
                                    value={formatThousandsID(refundAmountDigits)}
                                    onChange={(e) => {
                                        setRefundAmountDigits(parseThousandsDigits(e.target.value));
                                        if (refundError) {
                                            setRefundError(null);
                                        }
                                    }}
                                    disabled={actionLoading}
                                    placeholder="0"
                                    className="min-h-11 w-full rounded-xl border border-slate-300 bg-white pr-3 pl-9 text-base font-bold text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                            </div>
                            {refundError && (
                                <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                                    {refundError}
                                </p>
                            )}
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            {(
                                [
                                    { pct: 0, label: '0%' },
                                    { pct: 0.5, label: '50%' },
                                    { pct: 1, label: '100%' },
                                ] as const
                            ).map((preset) => {
                                const presetVal = String(Math.round(Number(booking.total_price) * preset.pct));
                                const active = refundAmountDigits === presetVal;
                                return (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        disabled={actionLoading}
                                        onClick={() => {
                                            setRefundAmountDigits(presetVal);
                                            if (refundError) {
                                                setRefundError(null);
                                            }
                                        }}
                                        className={`inline-flex min-h-11 items-center justify-center rounded-xl border text-xs font-bold transition lg:min-h-9 ${
                                            active
                                                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                                                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="space-y-1 border-t border-slate-200 pt-2.5 text-[11px] leading-relaxed text-slate-600">
                            <p>
                                Sisa yang tetap tercatat sebagai pendapatan:{' '}
                                <strong className="text-slate-900">
                                    {formatRupiah(
                                        Math.max(
                                            0,
                                            Number(booking.total_price) -
                                                (refundAmountDigits === '' ? 0 : Number(refundAmountDigits)),
                                        ),
                                    )}
                                </strong>
                            </p>
                            <p className="text-slate-500">
                                Sesuai kebijakan toko, default refund adalah 50% dari total pembayaran. Sisa dana yang
                                tidak dikembalikan tetap tercatat sebagai pendapatan.
                            </p>
                        </div>
                    </div>
                )}
            </ConfirmDialog>

            {lightboxUrl && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightboxUrl.title}
                    onClick={() => setLightboxUrl(null)}
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl"
                    >
                        <div className="flex items-center justify-between gap-4 px-3 py-2">
                            <p className="truncate text-xs font-bold text-slate-800">{lightboxUrl.title}</p>
                            <button
                                type="button"
                                onClick={() => setLightboxUrl(null)}
                                aria-label="Tutup pratinjau"
                                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                            >
                                <CloseIcon className="size-5" />
                            </button>
                        </div>
                        <img
                            src={lightboxUrl.url}
                            alt={lightboxUrl.title}
                            className="max-h-[78vh] w-auto rounded-xl object-contain"
                        />
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
