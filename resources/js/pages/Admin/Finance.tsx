import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getExpenseCategoryMeta } from '@/components/ExpenseCategory';
import {
    AlertCircleIcon,
    BanknoteIcon,
    CalendarIcon,
    CarIcon,
    DownloadIcon,
    PlusIcon,
    PrinterIcon,
    RefreshIcon,
    TrendingDownIcon,
    TrendingUpIcon,
    WalletIcon,
} from '@/components/Icons';
import { toast } from '@/components/Toast';
import { EmptyState, ErrorState, SkeletonBlock } from '@/components/Ui';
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
    getLastDayOfMonthISO,
    parseFilenameFromHeader,
    shiftMonthISO,
    todayWIB,
} from '@/lib/format';
import type { FinanceCashflowPoint, FinanceResponse, ReportPaymentMethod, SharedPageProps } from '@/types';

interface PeriodPreset {
    id: string;
    label: string;
    getRange: (today: string) => { from: string; to: string };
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

function CashflowChart({ series, group }: { series: FinanceCashflowPoint[]; group: 'day' | 'month' }) {
    const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
    const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

    useEffect(() => {
        setHoveredIndex(null);
        setPinnedIndex(null);
    }, [series]);

    const activeIndex = hoveredIndex ?? pinnedIndex;

    const maxBarValue = useMemo(() => {
        let max = 0;
        for (const point of series) {
            const inc = Number(point.income);
            const exp = Number(point.expenses);
            if (Number.isFinite(inc) && inc > max) {
                max = inc;
            }
            if (Number.isFinite(exp) && exp > max) {
                max = exp;
            }
        }
        return max;
    }, [series]);

    const totals = useMemo(() => {
        let income = 0;
        let expenses = 0;
        let net = 0;
        for (const point of series) {
            const inc = Number(point.income);
            const exp = Number(point.expenses);
            const n = Number(point.net);
            if (Number.isFinite(inc)) {
                income += inc;
            }
            if (Number.isFinite(exp)) {
                expenses += exp;
            }
            if (Number.isFinite(n)) {
                net += n;
            }
        }
        return { income, expenses, net };
    }, [series]);

    const activeItem = activeIndex !== null ? (series[activeIndex] ?? null) : null;
    const needsScroll = series.length > 31;

    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                <div>
                    <h2 className="text-sm font-bold text-slate-900">
                        Grafik Arus Kas {group === 'month' ? 'Bulanan' : 'Harian'}
                    </h2>
                    <p className="text-xs text-slate-500">
                        Perbandingan pemasukan dan pengeluaran — ketuk batang untuk melihat rincian
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] font-semibold text-slate-600">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="size-2.5 rounded-xs bg-emerald-600" />
                            Pemasukan
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="size-2.5 rounded-xs bg-rose-500" />
                            Pengeluaran
                        </span>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200/80 bg-slate-50 px-3.5 py-2.5 text-left sm:min-w-60 sm:text-right">
                    {activeItem ? (
                        <>
                            <p className="text-[11px] font-bold text-slate-800">
                                {formatSeriesPeriod(activeItem.period, group)}
                            </p>
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] sm:justify-end">
                                <span className="font-semibold text-emerald-700">
                                    Masuk: {formatRupiah(activeItem.income)}
                                </span>
                                <span className="font-semibold text-rose-700">
                                    Keluar: {formatRupiah(activeItem.expenses)}
                                </span>
                                {Number(activeItem.refunds) > 0 && (
                                    <span className="font-semibold text-amber-700">
                                        Refund: {formatRupiah(activeItem.refunds)}
                                    </span>
                                )}
                            </div>
                            <p
                                className={`mt-0.5 text-xs font-extrabold ${
                                    Number(activeItem.net) >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                            >
                                Arus Bersih: {formatRupiah(activeItem.net)}
                            </p>
                        </>
                    ) : (
                        <>
                            <p className="text-[11px] font-medium text-slate-500">Total Arus Kas Periode</p>
                            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] sm:justify-end">
                                <span className="font-semibold text-emerald-700">
                                    Masuk: {formatRupiah(totals.income)}
                                </span>
                                <span className="font-semibold text-rose-700">
                                    Keluar: {formatRupiah(totals.expenses)}
                                </span>
                            </div>
                            <p
                                className={`mt-0.5 text-xs font-extrabold ${
                                    totals.net >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                            >
                                Bersih: {formatRupiah(totals.net)}
                            </p>
                        </>
                    )}
                </div>
            </div>

            {series.length === 0 ? (
                <div className="mt-6 rounded-xl bg-slate-50 py-10 text-center text-xs text-slate-500">
                    Belum ada data arus kas pada rentang tanggal ini.
                </div>
            ) : (
                <div className="mt-5">
                    <div className="flex items-end gap-1 sm:gap-2" style={{ height: 184 }}>
                        <div className="hidden h-full flex-col justify-between pr-2 text-[10px] font-medium text-slate-500 sm:flex">
                            <span>{maxBarValue > 0 ? formatRupiahCompact(maxBarValue) : 'Rp 0'}</span>
                            <span>{maxBarValue > 0 ? formatRupiahCompact(maxBarValue / 2) : ''}</span>
                            <span>Rp 0</span>
                        </div>

                        <div className={`flex h-full flex-1 items-end ${needsScroll ? 'overflow-x-auto pb-1' : ''}`}>
                            <div
                                className={`flex h-full w-full items-end ${
                                    needsScroll ? 'gap-1.5' : series.length > 20 ? 'gap-1' : 'gap-1.5'
                                }`}
                            >
                                {series.map((point, idx) => {
                                    const inc = Number(point.income);
                                    const exp = Number(point.expenses);
                                    const incPct =
                                        maxBarValue > 0 && Number.isFinite(inc) && inc > 0
                                            ? Math.max(4, (inc / maxBarValue) * 100)
                                            : 2;
                                    const expPct =
                                        maxBarValue > 0 && Number.isFinite(exp) && exp > 0
                                            ? Math.max(4, (exp / maxBarValue) * 100)
                                            : 2;
                                    const isIncZero = !Number.isFinite(inc) || inc <= 0;
                                    const isExpZero = !Number.isFinite(exp) || exp <= 0;
                                    const isActive = activeIndex === idx;
                                    const periodLabel = formatSeriesPeriod(point.period, group);

                                    return (
                                        <button
                                            key={point.period}
                                            type="button"
                                            onClick={() => setPinnedIndex((prev) => (prev === idx ? null : idx))}
                                            onPointerEnter={(e) => {
                                                if (e.pointerType !== 'touch') {
                                                    setHoveredIndex(idx);
                                                }
                                            }}
                                            onPointerLeave={() => setHoveredIndex(null)}
                                            onFocus={() => setHoveredIndex(idx)}
                                            onBlur={() => setHoveredIndex(null)}
                                            aria-label={`${periodLabel}: Masuk ${formatRupiah(point.income)}, Keluar ${formatRupiah(point.expenses)}, Bersih ${formatRupiah(point.net)}`}
                                            className={`group flex h-full items-end justify-center gap-0.5 rounded-t-md px-0.5 transition focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:outline-none ${
                                                needsScroll ? 'min-w-4 shrink-0' : 'min-w-0 flex-1'
                                            } ${isActive ? 'bg-slate-100/90' : 'hover:bg-slate-50'}`}
                                        >
                                            <div
                                                style={{ height: `${incPct}%` }}
                                                className={`w-1/2 rounded-t-xs transition-all ${
                                                    isIncZero
                                                        ? 'bg-slate-200'
                                                        : isActive
                                                          ? 'bg-emerald-500'
                                                          : 'bg-emerald-600/85 group-hover:bg-emerald-500'
                                                }`}
                                            />
                                            <div
                                                style={{ height: `${expPct}%` }}
                                                className={`w-1/2 rounded-t-xs transition-all ${
                                                    isExpZero
                                                        ? 'bg-slate-200'
                                                        : isActive
                                                          ? 'bg-rose-400'
                                                          : 'bg-rose-500/85 group-hover:bg-rose-400'
                                                }`}
                                            />
                                        </button>
                                    );
                                })}
                            </div>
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

export default function AdminFinance() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user, loadingUser } = useAdmin();
    const isOwner = user?.role === 'owner';

    const today = useMemo(() => todayWIB(), []);
    const [fromDate, setFromDate] = useState<string>(() => `${today.slice(0, 7)}-01`);
    const [toDate, setToDate] = useState<string>(() => today);

    const [finance, setFinance] = useState<FinanceResponse | null>(null);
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
            return 'Rentang laporan keuangan maksimal 366 hari.';
        }
        return null;
    }, [fromDate, toDate]);

    const fetchFinance = useCallback(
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
                const res = await apiRequest<FinanceResponse>(`/api/admin/finance?${params.toString()}`, {
                    auth: true,
                    signal,
                });
                setFinance(res);
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                if (err instanceof ApiRequestError && err.status === 422) {
                    const toMsg = err.fieldErrors.to?.[0] ?? err.message;
                    setError(toMsg);
                } else {
                    const msg = err instanceof ApiRequestError ? err.message : 'Gagal memuat laporan keuangan.';
                    setError(msg);
                }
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
        void fetchFinance(controller.signal);
        return () => controller.abort();
    }, [loadingUser, isOwner, fetchFinance]);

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
            const response = await fetch(`/api/admin/finance/export?${params.toString()}`, {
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
                let message = 'Gagal mengunduh buku kas CSV.';
                try {
                    const errJson = (await response.json()) as { message?: unknown };
                    if (typeof errJson.message === 'string' && errJson.message.trim() !== '') {
                        message = errJson.message;
                    }
                } catch {
                    // Keep generic error message on non-JSON failure responses.
                }
                toast.error(message);
                return;
            }

            const blob = await response.blob();
            const fallbackName = `buku-kas-${fromDate}-sd-${toDate}.csv`;
            const filename = parseFilenameFromHeader(response.headers.get('Content-Disposition'), fallbackName);

            const objectUrl = window.URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            anchor.href = objectUrl;
            anchor.download = filename;
            document.body.appendChild(anchor);
            anchor.click();
            anchor.remove();
            window.URL.revokeObjectURL(objectUrl);
            toast.success('Buku kas CSV berhasil diunduh.');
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

    const profitTrend = useMemo(() => {
        if (!finance) {
            return null;
        }
        const current = Number(finance.summary.net_profit);
        const previous = Number(finance.summary.previous_net_profit);
        if (!Number.isFinite(current) || !Number.isFinite(previous)) {
            return null;
        }
        const delta = current - previous;
        if (previous === 0) {
            if (current > 0) {
                return { label: 'Naik vs Rp 0 periode lalu', direction: 'up' as const };
            }
            if (current < 0) {
                return { label: 'Turun vs Rp 0 periode lalu', direction: 'down' as const };
            }
            return { label: '0% vs periode lalu', direction: 'flat' as const };
        }
        if (previous < 0) {
            if (delta > 0) {
                return { label: `+${formatRupiah(delta)} vs periode lalu`, direction: 'up' as const };
            }
            if (delta < 0) {
                return { label: `-${formatRupiah(Math.abs(delta))} vs periode lalu`, direction: 'down' as const };
            }
            return { label: 'Sama dengan periode lalu', direction: 'flat' as const };
        }
        const pct = (delta / previous) * 100;
        const absFormatted = Math.abs(pct).toFixed(1).replace('.', ',');
        if (pct > 0.05) {
            return { label: `+${absFormatted}% vs periode lalu`, direction: 'up' as const };
        }
        if (pct < -0.05) {
            return { label: `-${absFormatted}% vs periode lalu`, direction: 'down' as const };
        }
        return { label: '0% vs periode lalu', direction: 'flat' as const };
    }, [finance]);

    const visibleMethods = useMemo(
        () =>
            (finance?.income_by_method ?? []).filter(
                (item) => item.method !== 'other' || item.bookings > 0 || Number(item.total) > 0,
            ),
        [finance],
    );

    const totalCategoryExpenses = useMemo(
        () =>
            (finance?.expenses_by_category ?? []).reduce(
                (sum, item) => sum + (Number.isFinite(Number(item.total)) ? Number(item.total) : 0),
                0,
            ),
        [finance],
    );

    const totalMethodIncome = useMemo(
        () =>
            visibleMethods.reduce(
                (sum, item) => sum + (Number.isFinite(Number(item.total)) ? Number(item.total) : 0),
                0,
            ),
        [visibleMethods],
    );

    return (
        <AdminLayout
            title="Laporan Keuangan"
            subtitle="Laba rugi, arus kas, pengeluaran per kategori, dan profitabilitas tiap unit"
            ownerOnly
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void fetchFinance()}
                            disabled={Boolean(rangeValidationError) || loading}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50"
                        >
                            <RefreshIcon className="size-3.5 text-slate-500" />
                            Refresh
                        </button>
                        <Link
                            href="/admin/expenses"
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 text-xs font-bold text-emerald-800 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <PlusIcon className="size-4 text-emerald-700" />
                            Catat pengeluaran
                        </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => window.print()}
                            disabled={loading || !finance}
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
                            {exporting ? 'Mengunduh...' : 'Unduh Buku Kas (CSV)'}
                        </button>
                    </div>
                </div>
            }
        >
            <Head title={`Laporan Keuangan | ${shopName}`} />

            <div className="mb-4 hidden border-b border-slate-300 pb-3 print:block">
                <p className="text-base font-bold text-slate-900">Laporan Keuangan — {shopName}</p>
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
                        <label htmlFor="finance-from" className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Dari Tanggal
                        </label>
                        <input
                            id="finance-from"
                            type="date"
                            value={fromDate}
                            onChange={(e) => setFromDate(e.target.value)}
                            className="min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="finance-to" className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Sampai Tanggal
                        </label>
                        <input
                            id="finance-to"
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
                    <SkeletonBlock className="h-56 rounded-2xl" />
                    <SkeletonBlock className="h-64 rounded-2xl" />
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <SkeletonBlock className="h-52 rounded-2xl" />
                        <SkeletonBlock className="h-52 rounded-2xl" />
                    </div>
                </div>
            ) : error || !finance ? (
                <ErrorState message={error || 'Gagal memuat laporan keuangan.'} onRetry={() => void fetchFinance()} />
            ) : (
                <div className="space-y-6">
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
                        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                            <div className="flex items-center gap-2.5">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                                    <WalletIcon className="size-5" />
                                </span>
                                <div>
                                    <h2 className="text-sm font-bold text-slate-900">Ringkasan Laba Rugi</h2>
                                    <p className="text-[11px] text-slate-500">
                                        {finance.summary.paid_bookings} booking lunas · {finance.summary.expense_count}{' '}
                                        transaksi pengeluaran
                                    </p>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-800">
                                    Margin {finance.summary.profit_margin.toFixed(1).replace('.', ',')}%
                                </span>
                                {profitTrend && (
                                    <span
                                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                                            profitTrend.direction === 'up'
                                                ? 'bg-emerald-50 text-emerald-700'
                                                : profitTrend.direction === 'down'
                                                  ? 'bg-rose-50 text-rose-700'
                                                  : 'bg-slate-100 text-slate-600'
                                        }`}
                                    >
                                        {profitTrend.direction === 'up' && <TrendingUpIcon className="size-3.5" />}
                                        {profitTrend.direction === 'down' && <TrendingDownIcon className="size-3.5" />}
                                        {profitTrend.label}
                                    </span>
                                )}
                            </div>
                        </div>

                        <dl className="mt-4 divide-y divide-slate-100 text-xs sm:text-sm">
                            <div className="flex items-center justify-between gap-4 py-2.5">
                                <dt className="text-slate-600">
                                    Pendapatan Kotor ({finance.summary.paid_bookings} lunas)
                                </dt>
                                <dd className="font-semibold text-slate-900">
                                    {formatRupiah(finance.summary.gross_income)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-4 py-2.5">
                                <dt className="text-slate-600">− Pengembalian Dana (Refund)</dt>
                                <dd
                                    className={`font-semibold ${
                                        Number(finance.summary.refunds) > 0 ? 'text-rose-700' : 'text-slate-500'
                                    }`}
                                >
                                    {Number(finance.summary.refunds) > 0
                                        ? `− ${formatRupiah(finance.summary.refunds)}`
                                        : formatRupiah(0)}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-4 bg-slate-50/70 px-3 py-2.5">
                                <dt className="font-bold text-slate-800">= Pendapatan Bersih</dt>
                                <dd className="font-bold text-slate-900">{formatRupiah(finance.summary.net_income)}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-4 py-2.5">
                                <dt className="flex flex-wrap items-center gap-2 text-slate-600">
                                    <span>− Total Pengeluaran ({finance.summary.expense_count} transaksi)</span>
                                    <Link
                                        href="/admin/expenses"
                                        className="no-print text-xs font-semibold text-emerald-700 hover:underline"
                                    >
                                        Lihat rincian
                                    </Link>
                                </dt>
                                <dd
                                    className={`font-semibold ${
                                        Number(finance.summary.expenses) > 0 ? 'text-rose-700' : 'text-slate-500'
                                    }`}
                                >
                                    {Number(finance.summary.expenses) > 0
                                        ? `− ${formatRupiah(finance.summary.expenses)}`
                                        : formatRupiah(0)}
                                </dd>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-slate-900 px-4 py-3.5 text-white">
                                <div>
                                    <dt className="text-xs font-semibold text-slate-300">= Laba Bersih</dt>
                                    <p className="mt-0.5 text-[11px] text-slate-400">
                                        Periode sebelumnya: {formatRupiah(finance.summary.previous_net_profit)}
                                    </p>
                                </div>
                                <dd
                                    className={`text-xl font-extrabold sm:text-2xl ${
                                        Number(finance.summary.net_profit) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                >
                                    {formatRupiah(finance.summary.net_profit)}
                                </dd>
                            </div>
                        </dl>

                        <p className="mt-3 text-[11px] text-slate-500">
                            Catatan pencatatan: pendapatan diakui pada tanggal verifikasi pembayaran, refund pada
                            tanggal pembatalan, dan pengeluaran pada tanggal transaksi.
                        </p>
                    </section>

                    <CashflowChart series={finance.cashflow ?? []} group={finance.group} />

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
                            <div className="flex items-center justify-between gap-2">
                                <h2 className="text-sm font-bold text-slate-900">Pengeluaran per Kategori</h2>
                                <Link
                                    href="/admin/expenses"
                                    className="no-print text-xs font-semibold text-emerald-700 hover:underline"
                                >
                                    Kelola
                                </Link>
                            </div>
                            {(finance.expenses_by_category ?? []).length === 0 ? (
                                <p className="mt-4 text-xs text-slate-500">
                                    Belum ada pengeluaran yang tercatat pada periode ini.
                                </p>
                            ) : (
                                <div className="mt-4 space-y-3.5">
                                    {finance.expenses_by_category.map((item) => {
                                        const meta = getExpenseCategoryMeta(item.category);
                                        const val = Number(item.total);
                                        const share =
                                            totalCategoryExpenses > 0 && Number.isFinite(val)
                                                ? Math.round((val / totalCategoryExpenses) * 100)
                                                : 0;
                                        return (
                                            <div key={item.category}>
                                                <div className="flex items-baseline justify-between gap-2 text-xs">
                                                    <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                                                        <span className="text-slate-500">{meta.icon('size-3.5')}</span>
                                                        <span>{meta.label}</span>
                                                    </span>
                                                    <div className="text-right">
                                                        <span className="font-bold text-slate-900">
                                                            {formatRupiah(item.total)}
                                                        </span>
                                                        <span className="ml-1.5 text-[11px] text-slate-500">
                                                            ({item.count} · {share}%)
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                                    <div
                                                        style={{
                                                            width: `${Math.min(100, Math.max(share > 0 ? 4 : 0, share))}%`,
                                                        }}
                                                        className={`h-full rounded-full transition-all ${meta.barClasses}`}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                                <span className="text-slate-500">Biaya Umum (Tanpa Unit)</span>
                                <span className="font-bold text-slate-800">
                                    {formatRupiah(finance.general_expenses)}
                                </span>
                            </div>
                        </section>

                        <section className="rounded-2xl border border-slate-200 bg-white p-5 print:break-inside-avoid">
                            <h2 className="text-sm font-bold text-slate-900">Pemasukan per Metode Pembayaran</h2>
                            {visibleMethods.length === 0 ? (
                                <p className="mt-4 text-xs text-slate-500">
                                    Belum ada pemasukan terverifikasi pada periode ini.
                                </p>
                            ) : (
                                <div className="mt-4 space-y-3.5">
                                    {visibleMethods.map((item) => {
                                        const val = Number(item.total);
                                        const share =
                                            totalMethodIncome > 0 && Number.isFinite(val)
                                                ? Math.round((val / totalMethodIncome) * 100)
                                                : 0;
                                        return (
                                            <div key={item.method}>
                                                <div className="flex items-baseline justify-between gap-2 text-xs">
                                                    <span className="font-semibold text-slate-800">
                                                        {paymentMethodLabel(item.method)}
                                                    </span>
                                                    <div className="text-right">
                                                        <span className="font-bold text-slate-900">
                                                            {formatRupiah(item.total)}
                                                        </span>
                                                        <span className="ml-1.5 text-[11px] text-slate-500">
                                                            ({item.bookings} · {share}%)
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                                                    <div
                                                        style={{
                                                            width: `${Math.min(100, Math.max(share > 0 ? 4 : 0, share))}%`,
                                                        }}
                                                        className="h-full rounded-full bg-emerald-600 transition-all"
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </section>
                    </div>

                    <section className="space-y-3 print:break-inside-avoid">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <BanknoteIcon className="size-4 text-emerald-600" />
                                <h2 className="text-sm font-bold text-slate-900">Profitabilitas per Unit</h2>
                            </div>
                            <span className="text-xs text-slate-500">
                                Pendapatan bersih dikurangi pengeluaran khusus unit
                            </span>
                        </div>

                        {finance.by_unit.length === 0 ? (
                            <EmptyState
                                icon={<CarIcon className="size-6" />}
                                title="Belum ada data profitabilitas unit"
                                description="Belum ada transaksi pendapatan atau pengeluaran unit pada periode ini."
                            />
                        ) : (
                            <>
                                <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:block">
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                                <tr>
                                                    <th className="px-4 py-3 font-semibold">Unit</th>
                                                    <th className="px-4 py-3 text-right font-semibold">
                                                        Pendapatan Bersih
                                                    </th>
                                                    <th className="px-4 py-3 text-right font-semibold">
                                                        Pengeluaran Unit
                                                    </th>
                                                    <th className="px-4 py-3 text-right font-semibold">Laba Unit</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {finance.by_unit.map((u) => {
                                                    const profitNum = Number(u.profit);
                                                    const isNegative = Number.isFinite(profitNum) && profitNum < 0;
                                                    return (
                                                        <tr key={u.unit_id} className="hover:bg-slate-50/70">
                                                            <td className="px-4 py-3.5">
                                                                <p className="font-semibold text-slate-900">{u.name}</p>
                                                                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                                                    {u.plate_number}
                                                                </p>
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right font-semibold text-slate-800">
                                                                {formatRupiah(u.income)}
                                                            </td>
                                                            <td className="px-4 py-3.5 text-right font-medium text-slate-700">
                                                                {formatRupiah(u.expenses)}
                                                            </td>
                                                            <td
                                                                className={`px-4 py-3.5 text-right font-extrabold ${
                                                                    isNegative
                                                                        ? 'text-rose-700'
                                                                        : profitNum > 0
                                                                          ? 'text-emerald-700'
                                                                          : 'text-slate-600'
                                                                }`}
                                                            >
                                                                {formatRupiah(u.profit)}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                                    {finance.by_unit.map((u) => {
                                        const profitNum = Number(u.profit);
                                        const isNegative = Number.isFinite(profitNum) && profitNum < 0;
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
                                                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                                                            {u.plate_number}
                                                        </p>
                                                    </div>
                                                    <span
                                                        className={`shrink-0 text-sm font-extrabold ${
                                                            isNegative
                                                                ? 'text-rose-700'
                                                                : profitNum > 0
                                                                  ? 'text-emerald-700'
                                                                  : 'text-slate-600'
                                                        }`}
                                                    >
                                                        {formatRupiah(u.profit)}
                                                    </span>
                                                </div>

                                                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                                                    <div>
                                                        <p className="text-[11px] text-slate-500">Pendapatan Bersih</p>
                                                        <p className="font-semibold text-slate-900">
                                                            {formatRupiah(u.income)}
                                                        </p>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-[11px] text-slate-500">Pengeluaran Unit</p>
                                                        <p className="font-semibold text-slate-700">
                                                            {formatRupiah(u.expenses)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                                    <span className="text-slate-600">
                                        Pengeluaran umum di luar unit (sewa tempat, gaji, listrik, marketing, dll.)
                                    </span>
                                    <span className="font-bold text-rose-700">
                                        {Number(finance.general_expenses) > 0
                                            ? `− ${formatRupiah(finance.general_expenses)}`
                                            : formatRupiah(0)}
                                    </span>
                                </div>
                            </>
                        )}
                    </section>
                </div>
            )}
        </AdminLayout>
    );
}
