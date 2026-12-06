import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftIcon, PrinterIcon } from '@/components/Icons';
import { ErrorState, ShopLogo, SkeletonBlock, StatusBadge, categoryLabel, transmissionLabel } from '@/components/Ui';
import { ApiRequestError, apiRequest } from '@/lib/api';
import { formatDateTimeWIB, formatDateWithDayID, formatRupiah } from '@/lib/format';
import type { Booking, FullShop, SharedPageProps, ShopResponse } from '@/types';

interface Props {
    code: string;
}

export default function BookingPrint({ code }: Props) {
    const { props } = usePage<SharedPageProps>();
    const sharedShop = props.shop;

    const [booking, setBooking] = useState<Booking | null>(null);
    const [shop, setShop] = useState<FullShop | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadData = useCallback(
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
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat bukti booking.';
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
        void loadData(controller.signal);
        return () => controller.abort();
    }, [loadData]);

    const shopName = shop?.name || sharedShop?.name || 'Jogja Trans Rental';
    const shopAddress = shop?.address || sharedShop?.address || '';
    const shopWhatsapp = shop?.whatsapp || sharedShop?.whatsapp || '';
    const shopLogo = shop?.logo_url !== undefined ? shop.logo_url : (sharedShop?.logo_url ?? null);

    return (
        <div className="min-h-screen bg-[#F7F5F0] py-6 text-[#1C2420] print:bg-white print:py-0">
            <Head title={`Bukti Booking ${code} | ${shopName}`} />

            <div className="no-print mx-auto mb-5 flex max-w-3xl flex-wrap items-center justify-between gap-2.5 px-4">
                <Link
                    href={`/booking/${encodeURIComponent(code)}`}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#948D7E] bg-white px-3.5 py-2 text-xs font-bold whitespace-nowrap text-[#1C2420] transition hover:bg-[#F1EFE9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                >
                    <ArrowLeftIcon className="size-4 shrink-0 text-[#1B543E]" />
                    Detail Booking
                </Link>
                <button
                    type="button"
                    onClick={() => window.print()}
                    disabled={loading || !booking}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#1B543E] px-4 py-2 text-xs font-bold whitespace-nowrap text-white shadow-xs transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:opacity-50"
                >
                    <PrinterIcon className="size-4 shrink-0 text-[#F3C86A]" />
                    Cetak / Simpan PDF
                </button>
            </div>

            <div className="mx-auto max-w-3xl px-4 print:max-w-none print:px-0">
                {loading ? (
                    <div className="space-y-4 rounded-3xl border border-[#DDD8CE] bg-white p-8">
                        <SkeletonBlock className="h-8 w-56 bg-[#EAE6DC]" />
                        <SkeletonBlock className="h-4 w-80 bg-[#EAE6DC]" />
                        <SkeletonBlock className="h-48 w-full bg-[#EAE6DC]" />
                    </div>
                ) : error || !booking ? (
                    <ErrorState
                        title="Bukti booking tidak tersedia"
                        message={error || 'Data booking tidak ditemukan.'}
                        onRetry={() => {
                            setLoading(true);
                            void loadData();
                        }}
                    />
                ) : (
                    <article className="overflow-hidden rounded-3xl border border-[#DDD8CE] bg-white print:rounded-none print:border-0">
                        <div className="h-1.5 bg-[#1B543E] print:hidden" />

                        <div className="p-6 sm:p-10 print:p-0">
                            <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-start">
                                <div className="flex items-start gap-3">
                                    <ShopLogo name={shopName} logoUrl={shopLogo} size="lg" />
                                    <div>
                                        <h1 className="font-display text-xl font-extrabold text-slate-900">
                                            {shopName}
                                        </h1>
                                        {shopAddress && (
                                            <p className="mt-0.5 max-w-md text-xs text-slate-600">{shopAddress}</p>
                                        )}
                                        <p className="mt-0.5 text-xs text-slate-500">
                                            {shopWhatsapp && `WhatsApp: ${shopWhatsapp}`}
                                            {shop?.email && ` · ${shop.email}`}
                                        </p>
                                    </div>
                                </div>

                                <div className="sm:text-right">
                                    <p className="text-[11px] font-bold tracking-widest text-slate-500 uppercase">
                                        Bukti Booking
                                    </p>
                                    <p className="mt-0.5 font-mono text-xl font-extrabold text-slate-900">
                                        {booking.code}
                                    </p>
                                    <div className="mt-2 inline-block">
                                        <StatusBadge status={booking.status} />
                                    </div>
                                </div>
                            </header>

                            <section className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
                                <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                                    <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                                        Data Penyewa
                                    </h2>
                                    <dl className="mt-2.5 space-y-1.5 text-xs">
                                        <div className="flex justify-between gap-2">
                                            <dt className="text-slate-500">Nama</dt>
                                            <dd className="font-semibold text-slate-900">{booking.customer_name}</dd>
                                        </div>
                                        <div className="flex justify-between gap-2">
                                            <dt className="text-slate-500">WhatsApp</dt>
                                            <dd className="font-mono font-medium text-slate-900">
                                                {booking.customer_phone}
                                            </dd>
                                        </div>
                                        {booking.customer_email && (
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-slate-500">Email</dt>
                                                <dd className="font-medium text-slate-900">{booking.customer_email}</dd>
                                            </div>
                                        )}
                                        <div className="flex justify-between gap-2">
                                            <dt className="text-slate-500">Tanggal Pesan</dt>
                                            <dd className="text-slate-700">{formatDateTimeWIB(booking.created_at)}</dd>
                                        </div>
                                    </dl>
                                </div>

                                <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                                    <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                                        Jadwal Sewa
                                    </h2>
                                    <dl className="mt-2.5 space-y-1.5 text-xs">
                                        <div className="flex justify-between gap-2">
                                            <dt className="text-slate-500">Ambil Unit</dt>
                                            <dd className="font-semibold text-slate-900">
                                                {formatDateWithDayID(booking.start_on)}, {booking.pickup_time} WIB
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2">
                                            <dt className="text-slate-500">Kembali Unit</dt>
                                            <dd className="font-semibold text-slate-900">
                                                {formatDateWithDayID(booking.end_on)}, {booking.return_time} WIB
                                            </dd>
                                        </div>
                                        <div className="flex justify-between gap-2">
                                            <dt className="text-slate-500">Durasi</dt>
                                            <dd className="font-semibold text-slate-900">{booking.days} hari</dd>
                                        </div>
                                        {booking.paid_at && (
                                            <div className="flex justify-between gap-2">
                                                <dt className="text-slate-500">Lunas Pada</dt>
                                                <dd className="font-medium text-emerald-700">
                                                    {formatDateTimeWIB(booking.paid_at)}
                                                </dd>
                                            </div>
                                        )}
                                    </dl>
                                </div>
                            </section>

                            <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200">
                                <div className="divide-y divide-slate-200 text-xs sm:hidden print:hidden">
                                    <div className="p-4">
                                        <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                                            Unit Kendaraan
                                        </p>
                                        <p className="mt-1 text-sm font-bold text-slate-900">{booking.unit.name}</p>
                                        <p className="mt-0.5 text-[11px] text-slate-500">
                                            {categoryLabel(booking.unit.category)} ·{' '}
                                            {transmissionLabel(booking.unit.transmission)} · {booking.unit.seats} kursi
                                            · {booking.unit.year}
                                            {booking.unit.plate_number ? ` · ${booking.unit.plate_number}` : ''}
                                        </p>
                                        <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-slate-700">
                                            <span>
                                                {formatRupiah(booking.daily_price)} × {booking.days} hari
                                            </span>
                                            <span className="font-mono font-semibold text-slate-900">
                                                {formatRupiah(booking.total_price)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between bg-slate-50 px-4 py-3">
                                        <span className="font-bold text-slate-900">Total Biaya Sewa</span>
                                        <span className="font-mono text-base font-extrabold text-[#0E5E43]">
                                            {formatRupiah(booking.total_price)}
                                        </span>
                                    </div>
                                </div>

                                <div className="hidden overflow-x-auto sm:block print:block">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                            <tr>
                                                <th className="px-4 py-3 font-semibold">Unit Kendaraan</th>
                                                <th className="px-4 py-3 font-semibold">Tarif / Hari</th>
                                                <th className="px-4 py-3 font-semibold">Durasi</th>
                                                <th className="px-4 py-3 text-right font-semibold">Subtotal</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr>
                                                <td className="px-4 py-3.5">
                                                    <p className="font-bold text-slate-900">{booking.unit.name}</p>
                                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                                        {categoryLabel(booking.unit.category)} ·{' '}
                                                        {transmissionLabel(booking.unit.transmission)} ·{' '}
                                                        {booking.unit.seats} kursi · {booking.unit.year}
                                                        {booking.unit.plate_number
                                                            ? ` · ${booking.unit.plate_number}`
                                                            : ''}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5 font-mono whitespace-nowrap text-slate-700">
                                                    {formatRupiah(booking.daily_price)}
                                                </td>
                                                <td className="px-4 py-3.5 whitespace-nowrap text-slate-700">
                                                    {booking.days} hari
                                                </td>
                                                <td className="px-4 py-3.5 text-right font-mono font-semibold whitespace-nowrap text-slate-900">
                                                    {formatRupiah(booking.total_price)}
                                                </td>
                                            </tr>
                                        </tbody>
                                        <tfoot className="border-t border-slate-200 bg-slate-50">
                                            <tr>
                                                <td
                                                    colSpan={3}
                                                    className="px-4 py-3 text-right text-sm font-bold text-slate-900"
                                                >
                                                    Total Biaya Sewa
                                                </td>
                                                <td className="px-4 py-3 text-right font-mono text-base font-extrabold whitespace-nowrap text-[#0E5E43]">
                                                    {formatRupiah(booking.total_price)}
                                                </td>
                                            </tr>
                                        </tfoot>
                                    </table>
                                </div>
                            </section>

                            {booking.notes && (
                                <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                                    <span className="font-semibold text-slate-700">Catatan Penyewa: </span>
                                    <span className="text-slate-600">{booking.notes}</span>
                                </section>
                            )}

                            {shop?.pickup_instructions && (
                                <section className="mt-5 rounded-xl border border-slate-200 p-4 text-xs">
                                    <h2 className="font-bold text-slate-900">Instruksi Pengambilan</h2>
                                    <p className="mt-1 whitespace-pre-line leading-relaxed text-slate-600">
                                        {shop.pickup_instructions}
                                    </p>
                                </section>
                            )}

                            {shop?.terms && (
                                <section className="mt-4 border-t border-slate-200 pt-4 text-[11px] leading-relaxed text-slate-500">
                                    <h2 className="font-bold text-slate-700">Syarat & Ketentuan</h2>
                                    <p className="mt-1 whitespace-pre-line">{shop.terms}</p>
                                </section>
                            )}
                        </div>
                    </article>
                )}
            </div>
        </div>
    );
}
