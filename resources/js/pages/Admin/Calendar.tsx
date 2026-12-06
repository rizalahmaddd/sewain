import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    AlertCircleIcon,
    BanIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    PlusIcon,
    RefreshIcon,
    TrashIcon,
} from '@/components/Icons';
import { ManualBookingModal } from '@/components/ManualBookingModal';
import { Modal } from '@/components/Modal';
import { toast } from '@/components/Toast';
import {
    EmptyState,
    ErrorState,
    FieldError,
    STATUS_META,
    SkeletonBlock,
    UnitPlaceholder,
    categoryLabel,
} from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest, getAdminToken } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import {
    currentMonthWIB,
    formatDateID,
    formatDateRangeID,
    formatMonthLabelID,
    formatRupiah,
    getMonthDays,
    shiftMonthISO,
    todayWIB,
} from '@/lib/format';
import type { CalendarBlock, CalendarBooking, CalendarResponse, SharedPageProps } from '@/types';

const POLL_INTERVAL_MS = 15_000;

type TimelineItem =
    | {
          kind: 'booking';
          booking: CalendarBooking;
          startCol: number;
          endCol: number;
          lane: number;
          clippedLeft: boolean;
          clippedRight: boolean;
      }
    | {
          kind: 'block';
          block: CalendarBlock;
          startCol: number;
          endCol: number;
          lane: number;
          clippedLeft: boolean;
          clippedRight: boolean;
      };

function positionUnitItems(
    bookings: CalendarBooking[],
    blocks: CalendarBlock[],
    monthStart: string,
    monthEnd: string,
    dayIndexMap: Map<string, number>,
    totalDays: number,
): { items: TimelineItem[]; laneCount: number } {
    type RawSpan =
        | { kind: 'booking'; booking: CalendarBooking; start_on: string; end_on: string }
        | { kind: 'block'; block: CalendarBlock; start_on: string; end_on: string };

    const spans: RawSpan[] = [
        ...bookings
            .filter((b) => b.end_on >= monthStart && b.start_on <= monthEnd)
            .map((booking) => ({
                kind: 'booking' as const,
                booking,
                start_on: booking.start_on,
                end_on: booking.end_on,
            })),
        ...blocks
            .filter((bl) => bl.end_on >= monthStart && bl.start_on <= monthEnd)
            .map((block) => ({ kind: 'block' as const, block, start_on: block.start_on, end_on: block.end_on })),
    ].sort((a, b) => (a.start_on < b.start_on ? -1 : a.start_on > b.start_on ? 1 : 0));

    const laneEndCol: number[] = [];
    const items: TimelineItem[] = [];

    for (const span of spans) {
        const clippedLeft = span.start_on < monthStart;
        const clippedRight = span.end_on > monthEnd;
        const startCol = clippedLeft ? 0 : (dayIndexMap.get(span.start_on) ?? 0);
        const endCol = clippedRight ? totalDays - 1 : (dayIndexMap.get(span.end_on) ?? totalDays - 1);

        let assignedLane = laneEndCol.findIndex((lastCol) => startCol > lastCol);
        if (assignedLane === -1) {
            assignedLane = laneEndCol.length;
            laneEndCol.push(endCol);
        } else {
            laneEndCol[assignedLane] = endCol;
        }

        if (span.kind === 'booking') {
            items.push({
                kind: 'booking',
                booking: span.booking,
                startCol,
                endCol,
                lane: assignedLane,
                clippedLeft,
                clippedRight,
            });
        } else {
            items.push({
                kind: 'block',
                block: span.block,
                startCol,
                endCol,
                lane: assignedLane,
                clippedLeft,
                clippedRight,
            });
        }
    }

    return { items, laneCount: Math.max(1, laneEndCol.length) };
}

