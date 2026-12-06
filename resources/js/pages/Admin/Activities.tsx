import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIcon,
    AlertCircleIcon,
    BanIcon,
    CarIcon,
    CheckCircleIcon,
    CheckIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    ClockIcon,
    FileTextIcon,
    ReceiptIcon,
    RefreshIcon,
    SearchIcon,
    UploadIcon,
} from '@/components/Icons';
import { EmptyState, ErrorState, SkeletonBlock, StatusBadge } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import { addDaysISO, formatDateWithDayID, formatTimeWIB, toWIBDateISO, todayWIB } from '@/lib/format';
import type { ActivityItem, AdminUser, BookingEventType, PaginatedResponse, SharedPageProps } from '@/types';

const ACTIVITY_TYPE_OPTIONS: Array<{ value: '' | BookingEventType; label: string }> = [
    { value: '', label: 'Semua Aktivitas' },
    { value: 'created', label: 'Booking dibuat' },
    { value: 'proof_uploaded', label: 'Bukti bayar diunggah' },
    { value: 'proof_rejected', label: 'Bukti bayar ditolak' },
    { value: 'confirmed', label: 'Pembayaran dikonfirmasi' },
    { value: 'picked_up', label: 'Unit diambil' },
    { value: 'returned', label: 'Unit dikembalikan' },
    { value: 'cancelled', label: 'Booking dibatalkan' },
    { value: 'expired', label: 'Booking kedaluwarsa' },
    { value: 'note', label: 'Catatan admin' },
];

function ActivityTypeIcon({ type }: { type: BookingEventType }) {
    switch (type) {
        case 'created':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <ReceiptIcon className="size-4" />
                </span>
            );
        case 'proof_uploaded':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
                    <UploadIcon className="size-4" />
                </span>
            );
        case 'proof_rejected':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                    <AlertCircleIcon className="size-4" />
                </span>
            );
        case 'confirmed':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                    <CheckCircleIcon className="size-4" />
                </span>
            );
        case 'picked_up':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
                    <CarIcon className="size-4" />
                </span>
            );
        case 'returned':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                    <CheckIcon className="size-4" />
                </span>
            );
        case 'cancelled':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                    <BanIcon className="size-4" />
                </span>
            );
        case 'expired':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-stone-100 text-stone-600">
                    <ClockIcon className="size-4" />
                </span>
            );
        case 'note':
            return (
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                    <FileTextIcon className="size-4" />
                </span>
            );
    }
}

