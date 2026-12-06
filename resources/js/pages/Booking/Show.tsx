import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import {
    AlertCircleIcon,
    ArrowLeftIcon,
    CheckCircleIcon,
    ClockIcon,
    ExternalLinkIcon,
    FileTextIcon,
    LockIcon,
    MapPinIcon,
    PrinterIcon,
    RefreshIcon,
    ShieldCheckIcon,
    UploadIcon,
    WhatsAppIcon,
} from '@/components/Icons';
import { toast } from '@/components/Toast';
import {
    CopyButton,
    ErrorState,
    FieldError,
    SkeletonBlock,
    StatusBadge,
    UnitPhoto,
    categoryLabel,
    transmissionLabel,
} from '@/components/Ui';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import {
    formatCountdown,
    formatDateRangeID,
    formatDateTimeWIB,
    formatDateWithDayID,
    formatRupiah,
    toWhatsAppNumber,
} from '@/lib/format';
import type { Booking, BookingStatus, FullShop, SharedPageProps, ShopResponse } from '@/types';

interface Props {
    code: string;
}

const MAX_PROOF_BYTES = 5 * 1024 * 1024;

const PROGRESS_STEPS: Array<{ key: string; label: string }> = [
    { key: 'booked', label: 'Booking' },
    { key: 'pay', label: 'Bayar' },
    { key: 'verify', label: 'Cek' },
    { key: 'confirmed', label: 'Terkunci' },
    { key: 'ongoing', label: 'Diambil' },
    { key: 'completed', label: 'Selesai' },
];

function getStepIndex(status: BookingStatus): number {
    switch (status) {
        case 'pending_payment':
            return 1;
        case 'waiting_verification':
            return 2;
        case 'confirmed':
            return 3;
        case 'ongoing':
            return 4;
        case 'completed':
            return 5;
        default:
            return 0;
    }
}

