import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon, ReceiptIcon, RefreshIcon, SearchIcon } from '@/components/Icons';
import { ManualBookingModal } from '@/components/ManualBookingModal';
import { EmptyState, ErrorState, SkeletonBlock, StatusBadge } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import { formatDateRangeID, formatRupiah } from '@/lib/format';
import type { AdminBookingListItem, BookingCounts, BookingStatus, PaginatedResponse, SharedPageProps } from '@/types';

const STATUS_TABS: Array<{ key: '' | BookingStatus; countKey: keyof BookingCounts; label: string }> = [
    { key: '', countKey: 'all', label: 'Semua' },
    { key: 'waiting_verification', countKey: 'waiting_verification', label: 'Perlu Verifikasi' },
    { key: 'pending_payment', countKey: 'pending_payment', label: 'Menunggu Bayar' },
    { key: 'confirmed', countKey: 'confirmed', label: 'Terkonfirmasi' },
    { key: 'ongoing', countKey: 'ongoing', label: 'Sedang Disewa' },
    { key: 'completed', countKey: 'completed', label: 'Selesai' },
    { key: 'cancelled', countKey: 'cancelled', label: 'Dibatalkan' },
    { key: 'expired', countKey: 'expired', label: 'Kedaluwarsa' },
];

export default function AdminBookingsIndex() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { counts, refreshCounts } = useAdmin();

    const [statusFilter, setStatusFilter] = useState<'' | BookingStatus>(() => {
        if (typeof window === 'undefined') {
            return '';
        }
        const initial = new URLSearchParams(window.location.search).get('status');
        if (
            initial === 'pending_payment' ||
            initial === 'waiting_verification' ||
            initial === 'confirmed' ||
            initial === 'ongoing' ||
            initial === 'completed' ||
            initial === 'cancelled' ||
            initial === 'expired'
        ) {
            return initial;
        }
        return '';
    });

    const [searchInput, setSearchInput] = useState('');
    const [debouncedQ, setDebouncedQ] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [page, setPage] = useState(1);

    const [result, setResult] = useState<PaginatedResponse<AdminBookingListItem> | null>(null);
    const [localCounts, setLocalCounts] = useState<BookingCounts | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [manualModalOpen, setManualModalOpen] = useState(false);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQ(searchInput.trim());
            setPage(1);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    const fetchBookings = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (statusFilter) {
                    params.set('status', statusFilter);
                }
                if (debouncedQ) {
                    params.set('q', debouncedQ);
                }
                if (fromDate) {
                    params.set('from', fromDate);
                }
                if (toDate) {
                    params.set('to', toDate);
                }
                params.set('page', String(page));

                const [listRes, countsRes] = await Promise.all([
                    apiRequest<PaginatedResponse<AdminBookingListItem>>(`/api/admin/bookings?${params.toString()}`, {
                        auth: true,
                        signal,
                    }),
                    apiRequest<BookingCounts>('/api/admin/bookings/counts', { auth: true, signal }).catch(() => null),
                ]);
                setResult(listRes);
                if (countsRes) {
                    setLocalCounts(countsRes);
                }
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat daftar booking.';
                setError(message);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [statusFilter, debouncedQ, fromDate, toDate, page],
    );

    useEffect(() => {
        const controller = new AbortController();
        void fetchBookings(controller.signal);
        return () => controller.abort();
    }, [fetchBookings]);

    const activeCounts = localCounts ?? counts;
    const items = result?.data ?? [];

    function resetFilters() {
        setStatusFilter('');
        setSearchInput('');
        setDebouncedQ('');
        setFromDate('');
        setToDate('');
        setPage(1);
    }

    const hasActiveFilters = Boolean(statusFilter || debouncedQ || fromDate || toDate);

    return (
        <AdminLayout
            title="Daftar Booking"
            subtitle="Kelola verifikasi pembayaran, serah terima unit, dan booking manual"
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => void fetchBookings()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={() => setManualModalOpen(true)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <PlusIcon className="size-4" />
                        Booking Manual
                    </button>
                </div>
            }
        >
            <Head title={`Daftar Booking | ${shopName}`} />

            <div
                className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1"
                role="tablist"
                aria-label="Filter status booking"
            >
                {STATUS_TABS.map((tab) => {
                    const active = statusFilter === tab.key;
                    const count = activeCounts?.[tab.countKey];
                    return (
                        <button
                            key={tab.countKey}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                                setStatusFilter(tab.key);
                                setPage(1);
                            }}
                            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                active
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <span>{tab.label}</span>
                            {typeof count === 'number' && (
                                <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                                        active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                                    }`}
                                >
                                    {count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            <div className="mb-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-5">
                    <label htmlFor="bookings-search" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Cari Booking
                    </label>
                    <div className="relative">
                        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                            id="bookings-search"
                            type="search"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Kode booking, nama, atau No. HP..."
                            className="min-h-11 w-full rounded-xl border border-slate-300 pr-3 pl-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                </div>
                <div className="sm:col-span-3">
                    <label htmlFor="bookings-from" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Dari Tanggal Sewa
                    </label>
                    <input
                        id="bookings-from"
                        type="date"
                        value={fromDate}
                        onChange={(e) => {
                            setFromDate(e.target.value);
                            setPage(1);
                        }}
                        className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    />
                </div>
                <div className="sm:col-span-3">
                    <label htmlFor="bookings-to" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Sampai Tanggal Sewa
                    </label>
                    <input
                        id="bookings-to"
                        type="date"
                        value={toDate}
                        min={fromDate || undefined}
                        onChange={(e) => {
                            setToDate(e.target.value);
                            setPage(1);
                        }}
                        className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    />
                </div>
                <div className="sm:col-span-1">
                    <button
                        type="button"
                        onClick={resetFilters}
                        disabled={!hasActiveFilters}
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-40"
                    >
                        Reset
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <SkeletonBlock key={i} className="h-14 w-full" />
                    ))}
                </div>
            ) : error ? (
                <ErrorState message={error} onRetry={() => void fetchBookings()} />
            ) : items.length === 0 ? (
                <EmptyState
                    icon={<ReceiptIcon className="size-6" />}
                    title="Tidak ada booking yang cocok"
                    description={
                        hasActiveFilters
                            ? 'Coba ubah filter status, kata kunci pencarian, atau rentang tanggal.'
                            : 'Belum ada booking masuk saat ini.'
                    }
                    action={
                        hasActiveFilters ? (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex min-h-11 items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Hapus Filter
                            </button>
                        ) : undefined
                    }
                />
            ) : (
                <>
                    <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:block">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold">Kode</th>
                                        <th className="px-4 py-3 font-semibold">Penyewa</th>
                                        <th className="px-4 py-3 font-semibold">Unit</th>
                                        <th className="px-4 py-3 font-semibold">Jadwal Sewa</th>
                                        <th className="px-4 py-3 font-semibold">Status</th>
                                        <th className="px-4 py-3 text-right font-semibold">Total</th>
                                        <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {items.map((item) => {
                                        const unitName = item.unit?.name ?? item.unit_name ?? '-';
                                        return (
                                            <tr key={item.code} className="transition hover:bg-slate-50/80">
                                                <td className="px-4 py-3.5">
                                                    <Link
                                                        href={`/admin/bookings/${encodeURIComponent(item.code)}`}
                                                        className="font-mono font-bold text-slate-900 hover:text-emerald-700"
                                                    >
                                                        {item.code}
                                                    </Link>
                                                    <p className="mt-0.5 text-[10px] font-medium text-slate-500 uppercase">
                                                        {item.source === 'manual' ? 'Manual' : 'Online'}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <p className="font-semibold text-slate-900">{item.customer_name}</p>
                                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                                        {item.customer_phone}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5 font-medium text-slate-800">{unitName}</td>
                                                <td className="px-4 py-3.5">
                                                    <p className="font-medium text-slate-800">
                                                        {formatDateRangeID(item.start_on, item.end_on)}
                                                    </p>
                                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                                        {item.pickup_time}–{item.return_time} WIB
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    <StatusBadge status={item.status} compact />
                                                </td>
                                                <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                                                    {formatRupiah(item.total_price)}
                                                </td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <Link
                                                        href={`/admin/bookings/${encodeURIComponent(item.code)}`}
                                                        className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-100"
                                                    >
                                                        Detail
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                        {items.map((item) => {
                            const unitName = item.unit?.name ?? item.unit_name ?? '-';
                            return (
                                <Link
                                    key={item.code}
                                    href={`/admin/bookings/${encodeURIComponent(item.code)}`}
                                    className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition active:bg-slate-50"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <span className="font-mono text-xs font-bold text-slate-900">
                                                {item.code}
                                            </span>
                                            <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 uppercase">
                                                {item.source === 'manual' ? 'Manual' : 'Online'}
                                            </span>
                                        </div>
                                        <StatusBadge status={item.status} compact />
                                    </div>
                                    <p className="mt-2 text-sm font-bold text-slate-900">{item.customer_name}</p>
                                    <p className="text-xs text-slate-500">
                                        {item.customer_phone} · {unitName}
                                    </p>
                                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs">
                                        <span className="text-slate-600">
                                            {formatDateRangeID(item.start_on, item.end_on)}
                                        </span>
                                        <span className="font-extrabold text-emerald-700">
                                            {formatRupiah(item.total_price)}
                                        </span>
                                    </div>
                                </Link>
                            );
                        })}
                    </div>

                    {result && result.last_page > 1 && (
                        <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row">
                            <p className="text-slate-500">
                                Menampilkan {result.from ?? 0}–{result.to ?? 0} dari {result.total} booking
                            </p>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={result.current_page <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-40"
                                >
                                    <ChevronLeftIcon className="size-4" />
                                    Sebelumnya
                                </button>
                                <span className="px-2 font-semibold text-slate-700">
                                    Hal {result.current_page} / {result.last_page}
                                </span>
                                <button
                                    type="button"
                                    disabled={result.current_page >= result.last_page}
                                    onClick={() => setPage((p) => Math.min(result.last_page, p + 1))}
                                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-40"
                                >
                                    Berikutnya
                                    <ChevronRightIcon className="size-4" />
                                </button>
                            </div>
                        </div>
                    )}
                </>
            )}

            <ManualBookingModal
                open={manualModalOpen}
                onClose={() => setManualModalOpen(false)}
                onCreated={() => {
                    void fetchBookings();
                    void refreshCounts();
                }}
            />
        </AdminLayout>
    );
}
