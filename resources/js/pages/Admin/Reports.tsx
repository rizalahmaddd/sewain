import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertCircleIcon,
    BarChartIcon,
    CalendarIcon,
    CarIcon,
    ChevronRightIcon,
    DownloadIcon,
    PrinterIcon,
    RefreshIcon,
    TrendingDownIcon,
    TrendingUpIcon,
    UsersIcon,
} from '@/components/Icons';
import { toast } from '@/components/Toast';
import { EmptyState, ErrorState, SkeletonBlock, StatusBadge, categoryLabel } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest, clearAdminToken, getAdminToken } from '@/lib/api';
import {
    addDaysISO,
    diffDaysInclusive,
    formatDateID,
    formatDateShortID,
    formatMonthShortID,
    formatRupiah,
    formatRupiahCompact,
    normalizePhoneID,
    shiftMonthISO,
    todayWIB,
} from '@/lib/format';
import type { ReportPaymentMethod, ReportResponse, ReportRevenueSeriesPoint, SharedPageProps } from '@/types';

interface PeriodPreset {
    id: string;
    label: string;
    getRange: (today: string) => { from: string; to: string };
}

function getLastDayOfMonthISO(monthStr: string): string {
    const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
    if (!match) {
        return todayWIB();
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

const PERIOD_PRESETS: PeriodPreset[] = [
    {
        id: 'today',
        label: 'Hari ini',
        getRange: (today) => ({ from: today, to: today }),
    },
    {
        id: '7d',
        label: '7 hari',
        getRange: (today) => ({ from: addDaysISO(today, -6), to: today }),
    },
    {
        id: 'this_month',
        label: 'Bulan ini',
        getRange: (today) => ({ from: `${today.slice(0, 7)}-01`, to: today }),
    },
    {
        id: 'last_month',
        label: 'Bulan lalu',
        getRange: (today) => {
            const prevMonth = shiftMonthISO(today.slice(0, 7), -1);
            return { from: `${prevMonth}-01`, to: getLastDayOfMonthISO(prevMonth) };
        },
    },
    {
        id: '3m',
        label: '3 bulan',
        getRange: (today) => {
            const startMonth = shiftMonthISO(today.slice(0, 7), -2);
            return { from: `${startMonth}-01`, to: today };
        },
    },
    {
        id: 'this_year',
        label: 'Tahun ini',
        getRange: (today) => ({ from: `${today.slice(0, 4)}-01-01`, to: today }),
    },
];

function paymentMethodLabel(method: ReportPaymentMethod): string {
    if (method === 'transfer') {
        return 'Transfer Bank';
    }
    if (method === 'cash') {
        return 'Tunai (Cash)';
    }
    return 'Lainnya';
}

function formatSeriesPeriod(period: string, group: 'day' | 'month', compact = false): string {
    if (group === 'month') {
        return formatMonthShortID(period);
    }
    return compact ? formatDateShortID(period) : formatDateID(period);
}

function parseFilenameFromHeader(header: string | null, fallback: string): string {
    if (!header) {
        return fallback;
    }
    const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(header);
    if (utf8Match?.[1]) {
        try {
            return decodeURIComponent(utf8Match[1].trim());
        } catch {
            // Fall back to standard filename pattern if percent-decoding fails.
        }
    }
    const simpleMatch = /filename="?([^";\n]+)"?/i.exec(header);
    return simpleMatch?.[1]?.trim() || fallback;
}

