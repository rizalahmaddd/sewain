import { useEffect, useMemo, useState } from 'react';
import { apiRequest } from '@/lib/api';
import { addDaysISO, currentMonthWIB, formatMonthLabelID, getMonthDays, shiftMonthISO, todayWIB } from '@/lib/format';
import type { UnitCalendarRange, UnitCalendarResponse } from '@/types';
import { ChevronLeftIcon, ChevronRightIcon } from './Icons';
import { SkeletonBlock } from './Ui';

interface UnitMiniCalendarProps {
    unitId: number;
    startOn: string;
    endOn: string;
    refreshKey?: number;
    onConflictChange?: (hasConflict: boolean) => void;
    onSelectDate?: (iso: string) => void;
}

const WEEKDAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

function isDateInRanges(iso: string, ranges: UnitCalendarRange[]): boolean {
    for (const r of ranges) {
        if (iso >= r.start_on && iso <= r.end_on) {
            return true;
        }
    }
    return false;
}

function rangesOverlap(startOn: string, endOn: string, ranges: UnitCalendarRange[]): boolean {
    if (!startOn || !endOn || endOn < startOn) {
        return false;
    }
    for (const r of ranges) {
        if (startOn <= r.end_on && endOn >= r.start_on) {
            return true;
        }
    }
    return false;
}

