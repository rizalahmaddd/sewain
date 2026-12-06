import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
    ArrowLeftIcon,
    AwardIcon,
    BanIcon,
    ChevronRightIcon,
    ReceiptIcon,
    RefreshIcon,
    ShieldCheckIcon,
    WhatsAppIcon,
} from '@/components/Icons';
import { toast } from '@/components/Toast';
import { CopyButton, EmptyState, ErrorState, SkeletonBlock, StatusBadge } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import { formatDateRangeID, formatDateTimeWIB, formatRupiah, toWhatsAppNumber } from '@/lib/format';
import type { Booking, CustomerDetail, CustomerDetailResponse, SharedPageProps } from '@/types';

interface Props {
    phone: string;
}

export default function AdminCustomerShow({ phone }: Props) {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user } = useAdmin();
    const isOwner = user?.role === 'owner';

    const [customer, setCustomer] = useState<CustomerDetail | null>(null);
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [blacklistModal, setBlacklistModal] = useState<'add' | 'remove' | null>(null);
    const [mutating, setMutating] = useState(false);

    const fetchCustomer = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            try {
                const res = await apiRequest<CustomerDetailResponse>(
                    `/api/admin/customers/${encodeURIComponent(phone)}`,
                    { auth: true, signal },
                );
                setCustomer(res.customer);
                setBookings(res.bookings ?? []);
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat profil pelanggan.';
                setError(message);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [phone],
    );

    useEffect(() => {
        const controller = new AbortController();
        void fetchCustomer(controller.signal);
        return () => controller.abort();
    }, [fetchCustomer]);

    async function handleAddBlacklist(reason?: string) {
        if (!customer || mutating) {
            return;
        }
        const trimmed = (reason ?? '').trim();
        if (!trimmed) {
            toast.error('Alasan daftar hitam wajib diisi.');
            return;
        }
        if (trimmed.length > 500) {
            toast.error('Alasan daftar hitam maksimal 500 karakter.');
            return;
        }

        setMutating(true);
        try {
            const res = await apiRequest<{ customer: CustomerDetail }>(
                `/api/admin/customers/${encodeURIComponent(customer.phone)}/blacklist`,
                {
                    method: 'POST',
                    auth: true,
                    body: { reason: trimmed },
                },
            );
            setCustomer(res.customer);
            setBlacklistModal(null);
            toast.success(`${customer.name} dimasukkan ke daftar hitam.`);
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                const msg = err.fieldErrors.reason?.[0] ?? err.message;
                toast.error(msg);
            } else {
                toast.error('Gagal memasukkan pelanggan ke daftar hitam.');
            }
        } finally {
            setMutating(false);
        }
    }

    async function handleRemoveBlacklist() {
        if (!customer || mutating) {
            return;
        }
        setMutating(true);
        try {
            const res = await apiRequest<{ customer: CustomerDetail }>(
                `/api/admin/customers/${encodeURIComponent(customer.phone)}/blacklist`,
                {
                    method: 'DELETE',
                    auth: true,
                },
            );
            setCustomer(res.customer);
            setBlacklistModal(null);
            toast.success(`${customer.name} dihapus dari daftar hitam.`);
        } catch (err: unknown) {
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal menghapus status daftar hitam.';
            toast.error(msg);
        } finally {
            setMutating(false);
        }
    }

    return (
        <AdminLayout
            title={customer ? customer.name : `Pelanggan ${phone}`}
            subtitle="Profil penyewa, statistik transaksi, dan riwayat booking"
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <Link
                        href="/admin/customers"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <ArrowLeftIcon className="size-4" />
                        Semua Pelanggan
                    </Link>
                    <button
                        type="button"
                        onClick={() => void fetchCustomer()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                </div>
            }
        >
            <Head title={`${customer ? customer.name : phone} | Pelanggan | ${shopName}`} />

            {loading ? (
                <div className="space-y-5">
                    <SkeletonBlock className="h-44 rounded-2xl" />
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <SkeletonBlock key={i} className="h-24 rounded-2xl" />
                        ))}
                    </div>
                    <SkeletonBlock className="h-64 rounded-2xl" />
                </div>
            ) : error || !customer ? (
                <ErrorState message={error || 'Data pelanggan tidak ditemukan.'} onRetry={() => void fetchCustomer()} />
            ) : (
                <div className="space-y-6">
                    {customer.blacklisted && (
                        <div
                            role="alert"
                            className="flex flex-col justify-between gap-3 rounded-2xl border border-rose-300 bg-rose-50 px-5 py-4 sm:flex-row sm:items-center"
                        >
                            <div className="flex items-start gap-3">
                                <div className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                                    <BanIcon className="size-5" />
                                </div>
                                <div className="min-w-0">
                                    <p className="text-sm font-bold text-rose-950">Pelanggan Masuk Daftar Hitam</p>
                                    {customer.blacklist_reason && (
                                        <p className="mt-0.5 text-xs text-rose-800">
                                            Alasan: {customer.blacklist_reason}
                                        </p>
                                    )}
                                    {(customer.blacklisted_at || customer.blacklisted_by) && (
                                        <p className="mt-1 text-[11px] text-rose-700">
                                            {customer.blacklisted_at ? formatDateTimeWIB(customer.blacklisted_at) : ''}
                                            {customer.blacklisted_by ? ` · oleh ${customer.blacklisted_by}` : ''}
                                        </p>
                                    )}
                                </div>
                            </div>
                            {isOwner ? (
                                <button
                                    type="button"
                                    onClick={() => setBlacklistModal('remove')}
                                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 text-xs font-bold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                                >
                                    <ShieldCheckIcon className="size-4" />
                                    Hapus dari Daftar Hitam
                                </button>
                            ) : (
                                <span className="text-[11px] font-medium text-rose-800">
                                    Hanya Owner yang dapat mencabut daftar hitam.
                                </span>
                            )}
                        </div>
                    )}

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
                        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                            <div className="min-w-0 space-y-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-lg font-extrabold text-slate-900">{customer.name}</h2>
                                    {customer.bookings >= 3 && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                            <AwardIcon className="size-3.5" />
                                            Pelanggan setia
                                        </span>
                                    )}
                                    {customer.blacklisted && (
                                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                                            <BanIcon className="size-3.5" />
                                            Daftar hitam
                                        </span>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                    <span className="font-mono font-semibold text-slate-900">{customer.phone}</span>
                                    <CopyButton value={customer.phone} label="Salin No. HP" />
                                    {customer.email && <span>· {customer.email}</span>}
                                    {customer.id_number_masked && (
                                        <span>
                                            · NIK: <span className="font-mono">{customer.id_number_masked}</span>
                                        </span>
                                    )}
                                </div>

                                <p className="text-[11px] text-slate-500">
                                    Booking pertama: {formatDateTimeWIB(customer.first_booking_at)} · Terakhir:{' '}
                                    {formatDateTimeWIB(customer.last_booking_at)}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <a
                                    href={`https://wa.me/${toWhatsAppNumber(customer.phone)}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-bold text-emerald-800 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                >
                                    <WhatsAppIcon className="size-4 text-emerald-600" />
                                    Hubungi via WhatsApp
                                </a>

                                {!customer.blacklisted && (
                                    <button
                                        type="button"
                                        onClick={() => setBlacklistModal('add')}
                                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-4 text-xs font-bold text-rose-700 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                                    >
                                        <BanIcon className="size-4" />
                                        Masukkan Daftar Hitam
                                    </button>
                                )}
                            </div>
                        </div>
                    </section>

                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Total Booking</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{customer.bookings}</p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Selesai</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-emerald-700">{customer.completed}</p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Dibatalkan</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-rose-700">{customer.cancelled}</p>
                        </div>
                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Total Belanja</p>
                            <p className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
                                {formatRupiah(customer.total_spent)}
                            </p>
                        </div>
                    </div>

                    <section className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-bold text-slate-900">Riwayat Booking</h2>
                            <span className="text-xs text-slate-500">{bookings.length} transaksi</span>
                        </div>

                        {bookings.length === 0 ? (
                            <EmptyState
                                icon={<ReceiptIcon className="size-6" />}
                                title="Belum ada riwayat booking"
                                description="Pelanggan ini belum memiliki catatan booking."
                            />
                        ) : (
                            <>
                                <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:block">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                                <tr>
                                                    <th className="px-4 py-3 font-semibold">Kode</th>
                                                    <th className="px-4 py-3 font-semibold">Unit</th>
                                                    <th className="px-4 py-3 font-semibold">Jadwal Sewa</th>
                                                    <th className="px-4 py-3 font-semibold">Status</th>
                                                    <th className="px-4 py-3 text-right font-semibold">Total</th>
                                                    <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {bookings.map((b) => (
                                                    <tr key={b.code} className="transition hover:bg-slate-50/80">
                                                        <td className="px-4 py-3.5">
                                                            <Link
                                                                href={`/admin/bookings/${encodeURIComponent(b.code)}`}
                                                                className="font-mono font-bold text-slate-900 hover:text-emerald-700"
                                                            >
                                                                {b.code}
                                                            </Link>
                                                            <p className="mt-0.5 text-[10px] font-medium text-slate-500 uppercase">
                                                                {b.source === 'manual' ? 'Manual' : 'Online'}
                                                            </p>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <p className="font-semibold text-slate-900">
                                                                {b.unit?.name ?? '-'}
                                                            </p>
                                                            {b.unit?.plate_number && (
                                                                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                                                    {b.unit.plate_number}
                                                                </p>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <p className="font-medium text-slate-800">
                                                                {formatDateRangeID(b.start_on, b.end_on)}
                                                            </p>
                                                            <p className="mt-0.5 text-[11px] text-slate-500">
                                                                {b.pickup_time}–{b.return_time} WIB · {b.days} hari
                                                            </p>
                                                        </td>
                                                        <td className="px-4 py-3.5">
                                                            <StatusBadge status={b.status} compact />
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                                                            {formatRupiah(b.total_price)}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right">
                                                            <Link
                                                                href={`/admin/bookings/${encodeURIComponent(b.code)}`}
                                                                className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-100"
                                                            >
                                                                Detail
                                                            </Link>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                                    {bookings.map((b) => (
                                        <Link
                                            key={b.code}
                                            href={`/admin/bookings/${encodeURIComponent(b.code)}`}
                                            className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition active:bg-slate-50"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div>
                                                    <span className="font-mono text-xs font-bold text-slate-900">
                                                        {b.code}
                                                    </span>
                                                    <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 uppercase">
                                                        {b.source === 'manual' ? 'Manual' : 'Online'}
                                                    </span>
                                                </div>
                                                <StatusBadge status={b.status} compact />
                                            </div>
                                            <p className="mt-2 text-sm font-bold text-slate-900">
                                                {b.unit?.name ?? '-'}
                                            </p>
                                            <p className="text-xs text-slate-500">
                                                {formatDateRangeID(b.start_on, b.end_on)} · {b.days} hari
                                            </p>
                                            <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                                                <span className="font-extrabold text-emerald-700">
                                                    {formatRupiah(b.total_price)}
                                                </span>
                                                <span className="inline-flex items-center gap-1 font-semibold text-slate-600">
                                                    Lihat Detail
                                                    <ChevronRightIcon className="size-3.5" />
                                                </span>
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}

            <ConfirmDialog
                open={blacklistModal === 'add'}
                onClose={() => !mutating && setBlacklistModal(null)}
                onConfirm={(reason) => void handleAddBlacklist(reason)}
                title={`Masukkan ${customer?.name ?? 'Pelanggan'} ke Daftar Hitam?`}
                description="Pelanggan yang masuk daftar hitam tidak akan dapat melakukan pemesanan online baru menggunakan nomor WhatsApp maupun NIK yang terdaftar."
                confirmLabel="Masukkan Daftar Hitam"
                variant="danger"
                loading={mutating}
                reasonMode="required"
                reasonLabel="Alasan daftar hitam"
                reasonPlaceholder="Contoh: Terlambat mengembalikan unit berkali-kali atau kerusakan tanpa pertanggungjawaban"
            />

            <ConfirmDialog
                open={blacklistModal === 'remove'}
                onClose={() => !mutating && setBlacklistModal(null)}
                onConfirm={() => void handleRemoveBlacklist()}
                title={`Hapus ${customer?.name ?? 'Pelanggan'} dari Daftar Hitam?`}
                description="Pelanggan akan kembali diperbolehkan membuat booking online di toko Anda."
                confirmLabel="Ya, Hapus dari Daftar Hitam"
                loading={mutating}
            />
        </AdminLayout>
    );
}
