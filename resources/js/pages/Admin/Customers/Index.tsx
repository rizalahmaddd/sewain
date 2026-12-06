import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import {
    AwardIcon,
    BanIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    ContactIcon,
    RefreshIcon,
    SearchIcon,
    WhatsAppIcon,
} from '@/components/Icons';
import { EmptyState, ErrorState, SkeletonBlock } from '@/components/Ui';
import { AdminLayout } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import { formatDateTimeWIB, formatRupiah, normalizePhoneID, toWhatsAppNumber } from '@/lib/format';
import type { Customer, CustomerFilter, CustomerSort, PaginatedResponse, SharedPageProps } from '@/types';

const FILTER_CHIPS: Array<{ key: CustomerFilter; label: string }> = [
    { key: 'all', label: 'Semua' },
    { key: 'repeat', label: 'Pelanggan Setia' },
    { key: 'blacklisted', label: 'Daftar Hitam' },
];

function CustomerBadges({ customer }: { customer: Customer }) {
    return (
        <div className="flex flex-wrap items-center gap-1.5">
            {customer.bookings >= 3 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    <AwardIcon className="size-3 shrink-0" />
                    Pelanggan setia
                </span>
            )}
            {customer.blacklisted && (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                    <BanIcon className="size-3 shrink-0" />
                    Daftar hitam
                </span>
            )}
        </div>
    );
}

