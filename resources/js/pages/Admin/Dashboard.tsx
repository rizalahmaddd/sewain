import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    CalendarIcon,
    CarIcon,
    ChevronRightIcon,
    ClockIcon,
    ExternalLinkIcon,
    ReceiptIcon,
    RefreshIcon,
    WalletIcon,
} from '@/components/Icons';
import { CopyButton, ErrorState, SkeletonBlock, StatusBadge } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import {
    formatDateID,
    formatDateRangeID,
    formatDateShortID,
    formatDateWithDayID,
    formatRupiah,
    formatRupiahCompact,
} from '@/lib/format';
import type { Booking, DashboardResponse, FinanceResponse, SharedPageProps } from '@/types';

function RevenueBarChart({ data }: { data: DashboardResponse['revenue_chart'] }) {
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

    const maxRevenue = useMemo(() => {
        let max = 0;
        for (const item of data) {
            const val = Number(item.revenue);
            if (Number.isFinite(val) && val > max) {
                max = val;
            }
        }
        return max;
    }, [data]);

    const total30Days = useMemo(
        () => data.reduce((sum, item) => sum + (Number.isFinite(Number(item.revenue)) ? Number(item.revenue) : 0), 0),
        [data],
    );

    const activeItem = hoveredIndex !== null ? data[hoveredIndex] : null;

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                    <h2 className="text-sm font-bold text-slate-900">Pendapatan 30 Hari Terakhir</h2>
                    <p className="text-xs text-slate-500">Berdasarkan tanggal pelunasan booking</p>
                </div>
                <div className="text-left sm:text-right">
                    {activeItem ? (
                        <div>
                            <p className="text-[11px] font-medium text-slate-500">{formatDateID(activeItem.date)}</p>
                            <p className="text-sm font-extrabold text-emerald-700">
                                {formatRupiah(activeItem.revenue)}
                            </p>
                        </div>
                    ) : (
                        <div>
                            <p className="text-[11px] font-medium text-slate-500">Total 30 Hari</p>
                            <p className="text-sm font-extrabold text-slate-900">{formatRupiah(total30Days)}</p>
                        </div>
                    )}
                </div>
            </div>

            {data.length === 0 ? (
                <div className="mt-6 rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-500">
                    Belum ada data pendapatan pada 30 hari terakhir.
                </div>
            ) : (
                <div className="mt-5">
                    <div className="flex items-end gap-1 sm:gap-1.5" style={{ height: 160 }}>
                        <div className="hidden h-full flex-col justify-between pr-2 text-[10px] font-medium text-slate-500 sm:flex">
                            <span>{maxRevenue > 0 ? formatRupiahCompact(maxRevenue) : 'Rp 0'}</span>
                            <span>{maxRevenue > 0 ? formatRupiahCompact(maxRevenue / 2) : ''}</span>
                            <span>Rp 0</span>
                        </div>

                        <div className="flex h-full flex-1 items-end gap-1">
                            {data.map((point, idx) => {
                                const val = Number(point.revenue);
                                const pct =
                                    maxRevenue > 0 && Number.isFinite(val) ? Math.max(4, (val / maxRevenue) * 100) : 4;
                                const isZero = !Number.isFinite(val) || val <= 0;
                                const isHovered = hoveredIndex === idx;

                                return (
                                    <button
                                        key={point.date}
                                        type="button"
                                        onClick={() => setHoveredIndex((prev) => (prev === idx ? null : idx))}
                                        onMouseEnter={() => setHoveredIndex(idx)}
                                        onMouseLeave={() => setHoveredIndex(null)}
                                        onFocus={() => setHoveredIndex(idx)}
                                        onBlur={() => setHoveredIndex(null)}
                                        aria-label={`${formatDateID(point.date)}: ${formatRupiah(point.revenue)}`}
                                        className="group flex h-full flex-1 flex-col justify-end rounded-t-sm focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 focus-visible:outline-none"
                                    >
                                        <div
                                            style={{ height: `${isZero ? 3 : pct}%` }}
                                            className={`w-full rounded-t-sm transition-all ${
                                                isZero
                                                    ? 'bg-slate-200 group-hover:bg-slate-300'
                                                    : isHovered
                                                      ? 'bg-emerald-500'
                                                      : 'bg-emerald-600/85 group-hover:bg-emerald-500'
                                            }`}
                                        />
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="mt-2 flex justify-between text-[10px] font-medium text-slate-500 sm:pl-14">
                        <span>{formatDateShortID(data[0].date)}</span>
                        {data.length > 2 && <span>{formatDateShortID(data[Math.floor(data.length / 2)].date)}</span>}
                        <span>{formatDateShortID(data[data.length - 1].date)}</span>
                    </div>
                </div>
            )}
        </section>
    );
}

function BookingMiniList({
    title,
    emptyText,
    bookings,
    accentBadge,
}: {
    title: string;
    emptyText: string;
    bookings: Booking[];
    accentBadge?: string;
}) {
    return (
        <section className="flex flex-col rounded-2xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <h2 className="text-sm font-bold text-slate-900">{title}</h2>
                <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        bookings.length > 0 && accentBadge ? accentBadge : 'bg-slate-100 text-slate-600'
                    }`}
                >
                    {bookings.length}
                </span>
            </div>

            {bookings.length === 0 ? (
                <div className="flex flex-1 items-center justify-center px-5 py-8 text-center text-xs text-slate-500">
                    {emptyText}
                </div>
            ) : (
                <div className="divide-y divide-slate-100">
                    {bookings.map((b) => (
                        <Link
                            key={b.code}
                            href={`/admin/bookings/${encodeURIComponent(b.code)}`}
                            className="flex items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-slate-50"
                        >
                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-slate-900">{b.code}</span>
                                    <StatusBadge status={b.status} compact />
                                </div>
                                <p className="mt-1 truncate text-xs font-semibold text-slate-800">
                                    {b.customer_name} · {b.unit?.name}
                                </p>
                                <p className="mt-0.5 text-[11px] text-slate-500">
                                    {formatDateRangeID(b.start_on, b.end_on)} · {b.pickup_time}–{b.return_time} WIB
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <span className="text-xs font-bold text-slate-900">{formatRupiah(b.total_price)}</span>
                                <ChevronRightIcon className="size-4 text-slate-400" />
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </section>
    );
}

export default function AdminDashboard() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user, loadingUser, refreshCounts } = useAdmin();
    const isOwner = user?.role === 'owner';

    const [data, setData] = useState<DashboardResponse | null>(null);
    const [financeMonth, setFinanceMonth] = useState<FinanceResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [storeUrl, setStoreUrl] = useState('');

    useEffect(() => {
        if (typeof window !== 'undefined') {
            setStoreUrl(window.location.origin);
        }
    }, []);

    const fetchDashboard = useCallback(
        async (signal?: AbortSignal) => {
            try {
                const res = await apiRequest<DashboardResponse>('/api/admin/dashboard', {
                    auth: true,
                    signal,
                });
                setData(res);
                setError(null);
                void refreshCounts();
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat data dashboard.';
                setError(message);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [refreshCounts],
    );

    const fetchOwnerFinance = useCallback(
        async (signal?: AbortSignal) => {
            if (loadingUser || !isOwner) {
                return;
            }
            try {
                const res = await apiRequest<FinanceResponse>('/api/admin/finance', {
                    auth: true,
                    signal,
                });
                setFinanceMonth(res);
            } catch {
                // Keep dashboard resilient if optional finance summary fails.
            }
        },
        [loadingUser, isOwner],
    );

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        void fetchDashboard(controller.signal);
        return () => controller.abort();
    }, [fetchDashboard]);

    useEffect(() => {
        if (loadingUser || !isOwner) {
            return;
        }
        const controller = new AbortController();
        void fetchOwnerFinance(controller.signal);
        return () => controller.abort();
    }, [loadingUser, isOwner, fetchOwnerFinance]);

    return (
        <AdminLayout
            title="Dashboard"
            subtitle={
                data?.today
                    ? `Ringkasan operasional · ${formatDateWithDayID(data.today)}`
                    : 'Ringkasan operasional rental'
            }
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        <Link
                            href="/admin/calendar"
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <CalendarIcon className="size-4 text-emerald-600" />
                            Kalender Jadwal
                        </Link>
                        <Link
                            href="/admin/bookings"
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <ReceiptIcon className="size-4" />
                            Kelola Booking
                        </Link>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setLoading(true);
                            void fetchDashboard();
                            void fetchOwnerFinance();
                        }}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                </div>
            }
        >
            <Head title={`Dashboard Admin | ${shopName}`} />

            {loading ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <SkeletonBlock key={i} className="h-28 rounded-2xl" />
                        ))}
                    </div>
                    <SkeletonBlock className="h-60 rounded-2xl" />
                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <SkeletonBlock className="h-56 rounded-2xl" />
                        <SkeletonBlock className="h-56 rounded-2xl" />
                    </div>
                </div>
            ) : error || !data ? (
                <ErrorState
                    message={error || 'Gagal memuat dashboard.'}
                    onRetry={() => {
                        setLoading(true);
                        void fetchDashboard();
                    }}
                />
            ) : (
                <div className="space-y-6">
                    {storeUrl && (
                        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-5 py-4 sm:flex-row sm:items-center">
                            <div className="min-w-0">
                                <p className="text-xs font-bold text-emerald-900">Link Booking Pelanggan</p>
                                <p className="truncate font-mono text-xs text-emerald-800">{storeUrl}</p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                                <CopyButton value={storeUrl} label="Salin Link Toko" />
                                <a
                                    href={storeUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-emerald-200 bg-white px-3 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:min-h-9"
                                >
                                    Buka
                                    <ExternalLinkIcon className="size-3.5" />
                                </a>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Pendapatan Bulan Ini</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                                {formatRupiah(data.stats.revenue_month)}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">
                                {data.stats.bookings_month} booking bulan ini
                            </p>
                        </div>

                        <Link
                            href="/admin/bookings?status=waiting_verification"
                            className={`rounded-2xl border p-4 transition ${
                                data.stats.waiting_verification > 0
                                    ? 'border-sky-300 bg-sky-50/70 hover:bg-sky-50'
                                    : 'border-slate-200 bg-white hover:bg-slate-50'
                            }`}
                        >
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-600">Perlu Verifikasi</p>
                                <ClockIcon className="size-4 text-sky-600" />
                            </div>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                                {data.stats.waiting_verification}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">
                                +{data.stats.pending_payment} menunggu transfer
                            </p>
                        </Link>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <div className="flex items-center justify-between">
                                <p className="text-xs font-medium text-slate-500">Unit Terpakai Hari Ini</p>
                                <CarIcon className="size-4 text-emerald-600" />
                            </div>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                                {data.stats.units_rented_today}
                                <span className="text-sm font-medium text-slate-500"> / {data.stats.units_total}</span>
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">
                                {data.stats.ongoing} sedang disewa saat ini
                            </p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Menunggu Pembayaran</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-amber-700">
                                {data.stats.pending_payment}
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">Jadwal ditahan sementara</p>
                        </div>
                    </div>

                    {isOwner && financeMonth && (
                        <Link
                            href="/admin/finance"
                            className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-emerald-300 hover:bg-emerald-50/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:flex-row sm:items-center"
                        >
                            <div className="flex items-center gap-3">
                                <span
                                    className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${
                                        Number(financeMonth.summary.net_profit) >= 0
                                            ? 'bg-emerald-50 text-emerald-700'
                                            : 'bg-rose-50 text-rose-700'
                                    }`}
                                >
                                    <WalletIcon className="size-5" />
                                </span>
                                <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <p className="text-xs font-bold text-slate-900">Laba Bulan Ini</p>
                                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                            Margin {financeMonth.summary.profit_margin.toFixed(1).replace('.', ',')}%
                                        </span>
                                    </div>
                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                        Pendapatan bersih {formatRupiah(financeMonth.summary.net_income)} · Pengeluaran{' '}
                                        {formatRupiah(financeMonth.summary.expenses)}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center justify-between gap-3 sm:justify-end">
                                <span
                                    className={`text-lg font-extrabold ${
                                        Number(financeMonth.summary.net_profit) >= 0
                                            ? 'text-emerald-700'
                                            : 'text-rose-700'
                                    }`}
                                >
                                    {formatRupiah(financeMonth.summary.net_profit)}
                                </span>
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                                    Laporan Keuangan
                                    <ChevronRightIcon className="size-4" />
                                </span>
                            </div>
                        </Link>
                    )}

                    <RevenueBarChart data={data.revenue_chart ?? []} />

                    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        <BookingMiniList
                            title="Perlu Verifikasi Pembayaran"
                            emptyText="Tidak ada bukti bayar yang menunggu dicek."
                            bookings={data.needs_verification ?? []}
                            accentBadge="bg-sky-100 text-sky-800"
                        />
                        <BookingMiniList
                            title="Pengambilan Unit Hari Ini"
                            emptyText="Tidak ada jadwal pengambilan unit hari ini."
                            bookings={data.pickups_today ?? []}
                            accentBadge="bg-emerald-100 text-emerald-800"
                        />
                        <BookingMiniList
                            title="Pengembalian Unit Hari Ini"
                            emptyText="Tidak ada jadwal pengembalian unit hari ini."
                            bookings={data.returns_today ?? []}
                            accentBadge="bg-indigo-100 text-indigo-800"
                        />
                        <BookingMiniList
                            title="Jadwal Terkonfirmasi (7 Hari ke Depan)"
                            emptyText="Belum ada jadwal terkonfirmasi dalam 7 hari ke depan."
                            bookings={data.upcoming ?? []}
                        />
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