export default function BookingShow({ code }: Props) {
    const { props } = usePage<SharedPageProps>();
    const sharedShop = props.shop;

    const [booking, setBooking] = useState<Booking | null>(null);
    const [shop, setShop] = useState<FullShop | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [remainingMs, setRemainingMs] = useState<number | null>(null);

    const [senderName, setSenderName] = useState('');
    const [senderBank, setSenderBank] = useState('');
    const [proofFile, setProofFile] = useState<File | null>(null);
    const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);
    const [uploading, setUploading] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [uploadFieldErrors, setUploadFieldErrors] = useState<FieldErrors>({});

    const [cancelOpen, setCancelOpen] = useState(false);
    const [cancelling, setCancelling] = useState(false);

    const fetchDetail = useCallback(
        async (signal?: AbortSignal) => {
            try {
                const [bookingRes, shopRes] = await Promise.all([
                    apiRequest<{ booking: Booking }>(`/api/bookings/${encodeURIComponent(code)}`, { signal }),
                    apiRequest<ShopResponse>('/api/shop', { signal }).catch(() => null),
                ]);
                setBooking(bookingRes.booking);
                if (shopRes?.shop) {
                    setShop(shopRes.shop);
                }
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
        [code],
    );

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        void fetchDetail(controller.signal);
        return () => controller.abort();
    }, [fetchDetail]);

    useEffect(() => {
        if (!booking || booking.status !== 'pending_payment' || !booking.expires_at) {
            setRemainingMs(null);
            return;
        }
        const expiresTime = new Date(booking.expires_at).getTime();
        if (Number.isNaN(expiresTime)) {
            return;
        }

        let refreshed = false;
        const tick = () => {
            const diff = Math.max(0, expiresTime - Date.now());
            setRemainingMs(diff);
            if (diff === 0 && !refreshed) {
                refreshed = true;
                void fetchDetail();
            }
        };
        tick();
        const timerId = window.setInterval(tick, 1000);
        return () => window.clearInterval(timerId);
    }, [booking, fetchDetail]);

    useEffect(() => {
        return () => {
            if (proofPreviewUrl) {
                URL.revokeObjectURL(proofPreviewUrl);
            }
        };
    }, [proofPreviewUrl]);

    function handleProofFileChange(file: File | null) {
        if (proofPreviewUrl) {
            URL.revokeObjectURL(proofPreviewUrl);
            setProofPreviewUrl(null);
        }
        if (!file) {
            setProofFile(null);
            return;
        }
        if (file.size > MAX_PROOF_BYTES) {
            setProofFile(null);
            setUploadFieldErrors((prev) => ({
                ...prev,
                proof: ['Ukuran file bukti pembayaran maksimal 5 MB.'],
            }));
            return;
        }
        setProofFile(file);
        if (file.type.startsWith('image/')) {
            setProofPreviewUrl(URL.createObjectURL(file));
        }
        setUploadFieldErrors((prev) => {
            const next = { ...prev };
            delete next.proof;
            return next;
        });
    }

    async function handleProofSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (!booking || uploading) {
            return;
        }

        setUploadError(null);
        setUploadFieldErrors({});

        const localErrors: FieldErrors = {};
        if (!senderName.trim()) {
            localErrors.sender_name = ['Nama pengirim wajib diisi.'];
        }
        if (!senderBank.trim()) {
            localErrors.sender_bank = ['Bank / e-wallet pengirim wajib diisi.'];
        }
        if (!proofFile) {
            localErrors.proof = ['Bukti transfer wajib diunggah.'];
        }
        if (Object.keys(localErrors).length > 0) {
            setUploadFieldErrors(localErrors);
            return;
        }

        const fd = new FormData();
        fd.append('sender_name', senderName.trim());
        fd.append('sender_bank', senderBank.trim());
        if (proofFile) {
            fd.append('proof', proofFile);
        }

        setUploading(true);
        try {
            const res = await apiRequest<{ booking: Booking }>(
                `/api/bookings/${encodeURIComponent(booking.code)}/payment-proof`,
                {
                    method: 'POST',
                    formData: fd,
                },
            );
            setBooking(res.booking);
            setProofFile(null);
            if (proofPreviewUrl) {
                URL.revokeObjectURL(proofPreviewUrl);
                setProofPreviewUrl(null);
            }
            toast.success('Bukti pembayaran berhasil dikirim! Menunggu verifikasi admin.');
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setUploadFieldErrors(err.fieldErrors);
                    setUploadError(err.message);
                } else {
                    setUploadError(err.message);
                    toast.error(err.message);
                    if (err.status === 409) {
                        void fetchDetail();
                    }
                }
            } else {
                setUploadError('Gagal mengirim bukti pembayaran. Coba lagi.');
            }
        } finally {
            setUploading(false);
        }
    }

    async function handleCancelBooking(reason?: string) {
        if (!booking || cancelling) {
            return;
        }
        setCancelling(true);
        try {
            const res = await apiRequest<{ booking: Booking }>(
                `/api/bookings/${encodeURIComponent(booking.code)}/cancellation`,
                {
                    method: 'POST',
                    body: { reason: reason || '' },
                },
            );
            setBooking(res.booking);
            setCancelOpen(false);
            toast.success('Booking berhasil dibatalkan.');
        } catch (err: unknown) {
            const message = err instanceof ApiRequestError ? err.message : 'Gagal membatalkan booking.';
            toast.error(message);
            if (err instanceof ApiRequestError && err.status === 409) {
                setCancelOpen(false);
                void fetchDetail();
            }
        } finally {
            setCancelling(false);
        }
    }

    const shopName = shop?.name || sharedShop?.name || 'Jogja Trans Rental';
    const whatsapp = shop?.whatsapp || sharedShop?.whatsapp || '';
    const address = shop?.address || sharedShop?.address || '';

    const whatsappHref = useMemo(() => {
        if (!whatsapp || !booking) {
            return null;
        }
        const msg =
            booking.status === 'waiting_verification'
                ? `Halo ${shopName}, saya sudah upload bukti transfer untuk booking ${booking.code} (${booking.unit.name}). Mohon bantu cek agar jadwal segera terkunci. Terima kasih.`
                : `Halo ${shopName}, saya ingin bertanya mengenai booking ${booking.code} (${booking.unit.name}).`;
        return `https://wa.me/${toWhatsAppNumber(whatsapp)}?text=${encodeURIComponent(msg)}`;
    }, [whatsapp, booking, shopName]);

    const exactAmountDigits = booking ? String(Math.round(Number(booking.total_price))) : '0';
    const activeStepIndex = booking ? getStepIndex(booking.status) : 0;
    const isTerminalBad = booking?.status === 'cancelled' || booking?.status === 'expired';
    const canCancel = booking?.status === 'pending_payment' || booking?.status === 'waiting_verification';

    return (
        <PublicLayout maxWidth="max-w-5xl" shopOverride={shop ?? sharedShop}>
            <Head title={`Booking ${code} | ${shopName}`} />

            <div className="mb-5 flex flex-wrap items-center justify-between gap-2.5">
                <Link
                    href="/"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#948D7E] bg-white px-3.5 text-xs font-bold text-[#1C2420] transition hover:bg-[#F1EFE9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                >
                    <ArrowLeftIcon className="size-4 text-[#1B543E]" />
                    Beranda
                </Link>

                {booking && (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void fetchDetail()}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#948D7E] bg-white px-3.5 text-xs font-bold text-[#1C2420] transition hover:bg-[#F1EFE9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                        >
                            <RefreshIcon className="size-4 text-[#1B543E]" />
                            Refresh
                        </button>
                        <Link
                            href={`/booking/${encodeURIComponent(booking.code)}/print`}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#1B543E] px-4 text-xs font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                        >
                            <PrinterIcon className="size-4 text-[#F3C86A]" />
                            Cetak
                        </Link>
                    </div>
                )}
            </div>

            {loading ? (
                <div aria-busy="true" aria-label="Memuat detail booking" className="space-y-4">
                    <div className="rounded-3xl border border-[#DDD8CE] bg-white p-6">
                        <SkeletonBlock className="h-6 w-48 bg-[#EAE6DC]" />
                        <SkeletonBlock className="mt-3 h-4 w-72 bg-[#EAE6DC]" />
                        <SkeletonBlock className="mt-6 h-14 w-full rounded-2xl bg-[#EAE6DC]" />
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <SkeletonBlock className="h-56 w-full rounded-3xl bg-[#EAE6DC]" />
                        <SkeletonBlock className="h-56 w-full rounded-3xl bg-[#EAE6DC]" />
                    </div>
                </div>
            ) : error || !booking ? (
                <ErrorState
                    title="Booking tidak dapat dimuat"
                    message={error || 'Data booking tidak ditemukan.'}
                    onRetry={() => {
                        setLoading(true);
                        void fetchDetail();
                    }}
                />
            ) : (
                <div className="space-y-5">
                    {/* DIGITAL PASS HEADER */}
                    <section className="overflow-hidden rounded-3xl border border-[#215943] bg-[#143D2D] text-white">
                        <div className="p-5 sm:p-6">
                            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                                <div>
                                    <p className="text-xs font-bold text-[#F3C86A]">Kode Booking</p>
                                    <div className="mt-1 flex flex-wrap items-center gap-2.5">
                                        <h1 className="font-mono text-2xl font-extrabold tracking-wide text-white sm:text-3xl">
                                            {booking.code}
                                        </h1>
                                        <CopyButton
                                            value={booking.code}
                                            label="Salin"
                                            className="!border-white/30 !bg-white/10 !text-white hover:!bg-white/20"
                                        />
                                    </div>
                                    <p className="mt-1 text-xs text-[#D7E8DF]">
                                        Dibuat {formatDateTimeWIB(booking.created_at)}
                                    </p>
                                </div>
                                <div className="self-start sm:self-center">
                                    <StatusBadge status={booking.status} />
                                </div>
                            </div>

                            {!isTerminalBad && (
                                <div className="mt-5 border-t border-white/15 pt-5 pb-1">
                                    <ol className="grid grid-cols-6 gap-1">
                                        {PROGRESS_STEPS.map((step, idx) => {
                                            const reached = idx <= activeStepIndex;
                                            const isCurrent = idx === activeStepIndex;
                                            return (
                                                <li
                                                    key={step.key}
                                                    className="flex min-w-0 flex-col items-center text-center"
                                                >
                                                    <div className="flex w-full items-center">
                                                        <div
                                                            className={`h-0.5 flex-1 ${
                                                                idx === 0
                                                                    ? 'bg-transparent'
                                                                    : idx <= activeStepIndex
                                                                      ? 'bg-[#F3C86A]'
                                                                      : 'bg-white/20'
                                                            }`}
                                                        />
                                                        <span
                                                            className={`flex size-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold sm:size-7 sm:text-xs ${
                                                                isCurrent
                                                                    ? 'bg-[#F3C86A] text-[#143D2D] ring-4 ring-[#F3C86A]/30'
                                                                    : reached
                                                                      ? 'bg-emerald-400 text-[#143D2D]'
                                                                      : 'bg-white/20 text-[#D7E8DF]'
                                                            }`}
                                                        >
                                                            {reached && !isCurrent ? '✓' : idx + 1}
                                                        </span>
                                                        <div
                                                            className={`h-0.5 flex-1 ${
                                                                idx === PROGRESS_STEPS.length - 1
                                                                    ? 'bg-transparent'
                                                                    : idx < activeStepIndex
                                                                      ? 'bg-[#F3C86A]'
                                                                      : 'bg-white/20'
                                                            }`}
                                                        />
                                                    </div>
                                                    <span
                                                        className={`mt-2 w-full truncate text-[10px] leading-tight font-semibold sm:text-xs ${
                                                            isCurrent
                                                                ? 'text-[#F3C86A]'
                                                                : reached
                                                                  ? 'text-white'
                                                                  : 'text-[#D7E8DF]/75'
                                                        }`}
                                                    >
                                                        {step.label}
                                                    </span>
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </div>
                            )}
                        </div>
                    </section>

                    {/* PENDING PAYMENT HUB */}
                    {booking.status === 'pending_payment' && (
                        <section className="space-y-4 rounded-3xl border border-amber-300 bg-amber-50/70 p-5 sm:p-6">
                            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                                <div className="flex items-start gap-3">
                                    <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#F3C86A] text-[#143D2D]">
                                        <ClockIcon className="size-5" />
                                    </div>
                                    <div>
                                        <h2 className="font-display text-lg font-extrabold text-[#1C2420]">
                                            Transfer & Unggah Bukti Bayar
                                        </h2>
                                        <p className="text-xs text-[#525E57]">
                                            Selesaikan pembayaran sebelum batas waktu berakhir.
                                        </p>
                                    </div>
                                </div>
                                {remainingMs !== null && (
                                    <div className="shrink-0 rounded-2xl border border-[#215943] bg-[#143D2D] px-4 py-2 text-center text-white">
                                        <p className="text-[11px] font-bold text-[#F3C86A]">Sisa Waktu</p>
                                        <p className="font-mono text-xl font-extrabold text-white">
                                            {formatCountdown(remainingMs)}
                                        </p>
                                    </div>
                                )}
                            </div>

                            {booking.rejection_reason && (
                                <div
                                    role="alert"
                                    className="flex items-start gap-2.5 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-900"
                                >
                                    <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-700" />
                                    <div>
                                        <p className="font-bold">Bukti ditolak:</p>
                                        <p className="mt-0.5">{booking.rejection_reason}</p>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                                <div className="space-y-3.5 rounded-2xl border border-[#DDD8CE] bg-white p-4 sm:p-5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE6DC] pb-3.5">
                                        <div>
                                            <p className="text-xs font-semibold text-[#525E57]">Total Transfer</p>
                                            <p className="font-mono mt-0.5 text-2xl font-extrabold text-[#1B543E]">
                                                {formatRupiah(booking.total_price)}
                                            </p>
                                        </div>
                                        <CopyButton value={exactAmountDigits} label="Salin Nominal" />
                                    </div>

                                    <p className="text-xs font-bold text-[#1C2420]">Rekening Tujuan</p>

                                    {shop?.bank_accounts && shop.bank_accounts.length > 0 ? (
                                        <div className="space-y-2.5">
                                            {shop.bank_accounts.map((acc, idx) => (
                                                <div
                                                    key={`${acc.bank}-${acc.account_number}-${idx}`}
                                                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DDD8CE] bg-[#F7F5F0] px-3.5 py-3"
                                                >
                                                    <div className="min-w-0">
                                                        <p className="text-xs font-extrabold text-[#143D2D]">
                                                            {acc.bank}
                                                        </p>
                                                        <p className="font-mono text-sm font-bold text-[#1C2420]">
                                                            {acc.account_number}
                                                        </p>
                                                        <p className="truncate text-xs text-[#525E57]">
                                                            a.n. {acc.account_name}
                                                        </p>
                                                    </div>
                                                    <CopyButton value={acc.account_number} label="Salin" />
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <p className="rounded-xl bg-[#F7F5F0] p-3 text-xs text-[#525E57]">
                                            Hubungi admin via WhatsApp untuk detail rekening transfer.
                                        </p>
                                    )}
                                </div>

                                <form
                                    onSubmit={(e) => void handleProofSubmit(e)}
                                    className="space-y-3.5 rounded-2xl border border-[#DDD8CE] bg-white p-4 sm:p-5"
                                >
                                    <h3 className="font-display text-base font-bold text-[#1C2420]">
                                        Unggah Bukti Transfer
                                    </h3>

                                    {uploadError && (
                                        <div
                                            role="alert"
                                            className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900"
                                        >
                                            {uploadError}
                                        </div>
                                    )}

                                    <div>
                                        <label htmlFor="sender-name" className="block text-xs font-bold text-[#525E57]">
                                            Nama Pengirim <span className="text-rose-700">*</span>
                                        </label>
                                        <input
                                            id="sender-name"
                                            type="text"
                                            autoComplete="name"
                                            required
                                            value={senderName}
                                            onChange={(e) => setSenderName(e.target.value)}
                                            placeholder="Sesuai rekening pengirim"
                                            className="mt-1 min-h-11 w-full rounded-xl border border-[#948D7E] bg-white px-3 text-base text-[#1C2420] placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none lg:text-sm"
                                        />
                                        <FieldError errors={uploadFieldErrors.sender_name} />
                                    </div>

                                    <div>
                                        <label htmlFor="sender-bank" className="block text-xs font-bold text-[#525E57]">
                                            Bank / E-Wallet <span className="text-rose-700">*</span>
                                        </label>
                                        <input
                                            id="sender-bank"
                                            type="text"
                                            autoComplete="off"
                                            required
                                            value={senderBank}
                                            onChange={(e) => setSenderBank(e.target.value)}
                                            placeholder="BCA, BRI, Mandiri, atau GoPay"
                                            className="mt-1 min-h-11 w-full rounded-xl border border-[#948D7E] bg-white px-3 text-base text-[#1C2420] placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none lg:text-sm"
                                        />
                                        <FieldError errors={uploadFieldErrors.sender_bank} />
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="proof-file-input"
                                            className="block text-xs font-bold text-[#525E57]"
                                        >
                                            File Bukti <span className="text-rose-700">*</span>{' '}
                                            <span className="font-normal text-[#525E57]">(maks 5 MB)</span>
                                        </label>
                                        <label
                                            htmlFor="proof-file-input"
                                            className="mt-1.5 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#948D7E] bg-[#F7F5F0] px-3 py-2.5 text-xs font-bold text-[#143D2D] transition hover:border-[#1B543E] hover:bg-[#E7F2EC]"
                                        >
                                            <UploadIcon className="size-4 shrink-0 text-[#1B543E]" />
                                            <span className="truncate">
                                                {proofFile ? proofFile.name : 'Pilih File Bukti'}
                                            </span>
                                            <input
                                                id="proof-file-input"
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp,application/pdf"
                                                className="sr-only"
                                                onChange={(e) => handleProofFileChange(e.target.files?.[0] ?? null)}
                                            />
                                        </label>
                                        {proofPreviewUrl && (
                                            <img
                                                src={proofPreviewUrl}
                                                alt="Preview bukti transfer"
                                                className="mt-2 h-24 w-auto rounded-xl border border-[#DDD8CE] object-cover"
                                            />
                                        )}
                                        <FieldError errors={uploadFieldErrors.proof} />
                                    </div>

                                    <button
                                        type="submit"
                                        disabled={uploading}
                                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-[#1B543E] px-4 text-sm font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:opacity-60"
                                    >
                                        {uploading ? 'Mengunggah...' : 'Kirim Bukti Pembayaran'}
                                    </button>
                                </form>
                            </div>
                        </section>
                    )}

                    {/* WAITING VERIFICATION */}
                    {booking.status === 'waiting_verification' && (
                        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-sky-300 bg-sky-50 p-5 sm:flex-row sm:items-center sm:p-6">
                            <div className="flex items-start gap-3">
                                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-sky-700 text-white">
                                    <ClockIcon className="size-5" />
                                </div>
                                <div>
                                    <h2 className="font-display text-base font-bold text-sky-950">
                                        Bukti sedang dicek admin
                                    </h2>
                                    <p className="mt-0.5 text-xs text-sky-950">
                                        {booking.payment_proof_uploaded_at
                                            ? `Diterima ${formatDateTimeWIB(booking.payment_proof_uploaded_at)}.`
                                            : 'Jadwal Anda tetap ditahan selama verifikasi.'}
                                    </p>
                                </div>
                            </div>
                            {whatsappHref && (
                                <a
                                    href={whatsappHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1B543E] px-4 text-xs font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                                >
                                    <WhatsAppIcon className="size-4 text-[#D7E8DF]" />
                                    Konfirmasi WhatsApp
                                </a>
                            )}
                        </section>
                    )}

                    {/* CONFIRMED */}
                    {booking.status === 'confirmed' && (
                        <section className="space-y-4 rounded-3xl border border-[#1B543E]/30 bg-[#E7F2EC] p-5 sm:p-6">
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                <div className="flex items-start gap-3">
                                    <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#143D2D] text-[#F3C86A]">
                                        <LockIcon className="size-5" />
                                    </div>
                                    <div>
                                        <h2 className="font-display text-lg font-extrabold text-[#143D2D]">
                                            Jadwal Terkunci
                                        </h2>
                                        <p className="mt-0.5 text-xs text-[#1B543E]">
                                            Pembayaran terverifikasi. Unit disiapkan sesuai jadwal.
                                        </p>
                                    </div>
                                </div>
                                <Link
                                    href={`/booking/${encodeURIComponent(booking.code)}/print`}
                                    className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1B543E] px-4 text-xs font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                                >
                                    <PrinterIcon className="size-4 text-[#F3C86A]" />
                                    Cetak Bukti
                                </Link>
                            </div>

                            <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#C9DEC9] bg-white p-4 sm:grid-cols-2">
                                <div>
                                    <p className="text-xs font-bold text-[#525E57]">Jadwal Ambil</p>
                                    <p className="mt-1 text-sm font-bold text-[#1C2420]">
                                        {formatDateWithDayID(booking.start_on)}, {booking.pickup_time} WIB
                                    </p>
                                    <p className="mt-0.5 text-xs text-[#525E57]">
                                        Kembali: {formatDateWithDayID(booking.end_on)}, {booking.return_time} WIB
                                    </p>
                                </div>
                                <div>
                                    <p className="text-xs font-bold text-[#525E57]">Lokasi Garasi</p>
                                    <p className="mt-1 text-xs leading-relaxed text-[#1C2420]">
                                        {address || 'Hubungi admin untuk titik pengambilan'}
                                    </p>
                                    {shop?.maps_url && (
                                        <a
                                            href={shop.maps_url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="mt-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg text-xs font-bold text-[#1B543E] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] lg:min-h-0"
                                        >
                                            <MapPinIcon className="size-3.5" />
                                            Google Maps
                                            <ExternalLinkIcon className="size-3" />
                                        </a>
                                    )}
                                </div>
                                {shop?.pickup_instructions && (
                                    <div className="border-t border-[#EAE6DC] pt-3 sm:col-span-2">
                                        <p className="text-xs font-bold text-[#525E57]">Instruksi Pengambilan</p>
                                        <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#1C2420]">
                                            {shop.pickup_instructions}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </section>
                    )}

                    {/* ONGOING */}
                    {booking.status === 'ongoing' && (
                        <section className="flex flex-col justify-between gap-3 rounded-3xl border border-indigo-300 bg-indigo-50 p-5 sm:flex-row sm:items-center sm:p-6">
                            <div className="flex items-start gap-3">
                                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-700 text-white">
                                    <ShieldCheckIcon className="size-5" />
                                </div>
                                <div>
                                    <h2 className="font-display text-base font-bold text-indigo-950">
                                        Unit sedang disewa
                                    </h2>
                                    <p className="mt-0.5 text-xs text-indigo-950">
                                        Kembali: {formatDateWithDayID(booking.end_on)}, {booking.return_time} WIB.
                                    </p>
                                </div>
                            </div>
                            <Link
                                href={`/booking/${encodeURIComponent(booking.code)}/print`}
                                className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-indigo-300 bg-white px-4 text-xs font-bold text-indigo-950 hover:bg-indigo-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                            >
                                <PrinterIcon className="size-4" />
                                Cetak Bukti
                            </Link>
                        </section>
                    )}

                    {/* COMPLETED */}
                    {booking.status === 'completed' && (
                        <section className="flex flex-col justify-between gap-3 rounded-3xl border border-[#DDD8CE] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
                            <div className="flex items-start gap-3">
                                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-[#E7F2EC] text-[#1B543E]">
                                    <CheckCircleIcon className="size-6" />
                                </div>
                                <div>
                                    <h2 className="font-display text-base font-bold text-[#1C2420]">Sewa selesai</h2>
                                    <p className="mt-0.5 text-xs text-[#525E57]">
                                        {booking.returned_at
                                            ? `Dikembalikan ${formatDateTimeWIB(booking.returned_at)}.`
                                            : `Terima kasih telah menyewa di ${shopName}.`}
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/"
                                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#1B543E] px-4 text-xs font-bold text-white hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                            >
                                Booking Lagi
                            </Link>
                        </section>
                    )}

                    {/* CANCELLED / EXPIRED */}
                    {(booking.status === 'cancelled' || booking.status === 'expired') && (
                        <section className="flex flex-col justify-between gap-4 rounded-3xl border border-rose-300 bg-rose-50 p-5 sm:flex-row sm:items-center sm:p-6">
                            <div className="flex items-start gap-3">
                                <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700">
                                    <AlertCircleIcon className="size-6" />
                                </div>
                                <div>
                                    <h2 className="font-display text-base font-bold text-rose-950">
                                        {booking.status === 'cancelled'
                                            ? 'Booking dibatalkan'
                                            : 'Batas waktu bayar habis'}
                                    </h2>
                                    {booking.cancel_reason && (
                                        <p className="mt-1 text-xs text-rose-900">Alasan: {booking.cancel_reason}</p>
                                    )}
                                </div>
                            </div>
                            <Link
                                href="/"
                                className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl bg-[#1B543E] px-4 text-xs font-bold text-white hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                            >
                                Cari Unit Lain
                            </Link>
                        </section>
                    )}

                    {/* DETAILS GRID */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <div className="space-y-5 lg:col-span-7">
                            <section className="rounded-3xl border border-[#DDD8CE] bg-white p-5">
                                <h2 className="font-display text-base font-bold text-[#1C2420]">Unit Kendaraan</h2>
                                <div className="mt-3.5 flex flex-col gap-4 sm:flex-row">
                                    <div className="w-full overflow-hidden rounded-2xl border border-[#DDD8CE] sm:w-48 sm:shrink-0">
                                        <UnitPhoto
                                            photoUrl={booking.unit.photo_url}
                                            name={booking.unit.name}
                                            category={booking.unit.category}
                                            className="aspect-[4/3] w-full"
                                        />
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-2">
                                        <p className="font-display text-lg font-extrabold text-[#1C2420]">
                                            {booking.unit.name}
                                        </p>
                                        <div className="flex flex-wrap gap-1.5 text-xs font-semibold text-[#525E57]">
                                            <span className="rounded-md bg-[#F1EFE9] px-2 py-0.5">
                                                {categoryLabel(booking.unit.category)}
                                            </span>
                                            {booking.unit.plate_number && (
                                                <span className="rounded-md border border-[#948D7E] bg-[#F7F5F0] px-2 py-0.5 font-mono font-bold text-[#1C2420]">
                                                    {booking.unit.plate_number}
                                                </span>
                                            )}
                                            <span className="rounded-md bg-[#F1EFE9] px-2 py-0.5">
                                                {transmissionLabel(booking.unit.transmission)}
                                            </span>
                                            <span className="rounded-md bg-[#F1EFE9] px-2 py-0.5">
                                                {booking.unit.seats} Kursi
                                            </span>
                                            <span className="rounded-md bg-[#F1EFE9] px-2 py-0.5">
                                                {booking.unit.year}
                                            </span>
                                        </div>
                                        <p className="font-mono text-xs font-bold text-[#1B543E]">
                                            {formatRupiah(booking.daily_price)} / hari
                                        </p>
                                    </div>
                                </div>
                            </section>

                            <section className="rounded-3xl border border-[#DDD8CE] bg-white p-5">
                                <h2 className="font-display text-base font-bold text-[#1C2420]">
                                    Rincian Jadwal & Penyewa
                                </h2>
                                <dl className="mt-3 divide-y divide-[#EAE6DC] text-xs sm:text-sm">
                                    <div className="flex justify-between gap-4 py-2.5">
                                        <dt className="text-[#525E57]">Tanggal</dt>
                                        <dd className="text-right font-bold text-[#1C2420]">
                                            {formatDateRangeID(booking.start_on, booking.end_on)} ({booking.days} hari)
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-4 py-2.5">
                                        <dt className="text-[#525E57]">Jam</dt>
                                        <dd className="font-mono text-right font-bold text-[#1C2420]">
                                            {booking.pickup_time} – {booking.return_time} WIB
                                        </dd>
                                    </div>
                                    <div className="flex justify-between gap-4 py-2.5">
                                        <dt className="text-[#525E57]">Penyewa</dt>
                                        <dd className="text-right font-bold text-[#1C2420]">{booking.customer_name}</dd>
                                    </div>
                                    <div className="flex justify-between gap-4 py-2.5">
                                        <dt className="text-[#525E57]">WhatsApp</dt>
                                        <dd className="font-mono text-right font-semibold text-[#1C2420]">
                                            {booking.customer_phone}
                                        </dd>
                                    </div>
                                    {booking.customer_email && (
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-[#525E57]">Email</dt>
                                            <dd className="text-right font-medium text-[#1C2420]">
                                                {booking.customer_email}
                                            </dd>
                                        </div>
                                    )}
                                    {booking.notes && (
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-[#525E57]">Catatan</dt>
                                            <dd className="max-w-xs text-right text-[#1C2420]">{booking.notes}</dd>
                                        </div>
                                    )}
                                    {booking.payment_method && (
                                        <div className="flex justify-between gap-4 py-2.5">
                                            <dt className="text-[#525E57]">Metode</dt>
                                            <dd className="text-right font-bold text-[#1C2420] uppercase">
                                                {booking.payment_method === 'cash' ? 'Tunai' : 'Transfer Bank'}
                                            </dd>
                                        </div>
                                    )}
                                    <div className="flex justify-between gap-4 pt-3.5">
                                        <dt className="font-bold text-[#1C2420]">Total</dt>
                                        <dd className="font-mono text-lg font-extrabold text-[#1B543E]">
                                            {formatRupiah(booking.total_price)}
                                        </dd>
                                    </div>
                                </dl>
                            </section>
                        </div>

                        <div className="space-y-5 lg:col-span-5">
                            <section className="rounded-3xl border border-[#DDD8CE] bg-white p-5">
                                <h2 className="font-display text-base font-bold text-[#1C2420]">Riwayat</h2>
                                {booking.events && booking.events.length > 0 ? (
                                    <ol className="mt-4 space-y-3.5">
                                        {booking.events.map((ev, index) => (
                                            <li
                                                key={`${ev.type}-${ev.created_at}-${index}`}
                                                className="relative flex gap-3"
                                            >
                                                <div className="flex flex-col items-center">
                                                    <span className="mt-1 size-2.5 shrink-0 rounded-full bg-[#1B543E] ring-4 ring-[#E7F2EC]" />
                                                    {index < booking.events.length - 1 && (
                                                        <span className="mt-1 w-px flex-1 bg-[#DDD8CE]" />
                                                    )}
                                                </div>
                                                <div className="pb-1.5">
                                                    <p className="text-xs font-bold text-[#1C2420]">{ev.label}</p>
                                                    {ev.note && (
                                                        <p className="mt-0.5 text-xs text-[#525E57]">{ev.note}</p>
                                                    )}
                                                    <p className="mt-0.5 font-mono text-xs text-[#525E57]">
                                                        {formatDateTimeWIB(ev.created_at)}
                                                    </p>
                                                </div>
                                            </li>
                                        ))}
                                    </ol>
                                ) : (
                                    <p className="mt-3 text-xs text-[#525E57]">Belum ada aktivitas.</p>
                                )}
                            </section>

                            <section className="space-y-2.5 rounded-3xl border border-[#DDD8CE] bg-white p-5">
                                {whatsappHref && (
                                    <a
                                        href={whatsappHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#1B543E] px-4 text-xs font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                                    >
                                        <WhatsAppIcon className="size-4 text-[#D7E8DF]" />
                                        Hubungi Admin WhatsApp
                                    </a>
                                )}

                                <Link
                                    href={`/booking/${encodeURIComponent(booking.code)}/print`}
                                    className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#948D7E] bg-[#F7F5F0] px-4 text-xs font-bold text-[#1C2420] transition hover:bg-[#EAE6DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                                >
                                    <FileTextIcon className="size-4 text-[#1B543E]" />
                                    Cetak Bukti Booking
                                </Link>

                                {canCancel && (
                                    <button
                                        type="button"
                                        onClick={() => setCancelOpen(true)}
                                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-rose-300 bg-white px-4 text-xs font-bold text-rose-800 transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                                    >
                                        Batalkan Booking
                                    </button>
                                )}
                            </section>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={cancelOpen}
                onClose={() => setCancelOpen(false)}
                onConfirm={(reason) => void handleCancelBooking(reason)}
                title="Batalkan Booking?"
                description="Jadwal unit akan dilepas kembali dan dapat dipesan oleh penyewa lain."
                confirmLabel="Ya, Batalkan Booking"
                variant="danger"
                loading={cancelling}
                reasonMode="optional"
                reasonLabel="Alasan pembatalan"
                reasonPlaceholder="Contoh: Jadwal perjalanan berubah"
            />
        </PublicLayout>
    );
}