export default function AdminCalendar() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { refreshCounts } = useAdmin();

    const today = useMemo(() => todayWIB(), []);
    const [month, setMonth] = useState(() => currentMonthWIB());
    const [calendar, setCalendar] = useState<CalendarResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [lastSyncedText, setLastSyncedText] = useState<string | null>(null);
    const [mobileView, setMobileView] = useState<'timeline' | 'list'>('timeline');
    const ganttScrollRef = useRef<HTMLDivElement | null>(null);

    const [cellChoice, setCellChoice] = useState<{ unitId: number; unitName: string; date: string } | null>(null);

    const [manualModalOpen, setManualModalOpen] = useState(false);
    const [manualPrefill, setManualPrefill] = useState<{ unitId: number | null; startOn: string | null }>({
        unitId: null,
        startOn: null,
    });

    const [blockModalOpen, setBlockModalOpen] = useState(false);
    const [blockUnitId, setBlockUnitId] = useState('');
    const [blockStartOn, setBlockStartOn] = useState(today);
    const [blockEndOn, setBlockEndOn] = useState(today);
    const [blockReason, setBlockReason] = useState('');
    const [blockSubmitting, setBlockSubmitting] = useState(false);
    const [blockError, setBlockError] = useState<string | null>(null);
    const [blockFieldErrors, setBlockFieldErrors] = useState<FieldErrors>({});

    const [selectedBlock, setSelectedBlock] = useState<{ block: CalendarBlock; unitName: string } | null>(null);
    const [deletingBlock, setDeletingBlock] = useState(false);

    const fetchCalendar = useCallback(
        async (targetMonth: string, options: { silent?: boolean; signal?: AbortSignal } = {}) => {
            if (!getAdminToken()) {
                return;
            }
            if (!options.silent) {
                setLoading(true);
            }
            try {
                const data = await apiRequest<CalendarResponse>(
                    `/api/admin/calendar?month=${encodeURIComponent(targetMonth)}`,
                    { auth: true, signal: options.signal },
                );
                setCalendar(data);
                setError(null);
                const now = new Date();
                setLastSyncedText(
                    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`,
                );
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                if (!options.silent) {
                    const msg = err instanceof ApiRequestError ? err.message : 'Gagal memuat kalender.';
                    setError(msg);
                }
            } finally {
                if (!options.signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [],
    );

    useEffect(() => {
        const controller = new AbortController();
        void fetchCalendar(month, { signal: controller.signal });

        const intervalId = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchCalendar(month, { silent: true });
            }
        }, POLL_INTERVAL_MS);

        return () => {
            controller.abort();
            window.clearInterval(intervalId);
        };
    }, [month, fetchCalendar]);

    const days = useMemo(() => getMonthDays(month), [month]);
    const dayIndexMap = useMemo(() => {
        const map = new Map<string, number>();
        days.forEach((d, idx) => map.set(d.iso, idx));
        return map;
    }, [days]);

    const monthStart = days[0]?.iso ?? `${month}-01`;
    const monthEnd = days[days.length - 1]?.iso ?? `${month}-31`;

    const scrollToToday = useCallback(() => {
        const container = ganttScrollRef.current;
        if (!container) {
            return;
        }
        const todayEl = container.querySelector<HTMLElement>('[data-gantt-today="true"]');
        if (!todayEl) {
            return;
        }
        const unitColWidth = window.innerWidth < 640 ? 132 : 200;
        const visibleTimelineWidth = Math.max(0, container.clientWidth - unitColWidth);
        const targetScroll = Math.max(
            0,
            todayEl.offsetLeft - unitColWidth - visibleTimelineWidth / 2 + todayEl.offsetWidth / 2,
        );
        container.scrollTo({ left: targetScroll, behavior: 'smooth' });
    }, []);

    useEffect(() => {
        if (!loading && calendar && month === currentMonthWIB() && mobileView === 'timeline') {
            const id = window.setTimeout(() => scrollToToday(), 80);
            return () => window.clearTimeout(id);
        }
    }, [loading, calendar, month, mobileView, scrollToToday]);

    function openManualFromCell(unitId: number | null, date: string | null) {
        setCellChoice(null);
        setManualPrefill({ unitId, startOn: date });
        setManualModalOpen(true);
    }

    function openBlockModal(unitId?: number, date?: string) {
        setCellChoice(null);
        const defaultUnit = unitId ?? calendar?.units[0]?.id ?? '';
        setBlockUnitId(defaultUnit ? String(defaultUnit) : '');
        const start = date || today;
        setBlockStartOn(start);
        setBlockEndOn(start);
        setBlockReason('');
        setBlockError(null);
        setBlockFieldErrors({});
        setBlockModalOpen(true);
    }

    async function handleCreateBlock(event: React.FormEvent) {
        event.preventDefault();
        if (blockSubmitting) {
            return;
        }
        setBlockError(null);
        setBlockFieldErrors({});

        const localErrors: FieldErrors = {};
        if (!blockUnitId) {
            localErrors.unit_id = ['Pilih unit yang akan diblokir.'];
        }
        if (!blockStartOn) {
            localErrors.start_on = ['Tanggal mulai wajib diisi.'];
        }
        if (!blockEndOn || blockEndOn < blockStartOn) {
            localErrors.end_on = ['Tanggal selesai minimal sama dengan tanggal mulai.'];
        }
        if (!blockReason.trim()) {
            localErrors.reason = ['Alasan blokir wajib diisi.'];
        }
        if (Object.keys(localErrors).length > 0) {
            setBlockFieldErrors(localErrors);
            return;
        }

        setBlockSubmitting(true);
        try {
            await apiRequest<{ block: CalendarBlock }>('/api/admin/blocks', {
                method: 'POST',
                auth: true,
                body: {
                    unit_id: Number(blockUnitId),
                    start_on: blockStartOn,
                    end_on: blockEndOn,
                    reason: blockReason.trim(),
                },
            });
            toast.success('Jadwal unit berhasil diblokir.');
            setBlockModalOpen(false);
            void fetchCalendar(month, { silent: true });
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setBlockFieldErrors(err.fieldErrors);
                    setBlockError(err.message);
                } else {
                    setBlockError(err.message);
                    toast.error(err.message);
                }
            } else {
                setBlockError('Gagal menyimpan blokir tanggal.');
            }
        } finally {
            setBlockSubmitting(false);
        }
    }

    async function handleDeleteBlock() {
        if (!selectedBlock || deletingBlock) {
            return;
        }
        setDeletingBlock(true);
        try {
            await apiRequest(`/api/admin/blocks/${selectedBlock.block.id}`, {
                method: 'DELETE',
                auth: true,
            });
            toast.success('Blokir jadwal berhasil dihapus.');
            setSelectedBlock(null);
            void fetchCalendar(month, { silent: true });
        } catch (err: unknown) {
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal menghapus blokir.';
            toast.error(msg);
        } finally {
            setDeletingBlock(false);
        }
    }

    return (
        <AdminLayout
            title="Kalender Jadwal"
            subtitle="Klik sel kosong untuk booking manual/blokir tanggal, atau klik booking untuk melihat detail"
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setMonth((m) => shiftMonthISO(m, -1))}
                            aria-label="Bulan sebelumnya"
                            className="inline-flex size-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <ChevronLeftIcon className="size-4" />
                        </button>
                        <div className="flex min-h-11 min-w-36 items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-900 sm:text-sm">
                            {formatMonthLabelID(month)}
                        </div>
                        <button
                            type="button"
                            onClick={() => setMonth((m) => shiftMonthISO(m, 1))}
                            aria-label="Bulan berikutnya"
                            className="inline-flex size-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <ChevronRightIcon className="size-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setMonth(currentMonthWIB());
                                window.setTimeout(() => scrollToToday(), 120);
                            }}
                            className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            Bulan Ini
                        </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {lastSyncedText && (
                            <span className="hidden text-[11px] text-slate-500 sm:inline">
                                Sinkron {lastSyncedText}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={() => void fetchCalendar(month, { silent: true })}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <RefreshIcon className="size-3.5 text-slate-500" />
                            Refresh
                        </button>
                        <button
                            type="button"
                            onClick={() => openBlockModal()}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <BanIcon className="size-3.5 text-slate-500" />
                            Blokir Tanggal
                        </button>
                        <button
                            type="button"
                            onClick={() => openManualFromCell(null, today)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <PlusIcon className="size-4" />
                            Booking Manual
                        </button>
                    </div>
                </div>
            }
        >
            <Head title={`Kalender Jadwal | ${shopName}`} />

            <div className="mb-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-700 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    {(['pending_payment', 'waiting_verification', 'confirmed', 'ongoing', 'completed'] as const).map(
                        (st) => (
                            <span key={st} className="inline-flex items-center gap-1.5">
                                <span className={`size-2.5 rounded-full ${STATUS_META[st].dotClasses}`} />
                                <span>{STATUS_META[st].shortLabel}</span>
                            </span>
                        ),
                    )}
                    <span className="inline-flex items-center gap-1.5">
                        <span className="bg-hatched-grey size-3 rounded-xs border border-slate-300" />
                        <span>Servis / Blokir</span>
                    </span>
                </div>

                <div
                    role="tablist"
                    aria-label="Tampilan kalender"
                    className="inline-flex w-full rounded-xl border border-slate-200 bg-slate-50 p-1 sm:w-auto lg:hidden"
                >
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mobileView === 'timeline'}
                        onClick={() => setMobileView('timeline')}
                        className={`min-h-11 flex-1 rounded-lg px-3.5 text-xs font-semibold transition sm:flex-initial ${
                            mobileView === 'timeline'
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        Timeline Gantt
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={mobileView === 'list'}
                        onClick={() => setMobileView('list')}
                        className={`min-h-11 flex-1 rounded-lg px-3.5 text-xs font-semibold transition sm:flex-initial ${
                            mobileView === 'list'
                                ? 'bg-emerald-600 text-white shadow-2xs'
                                : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        Daftar Per Unit
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="space-y-2 rounded-2xl border border-slate-200 bg-white p-4">
                    <SkeletonBlock className="h-10 w-full" />
                    <SkeletonBlock className="h-16 w-full" />
                    <SkeletonBlock className="h-16 w-full" />
                    <SkeletonBlock className="h-16 w-full" />
                </div>
            ) : error || !calendar ? (
                <ErrorState message={error || 'Kalender tidak tersedia.'} onRetry={() => void fetchCalendar(month)} />
            ) : calendar.units.length === 0 ? (
                <EmptyState
                    title="Belum ada unit terdaftar"
                    description="Tambahkan unit kendaraan terlebih dahulu untuk melihat dan mengatur jadwal."
                    action={
                        <Link
                            href="/admin/units"
                            className="inline-flex min-h-11 items-center rounded-xl bg-emerald-600 px-4 text-xs font-semibold text-white"
                        >
                            Kelola Unit
                        </Link>
                    }
                />
            ) : (
                <>
                    {mobileView === 'list' && (
                        <div className="space-y-3 lg:hidden">
                            {calendar.units.map((unit) => {
                                const unitBookings = calendar.bookings
                                    .filter(
                                        (b) =>
                                            b.unit_id === unit.id && b.end_on >= monthStart && b.start_on <= monthEnd,
                                    )
                                    .sort((a, b) => a.start_on.localeCompare(b.start_on));
                                const unitBlocks = calendar.blocks
                                    .filter(
                                        (bl) =>
                                            bl.unit_id === unit.id &&
                                            bl.end_on >= monthStart &&
                                            bl.start_on <= monthEnd,
                                    )
                                    .sort((a, b) => a.start_on.localeCompare(b.start_on));

                                return (
                                    <section
                                        key={unit.id}
                                        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                                            <div className="flex min-w-0 items-center gap-2.5">
                                                <UnitPlaceholder category={unit.category} name={unit.name} size="sm" />
                                                <div className="min-w-0">
                                                    <h2 className="truncate text-sm font-bold text-slate-900">
                                                        {unit.name}
                                                    </h2>
                                                    <p className="text-[11px] text-slate-500">
                                                        {categoryLabel(unit.category)} · {unit.plate_number}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => openBlockModal(unit.id, today)}
                                                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                                >
                                                    <BanIcon className="size-3.5 text-slate-500" />
                                                    Blokir
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => openManualFromCell(unit.id, today)}
                                                    className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700"
                                                >
                                                    <PlusIcon className="size-3.5" />
                                                    Booking
                                                </button>
                                            </div>
                                        </div>

                                        {unitBookings.length === 0 && unitBlocks.length === 0 ? (
                                            <p className="px-4 py-4 text-xs text-slate-500">
                                                Tidak ada jadwal booking atau blokir pada bulan ini.
                                            </p>
                                        ) : (
                                            <div className="divide-y divide-slate-100">
                                                {unitBookings.map((b) => {
                                                    const meta = STATUS_META[b.status];
                                                    return (
                                                        <Link
                                                            key={b.code}
                                                            href={`/admin/bookings/${encodeURIComponent(b.code)}`}
                                                            className="flex min-h-11 items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50"
                                                        >
                                                            <div className="min-w-0">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <span className="font-mono text-xs font-bold text-slate-900">
                                                                        {b.code}
                                                                    </span>
                                                                    <span
                                                                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.classes}`}
                                                                    >
                                                                        <span
                                                                            className={`size-1.5 rounded-full ${meta.dotClasses}`}
                                                                        />
                                                                        {meta.shortLabel}
                                                                    </span>
                                                                </div>
                                                                <p className="mt-1 truncate text-xs font-semibold text-slate-800">
                                                                    {b.customer_name}
                                                                </p>
                                                                <p className="text-[11px] text-slate-500">
                                                                    {formatDateRangeID(b.start_on, b.end_on)} ·{' '}
                                                                    {b.pickup_time}–{b.return_time} WIB
                                                                </p>
                                                            </div>
                                                            <ChevronRightIcon className="size-4 shrink-0 text-slate-400" />
                                                        </Link>
                                                    );
                                                })}
                                                {unitBlocks.map((bl) => (
                                                    <button
                                                        key={`block-list-${bl.id}`}
                                                        type="button"
                                                        onClick={() =>
                                                            setSelectedBlock({ block: bl, unitName: unit.name })
                                                        }
                                                        className="bg-hatched-grey flex min-h-11 w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-100"
                                                    >
                                                        <div className="min-w-0">
                                                            <p className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                                                                <BanIcon className="size-3.5 shrink-0 text-slate-500" />
                                                                <span className="truncate">
                                                                    Servis/Blokir: {bl.reason}
                                                                </span>
                                                            </p>
                                                            <p className="mt-0.5 text-[11px] text-slate-600">
                                                                {formatDateRangeID(bl.start_on, bl.end_on)}
                                                            </p>
                                                        </div>
                                                        <ChevronRightIcon className="size-4 shrink-0 text-slate-400" />
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </section>
                                );
                            })}
                        </div>
                    )}

                    <div
                        className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs ${
                            mobileView === 'list' ? 'hidden lg:block' : 'block'
                        }`}
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3.5 py-2 text-[11px] text-slate-600 lg:hidden">
                            <span>Geser tabel ke samping untuk melihat tanggal lain →</span>
                            {month === currentMonthWIB() && (
                                <button
                                    type="button"
                                    onClick={scrollToToday}
                                    className="inline-flex min-h-11 items-center rounded-xl border border-emerald-200 bg-emerald-50 px-3 font-semibold text-emerald-800 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                >
                                    Ke Hari Ini
                                </button>
                            )}
                        </div>
                        <div ref={ganttScrollRef} className="overflow-x-auto">
                            <div className="min-w-[1020px] [--unit-col:132px] sm:[--unit-col:200px]">
                                <div
                                    className="grid border-b border-slate-200 bg-slate-50"
                                    style={{
                                        gridTemplateColumns: `var(--unit-col) repeat(${days.length}, minmax(30px, 1fr))`,
                                    }}
                                >
                                    <div className="sticky left-0 z-10 flex items-center border-r border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-700 sm:px-3.5">
                                        Unit ({calendar.units.length})
                                    </div>
                                    {days.map((d) => {
                                        const isToday = d.iso === today;
                                        return (
                                            <div
                                                key={d.iso}
                                                data-gantt-today={isToday ? 'true' : undefined}
                                                className={`flex flex-col items-center justify-center border-r border-slate-200/70 py-1.5 text-center last:border-r-0 ${
                                                    isToday
                                                        ? 'bg-emerald-50 text-emerald-800'
                                                        : d.isWeekend
                                                          ? 'bg-slate-100/70 text-slate-600'
                                                          : 'text-slate-600'
                                                }`}
                                            >
                                                <span className="text-[10px] font-medium uppercase">
                                                    {d.weekdayShort}
                                                </span>
                                                <span
                                                    className={`mt-0.5 flex size-6 items-center justify-center rounded-full text-xs font-bold ${
                                                        isToday ? 'bg-emerald-600 text-white' : ''
                                                    }`}
                                                >
                                                    {d.day}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="divide-y divide-slate-200">
                                    {calendar.units.map((unit) => {
                                        const unitBookings = calendar.bookings.filter((b) => b.unit_id === unit.id);
                                        const unitBlocks = calendar.blocks.filter((bl) => bl.unit_id === unit.id);
                                        const { items, laneCount } = positionUnitItems(
                                            unitBookings,
                                            unitBlocks,
                                            monthStart,
                                            monthEnd,
                                            dayIndexMap,
                                            days.length,
                                        );
                                        const rowHeight = Math.max(60, laneCount * 34 + 14);

                                        return (
                                            <div
                                                key={unit.id}
                                                className="grid"
                                                style={{
                                                    gridTemplateColumns: `var(--unit-col) 1fr`,
                                                    minHeight: `${rowHeight}px`,
                                                }}
                                            >
                                                <div className="sticky left-0 z-10 flex items-center gap-2.5 border-r border-slate-200 bg-white px-2.5 py-2 sm:px-3">
                                                    <div className="hidden sm:block">
                                                        <UnitPlaceholder
                                                            category={unit.category}
                                                            name={unit.name}
                                                            size="sm"
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="truncate text-xs font-bold text-slate-900">
                                                            {unit.name}
                                                        </p>
                                                        <p className="truncate text-[10px] text-slate-500">
                                                            {categoryLabel(unit.category)} · {unit.plate_number}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="relative">
                                                    <div
                                                        className="grid h-full"
                                                        style={{
                                                            gridTemplateColumns: `repeat(${days.length}, minmax(30px, 1fr))`,
                                                        }}
                                                    >
                                                        {days.map((d) => {
                                                            const isToday = d.iso === today;
                                                            const isPast = d.iso < today;
                                                            return (
                                                                <button
                                                                    key={d.iso}
                                                                    type="button"
                                                                    disabled={isPast}
                                                                    onClick={() =>
                                                                        setCellChoice({
                                                                            unitId: unit.id,
                                                                            unitName: unit.name,
                                                                            date: d.iso,
                                                                        })
                                                                    }
                                                                    aria-label={
                                                                        isPast
                                                                            ? `${unit.name} pada ${formatDateID(d.iso)}`
                                                                            : `Booking atau blokir ${unit.name} pada ${formatDateID(d.iso)}`
                                                                    }
                                                                    title={
                                                                        isPast
                                                                            ? `${unit.name} · ${d.iso}`
                                                                            : `Klik untuk booking manual / blokir ${unit.name} pada ${formatDateID(d.iso)}`
                                                                    }
                                                                    className={`h-full border-r border-slate-100 text-left transition last:border-r-0 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                                                                        isToday
                                                                            ? 'bg-emerald-50/40 hover:bg-emerald-100/60'
                                                                            : d.isWeekend
                                                                              ? 'bg-slate-50/70 hover:bg-slate-100/80'
                                                                              : 'hover:bg-emerald-50/50'
                                                                    } ${isPast ? 'cursor-default' : 'cursor-pointer'}`}
                                                                />
                                                            );
                                                        })}
                                                    </div>

                                                    {items.map((item) => {
                                                        const leftPct = (item.startCol / days.length) * 100;
                                                        const widthPct =
                                                            ((item.endCol - item.startCol + 1) / days.length) * 100;
                                                        const topPx = 7 + item.lane * 34;

                                                        if (item.kind === 'block') {
                                                            return (
                                                                <button
                                                                    key={`block-${item.block.id}`}
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setSelectedBlock({
                                                                            block: item.block,
                                                                            unitName: unit.name,
                                                                        })
                                                                    }
                                                                    style={{
                                                                        left: `calc(${leftPct}% + 2px)`,
                                                                        width: `calc(${widthPct}% - 4px)`,
                                                                        top: `${topPx}px`,
                                                                    }}
                                                                    title={`Servis/Blokir: ${item.block.reason} (${formatDateRangeID(item.block.start_on, item.block.end_on)})`}
                                                                    className="bg-hatched-grey absolute z-[5] flex h-7 items-center gap-1 overflow-hidden rounded-md border border-slate-300 px-2 text-left text-[11px] font-semibold text-slate-700 shadow-2xs transition hover:border-slate-400 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-slate-700"
                                                                >
                                                                    <BanIcon className="size-3 shrink-0 text-slate-500" />
                                                                    <span className="truncate">
                                                                        Servis/Blokir: {item.block.reason}
                                                                    </span>
                                                                </button>
                                                            );
                                                        }

                                                        const b = item.booking;
                                                        const meta = STATUS_META[b.status];

                                                        return (
                                                            <button
                                                                key={`booking-${b.code}`}
                                                                type="button"
                                                                onClick={() =>
                                                                    router.visit(
                                                                        `/admin/bookings/${encodeURIComponent(b.code)}`,
                                                                    )
                                                                }
                                                                style={{
                                                                    left: `calc(${leftPct}% + 2px)`,
                                                                    width: `calc(${widthPct}% - 4px)`,
                                                                    top: `${topPx}px`,
                                                                }}
                                                                title={`${b.code} · ${b.customer_name} (${meta.label}) · ${formatRupiah(b.total_price)}`}
                                                                className={`absolute z-[5] flex h-7 items-center gap-1.5 overflow-hidden border px-2 text-left text-[11px] font-semibold shadow-2xs transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-emerald-700 ${meta.barClasses} ${
                                                                    item.clippedLeft ? 'rounded-l-none' : 'rounded-l-md'
                                                                } ${item.clippedRight ? 'rounded-r-none' : 'rounded-r-md'}`}
                                                            >
                                                                <span
                                                                    className={`size-1.5 shrink-0 rounded-full ${meta.dotClasses}`}
                                                                />
                                                                <span className="truncate">
                                                                    {b.customer_name} · {b.code}
                                                                </span>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>
                </>
            )}

            <Modal
                open={Boolean(cellChoice)}
                onClose={() => setCellChoice(null)}
                title={cellChoice ? cellChoice.unitName : 'Pilih Aksi'}
                subtitle={cellChoice ? `Tanggal ${formatDateID(cellChoice.date)}` : undefined}
                maxWidth="max-w-sm"
            >
                {cellChoice && (
                    <div className="space-y-2.5">
                        <button
                            type="button"
                            onClick={() => openManualFromCell(cellChoice.unitId, cellChoice.date)}
                            className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-left transition hover:bg-emerald-100"
                        >
                            <PlusIcon className="size-5 shrink-0 text-emerald-700" />
                            <div>
                                <p className="text-sm font-bold text-emerald-950">Booking Manual</p>
                                <p className="text-xs text-emerald-800">Catat sewa walk-in atau dari WhatsApp</p>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => openBlockModal(cellChoice.unitId, cellChoice.date)}
                            className="flex min-h-12 w-full items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-left transition hover:bg-slate-100"
                        >
                            <BanIcon className="size-5 shrink-0 text-slate-700" />
                            <div>
                                <p className="text-sm font-bold text-slate-900">Blokir Tanggal</p>
                                <p className="text-xs text-slate-600">Tandai servis, maintenance, atau unit off</p>
                            </div>
                        </button>
                    </div>
                )}
            </Modal>

            <ManualBookingModal
                open={manualModalOpen}
                onClose={() => setManualModalOpen(false)}
                prefillUnitId={manualPrefill.unitId}
                prefillStartOn={manualPrefill.startOn}
                prefillEndOn={manualPrefill.startOn}
                onCreated={() => {
                    void fetchCalendar(month, { silent: true });
                    void refreshCounts();
                }}
            />

            <Modal
                open={blockModalOpen}
                onClose={() => !blockSubmitting && setBlockModalOpen(false)}
                title="Blokir Tanggal Unit"
                subtitle="Unit yang diblokir tidak dapat dipesan pelanggan pada tanggal tersebut"
                maxWidth="max-w-md"
                variant="sheet"
                disableClose={blockSubmitting}
                footer={
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setBlockModalOpen(false)}
                            disabled={blockSubmitting}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:flex-none"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="block-create-form"
                            disabled={blockSubmitting}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-slate-900 px-5 text-xs font-bold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 sm:flex-none"
                        >
                            {blockSubmitting ? 'Menyimpan...' : 'Simpan Blokir'}
                        </button>
                    </div>
                }
            >
                <form id="block-create-form" onSubmit={(e) => void handleCreateBlock(e)} className="space-y-4">
                    {blockError && (
                        <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                        >
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                            <span>{blockError}</span>
                        </div>
                    )}

                    <div>
                        <label htmlFor="block-unit" className="block text-xs font-semibold text-slate-700">
                            Unit <span className="text-rose-600">*</span>
                        </label>
                        <select
                            id="block-unit"
                            value={blockUnitId}
                            onChange={(e) => setBlockUnitId(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        >
                            <option value="">-- Pilih unit --</option>
                            {calendar?.units.map((u) => (
                                <option key={u.id} value={u.id}>
                                    {u.name} ({u.plate_number})
                                </option>
                            ))}
                        </select>
                        <FieldError errors={blockFieldErrors.unit_id} />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="block-start" className="block text-xs font-semibold text-slate-700">
                                Tanggal Mulai
                            </label>
                            <input
                                id="block-start"
                                type="date"
                                value={blockStartOn}
                                onChange={(e) => {
                                    const next = e.target.value;
                                    setBlockStartOn(next);
                                    if (next && blockEndOn < next) {
                                        setBlockEndOn(next);
                                    }
                                }}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={blockFieldErrors.start_on} />
                        </div>
                        <div>
                            <label htmlFor="block-end" className="block text-xs font-semibold text-slate-700">
                                Tanggal Selesai
                            </label>
                            <input
                                id="block-end"
                                type="date"
                                min={blockStartOn}
                                value={blockEndOn}
                                onChange={(e) => setBlockEndOn(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={blockFieldErrors.end_on} />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="block-reason" className="block text-xs font-semibold text-slate-700">
                            Alasan Blokir <span className="text-rose-600">*</span>
                        </label>
                        <input
                            id="block-reason"
                            type="text"
                            required
                            value={blockReason}
                            onChange={(e) => setBlockReason(e.target.value)}
                            placeholder="Contoh: Servis rutin 10.000 km"
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={blockFieldErrors.reason} />
                    </div>
                </form>
            </Modal>

            <Modal
                open={Boolean(selectedBlock)}
                onClose={() => !deletingBlock && setSelectedBlock(null)}
                title="Detail Blokir Jadwal"
                subtitle={selectedBlock?.unitName}
                maxWidth="max-w-sm"
                disableClose={deletingBlock}
                footer={
                    selectedBlock ? (
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedBlock(null)}
                                disabled={deletingBlock}
                                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 sm:flex-none"
                            >
                                Tutup
                            </button>
                            <button
                                type="button"
                                onClick={() => void handleDeleteBlock()}
                                disabled={deletingBlock}
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60 sm:flex-none"
                            >
                                <TrashIcon className="size-4" />
                                {deletingBlock ? 'Menghapus...' : 'Hapus Blokir'}
                            </button>
                        </div>
                    ) : undefined
                }
            >
                {selectedBlock && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs">
                        <p className="text-slate-500">Rentang Tanggal</p>
                        <p className="mt-0.5 font-bold text-slate-900">
                            {formatDateRangeID(selectedBlock.block.start_on, selectedBlock.block.end_on)}
                        </p>
                        <p className="mt-2.5 text-slate-500">Alasan</p>
                        <p className="mt-0.5 font-medium text-slate-900">{selectedBlock.block.reason}</p>
                    </div>
                )}
            </Modal>
        </AdminLayout>
    );
}