export default function AdminActivities() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user, loadingUser } = useAdmin();
    const isOwner = user?.role === 'owner';

    const [typeFilter, setTypeFilter] = useState<'' | BookingEventType>('');
    const [userIdFilter, setUserIdFilter] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedQ, setDebouncedQ] = useState('');
    const [page, setPage] = useState(1);

    const [users, setUsers] = useState<AdminUser[]>([]);
    const [result, setResult] = useState<PaginatedResponse<ActivityItem> | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQ(searchInput.trim());
            setPage(1);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        if (loadingUser || !isOwner) {
            return;
        }
        const controller = new AbortController();
        apiRequest<{ users: AdminUser[] }>('/api/admin/users', { auth: true, signal: controller.signal })
            .then((res) => setUsers(res.users ?? []))
            .catch(() => {
                // Keep staff filter optional if users list fails to load.
            });
        return () => controller.abort();
    }, [loadingUser, isOwner]);

    const fetchActivities = useCallback(
        async (signal?: AbortSignal) => {
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (typeFilter) {
                    params.set('type', typeFilter);
                }
                if (userIdFilter) {
                    params.set('user_id', userIdFilter);
                }
                if (fromDate) {
                    params.set('from', fromDate);
                }
                if (toDate) {
                    params.set('to', toDate);
                }
                if (debouncedQ) {
                    params.set('q', debouncedQ);
                }
                params.set('page', String(page));

                const res = await apiRequest<PaginatedResponse<ActivityItem>>(
                    `/api/admin/activities?${params.toString()}`,
                    { auth: true, signal },
                );
                setResult(res);
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat log aktivitas.';
                setError(message);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [typeFilter, userIdFilter, fromDate, toDate, debouncedQ, page],
    );

    useEffect(() => {
        if (loadingUser || !isOwner) {
            return;
        }
        const controller = new AbortController();
        void fetchActivities(controller.signal);
        return () => controller.abort();
    }, [loadingUser, isOwner, fetchActivities]);

    const items = result?.data ?? [];
    const hasActiveFilters = Boolean(typeFilter || userIdFilter || fromDate || toDate || debouncedQ);

    const today = useMemo(() => todayWIB(), []);
    const yesterday = useMemo(() => addDaysISO(today, -1), [today]);

    const groupedDays = useMemo(() => {
        const groups: Array<{ date: string; label: string; items: ActivityItem[] }> = [];
        const byDate = new Map<string, ActivityItem[]>();

        for (const item of items) {
            const dayIso = toWIBDateISO(item.created_at);
            const list = byDate.get(dayIso);
            if (list) {
                list.push(item);
            } else {
                const fresh = [item];
                byDate.set(dayIso, fresh);
                let dayLabel = formatDateWithDayID(dayIso);
                if (dayIso === today) {
                    dayLabel = `Hari Ini · ${dayLabel}`;
                } else if (dayIso === yesterday) {
                    dayLabel = `Kemarin · ${dayLabel}`;
                }
                groups.push({ date: dayIso, label: dayLabel, items: fresh });
            }
        }
        return groups;
    }, [items, today, yesterday]);

    function resetFilters() {
        setTypeFilter('');
        setUserIdFilter('');
        setFromDate('');
        setToDate('');
        setSearchInput('');
        setDebouncedQ('');
        setPage(1);
    }

    return (
        <AdminLayout
            title="Log Aktivitas"
            subtitle="Rekam jejak aksi admin, pelanggan, dan sistem pada setiap booking"
            ownerOnly
            actions={
                <div className="flex w-full items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => void fetchActivities()}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                    {result && (
                        <span className="text-xs font-medium text-slate-500">{result.total} aktivitas tercatat</span>
                    )}
                </div>
            }
        >
            <Head title={`Log Aktivitas | ${shopName}`} />

            <section className="mb-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
                <div className="sm:col-span-2 lg:col-span-3">
                    <label htmlFor="activity-search" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Cari Booking / Penyewa
                    </label>
                    <div className="relative">
                        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
                        <input
                            id="activity-search"
                            type="search"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            placeholder="Kode booking atau nama..."
                            className="min-h-11 w-full rounded-xl border border-slate-300 pr-3 pl-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                </div>

                <div className="lg:col-span-2">
                    <label htmlFor="activity-type" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Jenis Aktivitas
                    </label>
                    <select
                        id="activity-type"
                        value={typeFilter}
                        onChange={(e) => {
                            setTypeFilter(e.target.value as '' | BookingEventType);
                            setPage(1);
                        }}
                        className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    >
                        {ACTIVITY_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value || 'all'} value={opt.value}>
                                {opt.label}
                            </option>
                        ))}
                    </select>
                </div>

                <div className="lg:col-span-2">
                    <label htmlFor="activity-user" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Admin / Staff
                    </label>
                    <select
                        id="activity-user"
                        value={userIdFilter}
                        onChange={(e) => {
                            setUserIdFilter(e.target.value);
                            setPage(1);
                        }}
                        className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    >
                        <option value="">Semua Admin</option>
                        {users.map((u) => (
                            <option key={u.id} value={String(u.id)}>
                                {u.name} ({u.role === 'owner' ? 'Owner' : 'Staff'})
                            </option>
                        ))}
                    </select>
                </div>

                <div className="lg:col-span-2">
                    <label htmlFor="activity-from" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Dari Tanggal
                    </label>
                    <input
                        id="activity-from"
                        type="date"
                        value={fromDate}
                        onChange={(e) => {
                            setFromDate(e.target.value);
                            setPage(1);
                        }}
                        className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    />
                </div>

                <div className="lg:col-span-2">
                    <label htmlFor="activity-to" className="mb-1 block text-[11px] font-semibold text-slate-600">
                        Sampai Tanggal
                    </label>
                    <input
                        id="activity-to"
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

                <div className="sm:col-span-2 lg:col-span-1">
                    <button
                        type="button"
                        onClick={resetFilters}
                        disabled={!hasActiveFilters}
                        className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-40"
                    >
                        Reset
                    </button>
                </div>
            </section>

            {loading || loadingUser ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <SkeletonBlock key={i} className="h-16 w-full" />
                    ))}
                </div>
            ) : error ? (
                <ErrorState message={error} onRetry={() => void fetchActivities()} />
            ) : groupedDays.length === 0 ? (
                <EmptyState
                    icon={<ActivityIcon className="size-6" />}
                    title="Belum ada aktivitas yang cocok"
                    description={
                        hasActiveFilters
                            ? 'Coba ubah jenis aktivitas, admin, kata kunci, atau rentang tanggal.'
                            : 'Belum ada riwayat aktivitas yang tercatat.'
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
                    <div className="space-y-5">
                        {groupedDays.map((group) => (
                            <section
                                key={group.date}
                                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                            >
                                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
                                    <h2 className="text-xs font-bold text-slate-800">{group.label}</h2>
                                    <span className="text-[11px] font-medium text-slate-500">
                                        {group.items.length} aktivitas
                                    </span>
                                </div>

                                <div className="divide-y divide-slate-100">
                                    {group.items.map((item) => (
                                        <Link
                                            key={item.id}
                                            href={`/admin/bookings/${encodeURIComponent(item.booking.code)}`}
                                            className="flex items-start justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-50 sm:px-5"
                                        >
                                            <div className="flex min-w-0 flex-1 items-start gap-3">
                                                <ActivityTypeIcon type={item.type} />
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                                        <span className="text-xs font-bold text-slate-900 sm:text-sm">
                                                            {item.label}
                                                        </span>
                                                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                                            {item.user ? item.user.name : 'Pelanggan / Sistem'}
                                                        </span>
                                                    </div>

                                                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                                        <span className="font-mono font-bold text-emerald-700">
                                                            {item.booking.code}
                                                        </span>
                                                        <span>· {item.booking.customer_name}</span>
                                                        <span className="text-slate-400">·</span>
                                                        <span className="font-medium text-slate-700">
                                                            {item.unit.name}
                                                        </span>
                                                        <StatusBadge status={item.booking.status} compact />
                                                    </div>

                                                    {item.note && (
                                                        <p className="mt-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                                                            {item.note}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                                                <span className="text-[11px] font-semibold text-slate-500">
                                                    {formatTimeWIB(item.created_at, false)}
                                                </span>
                                                <ChevronRightIcon className="size-4 text-slate-400" />
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        ))}
                    </div>

                    {result && result.last_page > 1 && (
                        <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row">
                            <p className="text-slate-500">
                                Menampilkan {result.from ?? 0}–{result.to ?? 0} dari {result.total} aktivitas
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