export default function AdminCustomersIndex() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';

    const [searchInput, setSearchInput] = useState('');
    const [debouncedQ, setDebouncedQ] = useState('');
    const [filter, setFilter] = useState<CustomerFilter>('all');
    const [sort, setSort] = useState<CustomerSort>('recent');
    const [page, setPage] = useState(1);

    const [result, setResult] = useState<PaginatedResponse<Customer> | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQ(searchInput.trim());
            setPage(1);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    const fetchCustomers = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (debouncedQ) {
                    params.set('q', debouncedQ);
                }
                params.set('filter', filter);
                params.set('sort', sort);
                params.set('page', String(page));

                const res = await apiRequest<PaginatedResponse<Customer>>(`/api/admin/customers?${params.toString()}`, {
                    auth: true,
                    signal,
                });
                setResult(res);
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat daftar pelanggan.';
                setError(message);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [debouncedQ, filter, sort, page],
    );

    useEffect(() => {
        const controller = new AbortController();
        void fetchCustomers(controller.signal);
        return () => controller.abort();
    }, [fetchCustomers]);

    const customers = result?.data ?? [];
    const hasActiveFilters = Boolean(debouncedQ || filter !== 'all' || sort !== 'recent');

    function resetFilters() {
        setSearchInput('');
        setDebouncedQ('');
        setFilter('all');
        setSort('recent');
        setPage(1);
    }

    return (
        <AdminLayout
            title="Pelanggan"
            subtitle="Riwayat penyewa, pelanggan setia, dan pengelolaan daftar hitam"
            actions={
                <div className="flex w-full items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => void fetchCustomers()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                    {result && (
                        <span className="text-xs font-medium text-slate-500">{result.total} pelanggan ditemukan</span>
                    )}
                </div>
            }
        >
            <Head title={`Pelanggan | ${shopName}`} />

            <div
                className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1"
                role="tablist"
                aria-label="Filter kategori pelanggan"
            >
                {FILTER_CHIPS.map((chip) => {
                    const active = filter === chip.key;
                    return (
                        <button
                            key={chip.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                                setFilter(chip.key);
                                setPage(1);
                            }}
                            className={`inline-flex min-h-11 shrink-0 items-center rounded-xl border px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                active
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            {chip.label}
                        </button>
                    );
                })}
            </div>

            <div className="mb-4 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:grid-cols-12 sm:items-end">
                <div className="sm:col-span-7">
                    <label htmlFor="customers-search" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Cari Pelanggan
                    </label>
                    <div className="relative">
                        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                            id="customers-search"
                            type="search"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Nama atau nomor WhatsApp..."
                            className="min-h-11 w-full rounded-xl border border-slate-300 pr-3 pl-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                </div>
                <div className="sm:col-span-4">
                    <label htmlFor="customers-sort" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Urutkan Berdasarkan
                    </label>
                    <select
                        id="customers-sort"
                        value={sort}
                        onChange={(e) => {
                            setSort(e.target.value as CustomerSort);
                            setPage(1);
                        }}
                        className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    >
                        <option value="recent">Booking Terbaru</option>
                        <option value="spent">Total Belanja Tertinggi</option>
                        <option value="bookings">Jumlah Booking Terbanyak</option>
                    </select>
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
                <ErrorState message={error} onRetry={() => void fetchCustomers()} />
            ) : customers.length === 0 ? (
                <EmptyState
                    icon={<ContactIcon className="size-6" />}
                    title="Tidak ada pelanggan yang cocok"
                    description={
                        hasActiveFilters
                            ? 'Coba ubah filter atau kata kunci pencarian Anda.'
                            : 'Belum ada data pelanggan dari booking yang masuk.'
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
                                        <th className="px-4 py-3 font-semibold">Pelanggan</th>
                                        <th className="px-4 py-3 font-semibold">Status</th>
                                        <th className="px-4 py-3 text-right font-semibold">Booking</th>
                                        <th className="px-4 py-3 text-right font-semibold">Total Belanja</th>
                                        <th className="px-4 py-3 font-semibold">Terakhir Booking</th>
                                        <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {customers.map((c) => {
                                        const phoneParam = normalizePhoneID(c.phone) || c.phone;
                                        const detailHref = `/admin/customers/${encodeURIComponent(phoneParam)}`;
                                        const waHref = `https://wa.me/${toWhatsAppNumber(c.phone)}`;

                                        return (
                                            <tr key={c.phone} className="transition hover:bg-slate-50/80">
                                                <td className="px-4 py-3.5">
                                                    <Link
                                                        href={detailHref}
                                                        className="font-bold text-slate-900 hover:text-emerald-700"
                                                    >
                                                        {c.name}
                                                    </Link>
                                                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                                        {c.phone}
                                                        {c.email ? ` · ${c.email}` : ''}
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5">
                                                    {c.bookings >= 3 || c.blacklisted ? (
                                                        <div className="space-y-1">
                                                            <CustomerBadges customer={c} />
                                                            {c.blacklisted && c.blacklist_reason && (
                                                                <p className="max-w-xs truncate text-[11px] text-rose-700">
                                                                    {c.blacklist_reason}
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <span className="text-slate-400">—</span>
                                                    )}
                                                </td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <p className="font-bold text-slate-900">{c.bookings}x</p>
                                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                                        {c.completed} selesai · {c.cancelled} batal
                                                    </p>
                                                </td>
                                                <td className="px-4 py-3.5 text-right font-bold text-emerald-700">
                                                    {formatRupiah(c.total_spent)}
                                                </td>
                                                <td className="px-4 py-3.5 text-slate-600">
                                                    {formatDateTimeWIB(c.last_booking_at)}
                                                </td>
                                                <td className="px-4 py-3.5 text-right">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <a
                                                            href={waHref}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            aria-label={`Hubungi ${c.name} via WhatsApp`}
                                                            className="inline-flex size-9 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                                        >
                                                            <WhatsAppIcon className="size-4" />
                                                        </a>
                                                        <Link
                                                            href={detailHref}
                                                            className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-100"
                                                        >
                                                            Detail
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                        {customers.map((c) => {
                            const phoneParam = normalizePhoneID(c.phone) || c.phone;
                            const detailHref = `/admin/customers/${encodeURIComponent(phoneParam)}`;
                            const waHref = `https://wa.me/${toWhatsAppNumber(c.phone)}`;

                            return (
                                <div
                                    key={c.phone}
                                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-2">
                                            <Link href={detailHref} className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-bold text-slate-900">{c.name}</p>
                                                <p className="mt-0.5 font-mono text-xs text-slate-500">{c.phone}</p>
                                            </Link>
                                            <span className="shrink-0 text-sm font-extrabold text-emerald-700">
                                                {formatRupiah(c.total_spent)}
                                            </span>
                                        </div>

                                        {(c.bookings >= 3 || c.blacklisted) && (
                                            <div className="mt-2.5">
                                                <CustomerBadges customer={c} />
                                            </div>
                                        )}

                                        {c.blacklisted && c.blacklist_reason && (
                                            <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-800">
                                                {c.blacklist_reason}
                                            </p>
                                        )}

                                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                                            <span>
                                                <strong className="text-slate-900">{c.bookings}</strong> booking (
                                                {c.completed} selesai)
                                            </span>
                                            <span className="text-[11px] text-slate-500">
                                                {formatDateTimeWIB(c.last_booking_at)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="mt-3 flex items-center gap-2">
                                        <a
                                            href={waHref}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
                                        >
                                            <WhatsAppIcon className="size-4 text-emerald-600" />
                                            WhatsApp
                                        </a>
                                        <Link
                                            href={detailHref}
                                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                        >
                                            Detail
                                            <ChevronRightIcon className="size-4 text-slate-400" />
                                        </Link>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {result && result.last_page > 1 && (
                        <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row">
                            <p className="text-slate-500">
                                Menampilkan {result.from ?? 0}–{result.to ?? 0} dari {result.total} pelanggan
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
        </AdminLayout>
    );
}