function ReportRevenueChart({ series, group }: { series: ReportRevenueSeriesPoint[]; group: 'day' | 'month' }) {
    const [activeIndex, setActiveIndex] = useState<number | null>(null);

    useEffect(() => {
        setActiveIndex(null);
    }, [series]);

    const maxRevenue = useMemo(() => {
        let max = 0;
        for (const item of series) {
            const val = Number(item.revenue);
            if (Number.isFinite(val) && val > max) {
                max = val;
            }
        }
        return max;
    }, [series]);

    const totals = useMemo(() => {
        let revenue = 0;
        let bookings = 0;
        for (const item of series) {
            const val = Number(item.revenue);
            if (Number.isFinite(val)) {
                revenue += val;
            }
            bookings += item.bookings;
        }
        return { revenue, bookings };
    }, [series]);

    const activeItem = activeIndex !== null ? (series[activeIndex] ?? null) : null;
    const isDense = series.length > 35;

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div>
                    <h2 className="text-sm font-bold text-slate-900">
                        Grafik Pendapatan {group === 'month' ? 'Bulanan' : 'Harian'}
                    </h2>
                    <p className="text-xs text-slate-500">
                        Ketuk atau arahkan kursor ke batang untuk melihat rincian periode
                    </p>
                </div>
                <div className="rounded-xl bg-slate-50 px-3.5 py-2 text-left sm:text-right">
                    {activeItem ? (
                        <>
                            <p className="text-[11px] font-medium text-slate-500">
                                {formatSeriesPeriod(activeItem.period, group)} · {activeItem.bookings} booking
                            </p>
                            <p className="text-sm font-extrabold text-emerald-700">
                                {formatRupiah(activeItem.revenue)}
                            </p>
                        </>
                    ) : (
                        <>
                            <p className="text-[11px] font-medium text-slate-500">
                                Total ({totals.bookings} booking lunas)
                            </p>
                            <p className="text-sm font-extrabold text-slate-900">{formatRupiah(totals.revenue)}</p>
                        </>
                    )}
                </div>
            </div>

            {series.length === 0 ? (
                <div className="mt-6 rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-500">
                    Belum ada data pendapatan pada rentang tanggal ini.
                </div>
            ) : (
                <div className="mt-5">
                    <div className="flex items-end gap-1 sm:gap-1.5" style={{ height: 176 }}>
                        <div className="hidden h-full flex-col justify-between pr-2 text-[10px] font-medium text-slate-500 sm:flex">
                            <span>{maxRevenue > 0 ? formatRupiahCompact(maxRevenue) : 'Rp 0'}</span>
                            <span>{maxRevenue > 0 ? formatRupiahCompact(maxRevenue / 2) : ''}</span>
                            <span>Rp 0</span>
                        </div>

                        <div className={`flex h-full flex-1 items-end ${isDense ? 'gap-0.5' : 'gap-1'}`}>
                            {series.map((point, idx) => {
                                const val = Number(point.revenue);
                                const pct =
                                    maxRevenue > 0 && Number.isFinite(val) ? Math.max(4, (val / maxRevenue) * 100) : 4;
                                const isZero = !Number.isFinite(val) || val <= 0;
                                const isActive = activeIndex === idx;
                                const periodLabel = formatSeriesPeriod(point.period, group);

                                return (
                                    <button
                                        key={point.period}
                                        type="button"
                                        onClick={() => setActiveIndex((prev) => (prev === idx ? null : idx))}
                                        onMouseEnter={() => setActiveIndex(idx)}
                                        onMouseLeave={() => setActiveIndex(null)}
                                        onFocus={() => setActiveIndex(idx)}
                                        onBlur={() => setActiveIndex(null)}
                                        aria-label={`${periodLabel}: ${formatRupiah(point.revenue)} (${point.bookings} booking)`}
                                        className="group flex h-full min-w-0 flex-1 flex-col justify-end rounded-t-sm focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1 focus-visible:outline-none"
                                    >
                                        <div
                                            style={{ height: `${isZero ? 3 : pct}%` }}
                                            className={`w-full rounded-t-sm transition-all ${
                                                isZero
                                                    ? isActive
                                                        ? 'bg-slate-400'
                                                        : 'bg-slate-200 group-hover:bg-slate-300'
                                                    : isActive
                                                      ? 'bg-emerald-500 ring-2 ring-emerald-200'
                                                      : 'bg-emerald-600/85 group-hover:bg-emerald-500'
                                            }`}
                                        />
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="mt-2 flex justify-between text-[10px] font-medium text-slate-500 sm:pl-14">
                        <span>{formatSeriesPeriod(series[0].period, group, true)}</span>
                        {series.length > 2 && (
                            <span>{formatSeriesPeriod(series[Math.floor(series.length / 2)].period, group, true)}</span>
                        )}
                        <span>{formatSeriesPeriod(series[series.length - 1].period, group, true)}</span>
                    </div>
                </div>
            )}
        </section>
    );
}

function BreakdownCard({
    title,
    emptyText,
    items,
}: {
    title: string;
    emptyText: string;
    items: Array<{ key: string; label: string; bookings: number; revenue: string }>;
}) {
    const totalRevenue = useMemo(
        () => items.reduce((sum, item) => sum + (Number.isFinite(Number(item.revenue)) ? Number(item.revenue) : 0), 0),
        [items],
    );

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
            <h2 className="text-sm font-bold text-slate-900">{title}</h2>
            {items.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">{emptyText}</p>
            ) : (
                <div className="mt-4 space-y-3.5">
                    {items.map((item) => {
                        const val = Number(item.revenue);
                        const share =
                            totalRevenue > 0 && Number.isFinite(val) ? Math.round((val / totalRevenue) * 100) : 0;
                        return (
                            <div key={item.key}>
                                <div className="flex items-baseline justify-between gap-2 text-xs">
                                    <span className="font-semibold text-slate-800">{item.label}</span>
                                    <div className="text-right">
                                        <span className="font-bold text-slate-900">{formatRupiah(item.revenue)}</span>
                                        <span className="ml-1.5 text-[11px] text-slate-500">
                                            ({item.bookings} · {share}%)
                                        </span>
                                    </div>
                                </div>
                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                    <div
                                        style={{ width: `${Math.min(100, Math.max(share > 0 ? 4 : 0, share))}%` }}
                                        className="h-full rounded-full bg-emerald-600 transition-all"
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}

export default function AdminReports() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user, loadingUser } = useAdmin();
    const isOwner = user?.role === 'owner';

    const today = useMemo(() => todayWIB(), []);
    const [fromDate, setFromDate] = useState<string>(() => `${today.slice(0, 7)}-01`);
    const [toDate, setToDate] = useState<string>(() => today);

    const [report, setReport] = useState<ReportResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [exporting, setExporting] = useState(false);

    const rangeValidationError = useMemo(() => {
        if (!fromDate || !toDate) {
            return 'Silakan pilih tanggal mulai dan tanggal akhir.';
        }
        if (fromDate > toDate) {
            return 'Tanggal mulai tidak boleh melebihi tanggal akhir.';
        }
        if (diffDaysInclusive(fromDate, toDate) > 366) {
            return 'Rentang laporan maksimal 366 hari.';
        }
        return null;
    }, [fromDate, toDate]);

    const fetchReport = useCallback(
        async (signal?: AbortSignal) => {
            if (rangeValidationError) {
                setLoading(false);
                return;
            }
            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (fromDate) {
                    params.set('from', fromDate);
                }
                if (toDate) {
                    params.set('to', toDate);
                }
                const res = await apiRequest<ReportResponse>(`/api/admin/reports?${params.toString()}`, {
                    auth: true,
                    signal,
                });
                setReport(res);
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const msg = err instanceof ApiRequestError ? err.message : 'Gagal memuat laporan.';
                setError(msg);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [fromDate, toDate, rangeValidationError],
    );

    useEffect(() => {
        if (loadingUser || !isOwner) {
            return;
        }
        const controller = new AbortController();
        void fetchReport(controller.signal);
        return () => controller.abort();
    }, [loadingUser, isOwner, fetchReport]);

    async function handleExportCsv() {
        if (exporting || rangeValidationError) {
            if (rangeValidationError) {
                toast.error(rangeValidationError);
            }
            return;
        }
        const token = getAdminToken();
        if (!token) {
            router.visit('/admin/login');
            return;
        }

        setExporting(true);
        try {
            const params = new URLSearchParams({ from: fromDate, to: toDate });
            const response = await fetch(`/api/admin/reports/export?${params.toString()}`, {
                method: 'GET',
                headers: {
                    Authorization: `Bearer ${token}`,
                    Accept: 'text/csv, application/json',
                },
            });

            if (response.status === 401) {
                clearAdminToken();
                router.visit('/admin/login');
                return;
            }

            if (!response.ok) {
                let message = 'Gagal mengunduh laporan CSV.';
                try {
                    const errJson = (await response.json()) as { message?: unknown };
                    if (typeof errJson.message === 'string' && errJson.message.trim() !== '') {
                        message = errJson.message;
                    }
                } catch {
                    // Ignore non-JSON error bodies and keep generic message.
                }
                toast.error(message);
                return;
            }

            const blob = await response.blob();
            const fallbackName = `laporan-${fromDate}-sd-${toDate}.csv`;
            const filename = parseFilenameFromHeader(response.headers.get('Content-Disposition'), fallbackName);

            const objectUrl = window.URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = objectUrl;
            anchor.download = filename;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.URL.revokeObjectURL(objectUrl);
            toast.success('Laporan CSV berhasil diunduh.');
        } catch {
            toast.error('Gagal terhubung ke server saat mengunduh CSV.');
        } finally {
            setExporting(false);
        }
    }

    const activePresetId = useMemo(() => {
        for (const preset of PERIOD_PRESETS) {
            const range = preset.getRange(today);
            if (range.from === fromDate && range.to === toDate) {
                return preset.id;
            }
        }
        return null;
    }, [fromDate, toDate, today]);

    const revenueTrend = useMemo(() => {
        if (!report) {
            return null;
        }
        const current = Number(report.summary.revenue);
        const previous = Number(report.summary.previous_revenue);
        if (!Number.isFinite(current) || !Number.isFinite(previous)) {
            return null;
        }
        if (previous === 0) {
            if (current === 0) {
                return { pct: 0, label: '0% vs periode lalu', direction: 'flat' as const };
            }
            return { pct: 100, label: 'Naik vs Rp 0 periode lalu', direction: 'up' as const };
        }
        const pct = ((current - previous) / previous) * 100;
        const absFormatted = Math.abs(pct).toFixed(1).replace('.', ',');
        if (pct > 0.05) {
            return { pct, label: `+${absFormatted}% vs periode lalu`, direction: 'up' as const };
        }
        if (pct < -0.05) {
            return { pct, label: `-${absFormatted}% vs periode lalu`, direction: 'down' as const };
        }
        return { pct: 0, label: '0% vs periode lalu', direction: 'flat' as const };
    }, [report]);

    const totalCreatedStatusCount = useMemo(
        () => (report?.status_breakdown ?? []).reduce((sum, item) => sum + item.count, 0),
        [report],
    );

    return (
        <AdminLayout
            title="Laporan"
            subtitle="Analisis pendapatan, okupansi unit, dan performa pelanggan"
            ownerOnly
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => void fetchReport()}
                        disabled={Boolean(rangeValidationError) || loading}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            disabled={loading || !report}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50"
                        >
                            <PrinterIcon className="size-4 text-slate-500" />
                            Cetak
                        </button>
                        <button
                            type="button"
                            onClick={() => void handleExportCsv()}
                            disabled={exporting || Boolean(rangeValidationError)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60"
                        >
                            <DownloadIcon className="size-4" />
                            {exporting ? 'Mengunduh...' : 'Unduh CSV'}
                        </button>
                    </div>
                </div>
            }
        >
            <Head title={`Laporan | ${shopName}`} />

            <div className="mb-4 hidden border-b border-slate-300 pb-3 print:block">
                <p className="text-base font-bold text-slate-900">Laporan Rental — {shopName}</p>
                <p className="text-xs text-slate-600">
                    Periode: {formatDateID(fromDate)} – {formatDateID(toDate)}
                </p>
            </div>

            <section className="no-print mb-5 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2" role="group" aria-label="Preset periode">
                    {PERIOD_PRESETS.map((preset) => {
                        const active = activePresetId === preset.id;
                        return (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                    const next = preset.getRange(today);
                                    setFromDate(next.from);
                                    setToDate(next.to);
                                }}
                                className={`inline-flex min-h-11 shrink-0 items-center rounded-xl border px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                    active
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                }`}
                            >
                                {preset.label}
                            </button>
                        );
                    })}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
                    <div>
                        <label htmlFor="report-from" className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Dari Tanggal
                        </label>
                        <input
                            id="report-from"
                            type="date"
                            value={fromDate}
                            onChange={(e) => setFromDate(e.target.value)}
                            className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="report-to" className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Sampai Tanggal
                        </label>
                        <input
                            id="report-to"
                            type="date"
                            value={toDate}
                            onChange={(e) => setToDate(e.target.value)}
                            className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <div className="flex min-h-11 items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-2 text-xs text-slate-600">
                            <CalendarIcon className="size-4 shrink-0 text-slate-400" />
                            <span>
                                {rangeValidationError ? (
                                    <span className="font-semibold text-rose-600">{rangeValidationError}</span>
                                ) : (
                                    <>
                                        Periode aktif:{' '}
                                        <strong className="text-slate-900">
                                            {formatDateID(fromDate)} – {formatDateID(toDate)}
                                        </strong>{' '}
                                        ({diffDaysInclusive(fromDate, toDate)} hari)
                                    </>
                                )}
                            </span>
                        </div>
                    </div>
                </div>
            </section>

            {rangeValidationError ? (
                <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs font-medium text-rose-800"
                >
                    <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                    <span>{rangeValidationError}</span>
                </div>
            ) : loading || loadingUser ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        {Array.from({ length: 4 }).map((_, i) => (
                            <SkeletonBlock key={i} className="h-32 rounded-2xl" />
                        ))}
                    </div>
                    <SkeletonBlock className="h-64 rounded-2xl" />
                    <SkeletonBlock className="h-56 rounded-2xl" />
                </div>
            ) : error || !report ? (
                <ErrorState message={error || 'Gagal memuat laporan.'} onRetry={() => void fetchReport()} />
            ) : (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Total Pendapatan Lunas</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                                {formatRupiah(report.summary.revenue)}
                            </p>
                            {revenueTrend && (
                                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                                            revenueTrend.direction === 'up'
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : revenueTrend.direction === 'down'
                                                  ? 'bg-rose-50 text-rose-700'
                                                  : 'bg-slate-100 text-slate-600'
                                        }`}
                                    >
                                        {revenueTrend.direction === 'up' && <TrendingUpIcon className="size-3" />}
                                        {revenueTrend.direction === 'down' && <TrendingDownIcon className="size-3" />}
                                        {revenueTrend.label}
                                    </span>
                                </div>
                            )}
                            <p className="mt-1 text-[11px] text-slate-500">
                                Periode sebelumnya: {formatRupiah(report.summary.previous_revenue)}
                            </p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Booking Lunas & Rata-rata Order</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                                {report.summary.paid_bookings}{' '}
                                <span className="text-sm font-medium text-slate-500">transaksi</span>
                            </p>
                            <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                                Rata-rata {formatRupiah(report.summary.average_order_value)} / order
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">
                                {report.summary.new_customers} pelanggan baru · {report.summary.repeat_customers}{' '}
                                pelanggan repeat
                            </p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Konversi Booking</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                                {report.summary.conversion_rate.toFixed(1).replace('.', ',')}%
                            </p>
                            <p className="mt-1.5 text-xs text-slate-600">
                                Dari <strong className="text-slate-900">{report.summary.bookings_created}</strong>{' '}
                                booking dibuat
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">
                                {report.summary.cancelled} dibatalkan · {report.summary.expired} kedaluwarsa
                            </p>
                        </div>

                        <div className="rounded-2xl border border-slate-200 bg-white p-4">
                            <p className="text-xs font-medium text-slate-500">Utilisasi Armada</p>
                            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                                {report.summary.utilization_rate.toFixed(1).replace('.', ',')}%
                            </p>
                            <p className="mt-1.5 text-xs text-slate-600">
                                <strong className="text-slate-900">{report.summary.rental_days}</strong> hari sewa di{' '}
                                <strong className="text-slate-900">{report.summary.active_units}</strong> unit aktif
                            </p>
                            <p className="mt-1 text-[11px] text-slate-500">
                                Rata-rata durasi {report.summary.average_days.toFixed(1).replace('.', ',')} hari
                            </p>
                        </div>
                    </div>

                    <ReportRevenueChart series={report.revenue_series ?? []} group={report.group} />

                    <section className="space-y-3 print:break-inside-avoid">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <BarChartIcon className="size-4 text-emerald-600" />
                                <h2 className="text-sm font-bold text-slate-900">Performa per Unit</h2>
                            </div>
                            <span className="text-xs text-slate-500">{report.by_unit.length} unit</span>
                        </div>

                        {report.by_unit.length === 0 ? (
                            <EmptyState
                                icon={<CarIcon className="size-6" />}
                                title="Belum ada data unit"
                                description="Belum ada unit atau transaksi pada periode yang dipilih."
                            />
                        ) : (
                            <>
                                <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:block">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                                <tr>
                                                    <th className="px-4 py-3 font-semibold">Unit</th>
                                                    <th className="px-4 py-3 font-semibold">Kategori</th>
                                                    <th className="px-4 py-3 text-right font-semibold">Booking</th>
                                                    <th className="px-4 py-3 text-right font-semibold">Hari Sewa</th>
                                                    <th className="px-4 py-3 font-semibold">Utilisasi</th>
                                                    <th className="px-4 py-3 text-right font-semibold">Pendapatan</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {report.by_unit.map((u) => {
                                                    const utilClamped = Math.min(100, Math.max(0, u.utilization_rate));
                                                    return (
                                                        <tr key={u.unit_id} className="hover:bg-slate-50/70">
                                                            <td className="px-4 py-3.5">
                                                                <p className="font-semibold text-slate-900">{u.name}</p>
                                                                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                                                    {u.plate_number}
                                                                </p>
                                                            </td>
                                                            <td className="px-4 py-3.5">
                                                                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                                                                    {categoryLabel(u.category)}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                                                                {u.bookings}
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right text-slate-700">
                                                                {u.rental_days} hari
                                                            </td>
                                                            <td className="px-4 py-3.5">
                                                                <div className="flex items-center gap-2.5">
                                                                    <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-100">
                                                                        <div
                                                                            style={{ width: `${utilClamped}%` }}
                                                                            className="h-full rounded-full bg-emerald-600"
                                                                        />
                                                                    </div>
                                                                    <span className="w-11 text-right font-semibold text-slate-700">
                                                                        {u.utilization_rate
                                                                            .toFixed(1)
                                                                            .replace('.', ',')}
                                                                        %
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right font-bold text-slate-900">
                                                                {formatRupiah(u.revenue)}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                                    {report.by_unit.map((u) => {
                                        const utilClamped = Math.min(100, Math.max(0, u.utilization_rate));
                                        return (
                                            <div
                                                key={u.unit_id}
                                                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <p className="truncate text-sm font-bold text-slate-900">
                                                            {u.name}
                                                        </p>
                                                        <p className="mt-0.5 text-xs text-slate-500">
                                                            {categoryLabel(u.category)} ·{' '}
                                                            <span className="font-mono">{u.plate_number}</span>
                                                        </p>
                                                    </div>
                                                    <span className="shrink-0 text-sm font-extrabold text-emerald-700">
                                                        {formatRupiah(u.revenue)}
                                                    </span>
                                                </div>

                                                <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-2.5">
                                                    <div className="flex items-center justify-between text-xs text-slate-600">
                                                        <span>
                                                            {u.bookings} booking · {u.rental_days} hari sewa
                                                        </span>
                                                        <span className="font-semibold text-slate-800">
                                                            Utilisasi {u.utilization_rate.toFixed(1).replace('.', ',')}%
                                                        </span>
                                                    </div>
                                                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                                        <div
                                                            style={{ width: `${utilClamped}%` }}
                                                            className="h-full rounded-full bg-emerald-600"
                                                        />
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </>
                        )}
                    </section>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <BreakdownCard
                            title="Pendapatan per Kategori"
                            emptyText="Belum ada data kategori pada periode ini."
                            items={(report.by_category ?? []).map((item) => ({
                                key: item.category,
                                label: categoryLabel(item.category),
                                bookings: item.bookings,
                                revenue: item.revenue,
                            }))}
                        />

                        <BreakdownCard
                            title="Sumber Booking"
                            emptyText="Belum ada data sumber booking pada periode ini."
                            items={(report.by_source ?? []).map((item) => ({
                                key: item.source,
                                label: item.source === 'manual' ? 'Booking Manual (Admin)' : 'Booking Online',
                                bookings: item.bookings,
                                revenue: item.revenue,
                            }))}
                        />

                        <BreakdownCard
                            title="Metode Pembayaran"
                            emptyText="Belum ada data pembayaran pada periode ini."
                            items={(report.by_payment_method ?? []).map((item) => ({
                                key: item.method,
                                label: paymentMethodLabel(item.method),
                                bookings: item.bookings,
                                revenue: item.revenue,
                            }))}
                        />

                        <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-bold text-slate-900">Distribusi Status Booking</h2>
                                <span className="text-xs text-slate-500">{totalCreatedStatusCount} dibuat</span>
                            </div>
                            {report.status_breakdown.length === 0 ? (
                                <p className="mt-4 text-xs text-slate-500">
                                    Belum ada booking yang dibuat pada periode ini.
                                </p>
                            ) : (
                                <div className="mt-4 space-y-2.5">
                                    {report.status_breakdown.map((row) => (
                                        <div
                                            key={row.status}
                                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                                        >
                                            <StatusBadge status={row.status} />
                                            <span className="text-sm font-bold text-slate-900">{row.count}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    </div>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <UsersIcon className="size-4 text-emerald-600" />
                                <h2 className="text-sm font-bold text-slate-900">Pelanggan Teratas</h2>
                            </div>
                            <Link
                                href="/admin/customers"
                                className="no-print text-xs font-semibold text-emerald-700 hover:underline"
                            >
                                Lihat Semua Pelanggan
                            </Link>
                        </div>

                        {report.top_customers.length === 0 ? (
                            <p className="mt-4 text-xs text-slate-500">
                                Belum ada transaksi pelanggan lunas pada periode ini.
                            </p>
                        ) : (
                            <div className="mt-4 divide-y divide-slate-100">
                                {report.top_customers.map((cust, index) => {
                                    const phoneParam = normalizePhoneID(cust.phone) || cust.phone;
                                    return (
                                        <Link
                                            key={cust.phone}
                                            href={`/admin/customers/${encodeURIComponent(phoneParam)}`}
                                            className="flex min-h-11 items-center justify-between gap-3 py-3 transition hover:bg-slate-50 sm:px-2"
                                        >
                                            <div className="flex min-w-0 items-center gap-3">
                                                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                                                    {index + 1}
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="truncate text-xs font-bold text-slate-900 sm:text-sm">
                                                        {cust.name}
                                                    </p>
                                                    <p className="truncate font-mono text-[11px] text-slate-500">
                                                        {cust.phone} · {cust.bookings} booking
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2">
                                                <span className="text-xs font-extrabold text-emerald-700 sm:text-sm">
                                                    {formatRupiah(cust.revenue)}
                                                </span>
                                                <ChevronRightIcon className="no-print size-4 text-slate-400" />
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </div>
            )}
        </AdminLayout>
    );
}