export function UnitMiniCalendar({
    unitId,
    startOn,
    endOn,
    refreshKey = 0,
    onConflictChange,
    onSelectDate,
}: UnitMiniCalendarProps) {
    const today = useMemo(() => todayWIB(), []);
    const maxDate = useMemo(() => addDaysISO(today, 90), [today]);
    const minMonth = useMemo(() => currentMonthWIB(), []);
    const maxMonth = useMemo(() => maxDate.slice(0, 7), [maxDate]);

    const [displayMonth, setDisplayMonth] = useState(() => {
        const startMonth = startOn ? startOn.slice(0, 7) : minMonth;
        if (startMonth >= minMonth && startMonth <= maxMonth) {
            return startMonth;
        }
        return minMonth;
    });

    const [unavailable, setUnavailable] = useState<UnitCalendarRange[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError(null);

        void apiRequest<UnitCalendarResponse>(
            `/api/units/${unitId}/calendar?from=${encodeURIComponent(today)}&to=${encodeURIComponent(maxDate)}`,
            { signal: controller.signal },
        )
            .then((data) => {
                setUnavailable(data.unavailable ?? []);
            })
            .catch((err: unknown) => {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                setError('Gagal memuat kalender unit. Coba buka ulang unit ini.');
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [unitId, today, maxDate, refreshKey]);

    const hasConflict = useMemo(() => rangesOverlap(startOn, endOn, unavailable), [startOn, endOn, unavailable]);

    useEffect(() => {
        onConflictChange?.(hasConflict);
    }, [hasConflict, onConflictChange]);

    const days = useMemo(() => getMonthDays(displayMonth), [displayMonth]);
    const leadingBlanks = days.length > 0 ? days[0].weekdayIndex : 0;

    const canPrev = displayMonth > minMonth;
    const canNext = displayMonth < maxMonth;

    return (
        <div className="rounded-2xl border border-[#DDD8CE] bg-[#F7F5F0] p-4">
            <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <p className="font-display text-sm font-bold text-[#1C2420]">Kalender Ketersediaan</p>
                    <p className="text-xs text-[#525E57]">
                        {onSelectDate ? 'Ketuk tanggal kosong untuk ubah rentang (90 hari)' : '90 hari ke depan (WIB)'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => canPrev && setDisplayMonth((m) => shiftMonthISO(m, -1))}
                        disabled={!canPrev}
                        aria-label="Bulan sebelumnya"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#948D7E] bg-white text-[#1C2420] transition hover:bg-[#EAE6DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:opacity-40"
                    >
                        <ChevronLeftIcon className="size-4" />
                    </button>
                    <span className="flex-1 text-center text-xs font-bold text-[#1C2420] sm:min-w-28 sm:flex-initial">
                        {formatMonthLabelID(displayMonth)}
                    </span>
                    <button
                        type="button"
                        onClick={() => canNext && setDisplayMonth((m) => shiftMonthISO(m, 1))}
                        disabled={!canNext}
                        aria-label="Bulan berikutnya"
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-[#948D7E] bg-white text-[#1C2420] transition hover:bg-[#EAE6DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:opacity-40"
                    >
                        <ChevronRightIcon className="size-4" />
                    </button>
                </div>
            </div>

            {loading ? (
                <div aria-busy="true" aria-label="Memuat kalender unit" className="grid grid-cols-7 gap-1.5">
                    {Array.from({ length: 28 }).map((_, idx) => (
                        <SkeletonBlock key={idx} className="h-11 w-full bg-[#EAE6DC]" />
                    ))}
                </div>
            ) : error ? (
                <p role="alert" className="py-4 text-center text-xs font-semibold text-rose-800">
                    {error}
                </p>
            ) : (
                <>
                    <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-[#525E57]">
                        {WEEKDAYS.map((w) => (
                            <div key={w} className="py-1">
                                {w}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
                        {Array.from({ length: leadingBlanks }).map((_, idx) => (
                            <div key={`blank-${idx}`} />
                        ))}
                        {days.map((d) => {
                            const isPast = d.iso < today;
                            const isBeyond = d.iso > maxDate;
                            const isBooked = isDateInRanges(d.iso, unavailable);
                            const isSelected = Boolean(startOn && endOn && d.iso >= startOn && d.iso <= endOn);
                            const isSelectable = Boolean(onSelectDate && !isPast && !isBeyond && !isBooked);

                            let cellClass =
                                'bg-white text-[#1C2420] border-[#948D7E]/70 hover:border-[#1B543E] hover:bg-[#E7F2EC]';
                            if (isPast || isBeyond) {
                                cellClass = 'bg-transparent text-[#525E57]/55 border-transparent';
                            } else if (isBooked && isSelected) {
                                cellClass = 'bg-rose-100 text-rose-900 border-rose-600 line-through font-bold';
                            } else if (isBooked) {
                                cellClass = 'bg-[#EAE6DC] text-[#525E57] border-[#D0CAC0] line-through';
                            } else if (isSelected) {
                                cellClass = 'bg-[#1B543E] text-white border-[#143D2D] font-bold';
                            }

                            const titleText = isBooked
                                ? `${d.iso}: Tidak tersedia`
                                : isSelected
                                  ? `${d.iso}: Tanggal dipilih`
                                  : d.iso;

                            if (isSelectable) {
                                return (
                                    <button
                                        key={d.iso}
                                        type="button"
                                        title={titleText}
                                        aria-label={titleText}
                                        aria-pressed={isSelected}
                                        onClick={() => onSelectDate?.(d.iso)}
                                        className={`flex h-11 items-center justify-center rounded-lg border font-mono text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] ${cellClass}`}
                                    >
                                        {d.day}
                                    </button>
                                );
                            }

                            return (
                                <div
                                    key={d.iso}
                                    title={titleText}
                                    className={`flex h-11 items-center justify-center rounded-lg border font-mono text-xs ${cellClass}`}
                                >
                                    {d.day}
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-medium text-[#525E57]">
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded-xs border border-[#948D7E] bg-white" />
                    Tersedia
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded-xs border border-[#948D7E] bg-[#EAE6DC]" />
                    Terbooking
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="size-3 rounded-xs bg-[#1B543E]" />
                    Dipilih
                </span>
            </div>

            {hasConflict && (
                <p
                    role="alert"
                    className="mt-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900"
                >
                    Sebagian tanggal sudah terbooking. Silakan geser tanggal sewa.
                </p>
            )}
        </div>
    );
}
