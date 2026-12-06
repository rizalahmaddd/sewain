import { Head, Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DEFAULT_EXPENSE_CATEGORIES, ExpenseCategoryBadge, getExpenseCategoryMeta } from '@/components/ExpenseCategory';
import {
    AlertCircleIcon,
    BanknoteIcon,
    CalendarIcon,
    CameraIcon,
    CarIcon,
    ChevronLeftIcon,
    ChevronRightIcon,
    CloseIcon,
    EditIcon,
    ExternalLinkIcon,
    PlusIcon,
    RefreshIcon,
    SearchIcon,
    TrashIcon,
} from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { toast } from '@/components/Toast';
import { EmptyState, ErrorState, FieldError, SkeletonBlock } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import {
    addDaysISO,
    formatDateID,
    formatDateWithDayID,
    formatRupiah,
    formatThousandsID,
    getLastDayOfMonthISO,
    parseThousandsDigits,
    shiftMonthISO,
    todayWIB,
} from '@/lib/format';
import type { AdminUnit, Expense, ExpenseCategory, ExpensesResponse, SharedPageProps } from '@/types';

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

interface DatePreset {
    id: string;
    label: string;
    getRange: (today: string) => { from: string; to: string };
}

const DATE_PRESETS: DatePreset[] = [
    {
        id: 'all',
        label: 'Semua Waktu',
        getRange: () => ({ from: '', to: '' }),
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
        id: '7d',
        label: '7 hari',
        getRange: (today) => ({ from: addDaysISO(today, -6), to: today }),
    },
    {
        id: '30d',
        label: '30 hari',
        getRange: (today) => ({ from: addDaysISO(today, -29), to: today }),
    },
    {
        id: 'this_year',
        label: 'Tahun ini',
        getRange: (today) => ({ from: `${today.slice(0, 4)}-01-01`, to: today }),
    },
];

export default function AdminExpenses() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user } = useAdmin();
    const isOwner = user?.role === 'owner';

    const today = useMemo(() => todayWIB(), []);
    const yesterday = useMemo(() => addDaysISO(today, -1), [today]);

    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [categoryFilter, setCategoryFilter] = useState<'' | ExpenseCategory>('');
    const [unitFilter, setUnitFilter] = useState('');
    const [searchInput, setSearchInput] = useState('');
    const [debouncedQ, setDebouncedQ] = useState('');
    const [page, setPage] = useState(1);
    const [showFilters, setShowFilters] = useState(false);

    const [units, setUnits] = useState<AdminUnit[]>([]);
    const advancedFilterCount = [searchInput.trim(), unitFilter].filter(Boolean).length;
    const [data, setData] = useState<ExpensesResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
    const [spentOn, setSpentOn] = useState(today);
    const [category, setCategory] = useState<ExpenseCategory>('servis');
    const [unitId, setUnitId] = useState('');
    const [amountDigits, setAmountDigits] = useState('');
    const [description, setDescription] = useState('');
    const [receiptFile, setReceiptFile] = useState<File | null>(null);
    const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | null>(null);
    const [removeReceipt, setRemoveReceipt] = useState(false);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            setDebouncedQ(searchInput.trim());
            setPage(1);
        }, 300);
        return () => window.clearTimeout(timer);
    }, [searchInput]);

    useEffect(() => {
        const controller = new AbortController();
        apiRequest<{ units: AdminUnit[] }>('/api/admin/units', { auth: true, signal: controller.signal })
            .then((res) => setUnits(res.units ?? []))
            .catch(() => {
                // Keep unit selector optional if units fail to load.
            });
        return () => controller.abort();
    }, []);

    useEffect(() => {
        return () => {
            if (receiptPreviewUrl) {
                URL.revokeObjectURL(receiptPreviewUrl);
            }
        };
    }, [receiptPreviewUrl]);

    useEffect(() => {
        if (!lightbox) {
            return;
        }
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setLightbox(null);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [lightbox]);

    const rangeError = useMemo(() => {
        if (fromDate && toDate && fromDate > toDate) {
            return 'Tanggal mulai tidak boleh melebihi tanggal akhir.';
        }
        return null;
    }, [fromDate, toDate]);

    const fetchExpenses = useCallback(
        async (signal?: AbortSignal) => {
            if (rangeError) {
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
                if (categoryFilter) {
                    params.set('category', categoryFilter);
                }
                if (unitFilter) {
                    params.set('unit_id', unitFilter);
                }
                if (debouncedQ) {
                    params.set('q', debouncedQ);
                }
                params.set('page', String(page));

                const res = await apiRequest<ExpensesResponse>(`/api/admin/expenses?${params.toString()}`, {
                    auth: true,
                    signal,
                });
                setData(res);
                setError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat daftar pengeluaran.';
                setError(message);
            } finally {
                if (!signal?.aborted) {
                    setLoading(false);
                }
            }
        },
        [fromDate, toDate, categoryFilter, unitFilter, debouncedQ, page, rangeError],
    );

    useEffect(() => {
        const controller = new AbortController();
        void fetchExpenses(controller.signal);
        return () => controller.abort();
    }, [fetchExpenses]);

    const categories = data?.categories?.length ? data.categories : DEFAULT_EXPENSE_CATEGORIES;
    const paginated = data?.expenses ?? null;
    const items = useMemo(() => paginated?.data ?? [], [paginated]);
    const hasActiveFilters = Boolean(fromDate || toDate || categoryFilter || unitFilter || debouncedQ);

    const activePresetId = useMemo(() => {
        for (const preset of DATE_PRESETS) {
            const range = preset.getRange(today);
            if (range.from === fromDate && range.to === toDate) {
                return preset.id;
            }
        }
        return null;
    }, [fromDate, toDate, today]);

    const groupedDays = useMemo(() => {
        const groups: Array<{ date: string; label: string; total: number; items: Expense[] }> = [];
        const byDate = new Map<string, { total: number; items: Expense[] }>();

        for (const item of items) {
            const amountNum = Number(item.amount);
            const validAmount = Number.isFinite(amountNum) ? amountNum : 0;
            const existing = byDate.get(item.spent_on);
            if (existing) {
                existing.items.push(item);
                existing.total += validAmount;
            } else {
                const entry = { total: validAmount, items: [item] };
                byDate.set(item.spent_on, entry);
                let dayLabel = formatDateWithDayID(item.spent_on);
                if (item.spent_on === today) {
                    dayLabel = `Hari Ini · ${dayLabel}`;
                } else if (item.spent_on === yesterday) {
                    dayLabel = `Kemarin · ${dayLabel}`;
                }
                groups.push({ date: item.spent_on, label: dayLabel, total: validAmount, items: entry.items });
            }
        }
        for (const group of groups) {
            const entry = byDate.get(group.date);
            if (entry) {
                group.total = entry.total;
            }
        }
        return groups;
    }, [items, today, yesterday]);

    function resetFilters() {
        setFromDate('');
        setToDate('');
        setCategoryFilter('');
        setUnitFilter('');
        setSearchInput('');
        setDebouncedQ('');
        setPage(1);
    }

    function clearReceiptSelection() {
        if (receiptPreviewUrl) {
            URL.revokeObjectURL(receiptPreviewUrl);
            setReceiptPreviewUrl(null);
        }
        setReceiptFile(null);
    }

    function openAddModal() {
        setEditingExpense(null);
        setSpentOn(today);
        setCategory(categoryFilter || 'servis');
        setUnitId(unitFilter || '');
        setAmountDigits('');
        setDescription('');
        clearReceiptSelection();
        setRemoveReceipt(false);
        setFormError(null);
        setFieldErrors({});
        setModalOpen(true);
    }

    function openEditModal(expense: Expense) {
        if (!isOwner) {
            return;
        }
        setEditingExpense(expense);
        setSpentOn(expense.spent_on);
        setCategory(expense.category);
        setUnitId(expense.unit_id ? String(expense.unit_id) : '');
        const roundedAmount = Math.round(Number(expense.amount));
        setAmountDigits(Number.isFinite(roundedAmount) && roundedAmount > 0 ? String(roundedAmount) : '');
        setDescription(expense.description);
        clearReceiptSelection();
        setRemoveReceipt(false);
        setFormError(null);
        setFieldErrors({});
        setModalOpen(true);
    }

    function handleReceiptChange(file: File | null) {
        if (!file) {
            clearReceiptSelection();
            return;
        }
        if (file.size > MAX_RECEIPT_BYTES) {
            setFieldErrors((prev) => ({
                ...prev,
                receipt: ['Ukuran gambar struk maksimal 5 MB.'],
            }));
            toast.error('Ukuran gambar struk maksimal 5 MB.');
            return;
        }
        setFieldErrors((prev) => {
            if (!prev.receipt) {
                return prev;
            }
            const next = { ...prev };
            delete next.receipt;
            return next;
        });
        clearReceiptSelection();
        setReceiptFile(file);
        setReceiptPreviewUrl(URL.createObjectURL(file));
        setRemoveReceipt(false);
    }

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (saving) {
            return;
        }
        setFormError(null);
        setFieldErrors({});

        const amountValue = Number(amountDigits);
        if (!amountDigits || !Number.isFinite(amountValue) || amountValue < 1) {
            setFieldErrors({ amount: ['Nominal pengeluaran minimal Rp 1.'] });
            return;
        }

        const fd = new FormData();
        fd.append('spent_on', spentOn);
        fd.append('category', category);
        if (unitId) {
            fd.append('unit_id', unitId);
        }
        fd.append('amount', amountDigits);
        fd.append('description', description.trim());
        if (receiptFile) {
            fd.append('receipt', receiptFile);
        } else if (editingExpense && removeReceipt) {
            fd.append('remove_receipt', '1');
        }

        setSaving(true);
        try {
            if (editingExpense) {
                await apiRequest<{ expense: Expense }>(`/api/admin/expenses/${editingExpense.id}`, {
                    method: 'POST',
                    formData: fd,
                    auth: true,
                });
                toast.success('Pengeluaran berhasil diperbarui.');
            } else {
                await apiRequest<{ expense: Expense }>('/api/admin/expenses', {
                    method: 'POST',
                    formData: fd,
                    auth: true,
                });
                toast.success('Pengeluaran berhasil dicatat.');
            }
            setModalOpen(false);
            clearReceiptSelection();
            void fetchExpenses();
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setFieldErrors(err.fieldErrors);
                    setFormError(err.message);
                } else {
                    setFormError(err.message);
                    toast.error(err.message);
                }
            } else {
                setFormError('Gagal menyimpan data pengeluaran.');
                toast.error('Gagal menyimpan data pengeluaran.');
            }
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete() {
        if (!deleteTarget || deleting || !isOwner) {
            return;
        }
        setDeleting(true);
        try {
            await apiRequest(`/api/admin/expenses/${deleteTarget.id}`, {
                method: 'DELETE',
                auth: true,
            });
            toast.success('Pengeluaran berhasil dihapus.');
            setDeleteTarget(null);
            void fetchExpenses();
        } catch (err: unknown) {
            const message = err instanceof ApiRequestError ? err.message : 'Gagal menghapus pengeluaran.';
            toast.error(message);
        } finally {
            setDeleting(false);
        }
    }

    return (
        <AdminLayout
            title="Pengeluaran"
            subtitle="Catat dan pantau biaya operasional armada serta kantor"
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => void fetchExpenses()}
                            disabled={Boolean(rangeError) || loading}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50"
                        >
                            <RefreshIcon className="size-3.5 text-slate-500" />
                            Refresh
                        </button>
                        {isOwner && (
                            <Link
                                href="/admin/finance"
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                            >
                                Laporan Keuangan
                                <ChevronRightIcon className="size-3.5 text-slate-400" />
                            </Link>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={openAddModal}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <PlusIcon className="size-4" />
                        Catat Pengeluaran
                    </button>
                </div>
            }
        >
            <Head title={`Pengeluaran | ${shopName}`} />

            <section className="mb-5 flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:p-5">
                <div className="flex items-center gap-3.5">
                    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                        <BanknoteIcon className="size-5" />
                    </span>
                    <div>
                        <p className="text-xs font-medium text-slate-500">
                            Total Pengeluaran {hasActiveFilters ? '(Sesuai Filter)' : ''}
                        </p>
                        <p className="mt-0.5 text-2xl font-extrabold text-slate-900">
                            {data ? formatRupiah(data.total_amount) : 'Rp —'}
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 sm:text-right">
                    {paginated && (
                        <span className="rounded-xl bg-slate-50 px-3 py-1.5 font-semibold text-slate-700">
                            {paginated.total} transaksi
                        </span>
                    )}
                    {fromDate || toDate ? (
                        <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-50 px-3 py-1.5 font-medium text-slate-600">
                            <CalendarIcon className="size-3.5 text-slate-400" />
                            {fromDate ? formatDateID(fromDate) : 'Awal'} – {toDate ? formatDateID(toDate) : 'Sekarang'}
                        </span>
                    ) : null}
                </div>
            </section>

            <div
                className="-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1"
                role="tablist"
                aria-label="Filter kategori pengeluaran"
            >
                <button
                    type="button"
                    role="tab"
                    aria-selected={categoryFilter === ''}
                    onClick={() => {
                        setCategoryFilter('');
                        setPage(1);
                    }}
                    className={`inline-flex min-h-11 shrink-0 items-center rounded-xl border px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                        categoryFilter === ''
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    Semua Kategori
                </button>
                {categories.map((cat) => {
                    const meta = getExpenseCategoryMeta(cat);
                    const active = categoryFilter === cat;
                    return (
                        <button
                            key={cat}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                                setCategoryFilter(cat);
                                setPage(1);
                            }}
                            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                active
                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            {meta.icon('size-3.5 shrink-0')}
                            <span>{meta.label}</span>
                        </button>
                    );
                })}
            </div>

            <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2" role="group" aria-label="Preset periode">
                    {DATE_PRESETS.map((preset) => {
                        const active = activePresetId === preset.id;
                        return (
                            <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                    const next = preset.getRange(today);
                                    setFromDate(next.from);
                                    setToDate(next.to);
                                    setPage(1);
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

                <button
                    type="button"
                    onClick={() => setShowFilters((open) => !open)}
                    aria-expanded={showFilters}
                    aria-controls="expense-filters"
                    className="mt-2 inline-flex min-h-11 w-full items-center justify-between rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:hidden"
                >
                    <span className="inline-flex items-center gap-2">
                        <SearchIcon className="size-4 text-slate-500" />
                        Cari &amp; filter lanjutan
                        {advancedFilterCount > 0 && (
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] text-white">
                                {advancedFilterCount}
                            </span>
                        )}
                    </span>
                    <span className="text-xs text-slate-500">{showFilters ? 'Tutup' : 'Buka'}</span>
                </button>

                <div
                    id="expense-filters"
                    className={`${showFilters ? 'grid' : 'hidden'} mt-3 grid-cols-1 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid lg:grid-cols-12 lg:items-end`}
                >
                    <div className="sm:col-span-2 lg:col-span-4">
                        <label htmlFor="expense-search" className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Cari Keterangan
                        </label>
                        <div className="relative">
                            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
                            <input
                                id="expense-search"
                                type="search"
                                value={searchInput}
                                onChange={(e) => setSearchInput(e.target.value)}
                                placeholder="Contoh: oli, bensin, sewa ruko..."
                                className="min-h-11 w-full rounded-xl border border-slate-300 pr-3 pl-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                        </div>
                    </div>

                    <div className="lg:col-span-3">
                        <label
                            htmlFor="expense-unit-filter"
                            className="mb-1 block text-[11px] font-semibold text-slate-600"
                        >
                            Unit Kendaraan
                        </label>
                        <select
                            id="expense-unit-filter"
                            value={unitFilter}
                            onChange={(e) => {
                                setUnitFilter(e.target.value);
                                setPage(1);
                            }}
                            className="min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        >
                            <option value="">Semua Unit & Umum</option>
                            {units.map((u) => (
                                <option key={u.id} value={String(u.id)}>
                                    {u.name} ({u.plate_number})
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="lg:col-span-2">
                        <label htmlFor="expense-from" className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Dari Tanggal
                        </label>
                        <input
                            id="expense-from"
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
                        <label htmlFor="expense-to" className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Sampai Tanggal
                        </label>
                        <input
                            id="expense-to"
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
                </div>
            </section>

            {rangeError ? (
                <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs font-medium text-rose-800"
                >
                    <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                    <span>{rangeError}</span>
                </div>
            ) : loading ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <SkeletonBlock key={i} className="h-16 w-full" />
                    ))}
                </div>
            ) : error ? (
                <ErrorState message={error} onRetry={() => void fetchExpenses()} />
            ) : groupedDays.length === 0 ? (
                <EmptyState
                    icon={<BanknoteIcon className="size-6" />}
                    title="Belum ada pengeluaran yang cocok"
                    description={
                        hasActiveFilters
                            ? 'Coba ubah rentang tanggal, kategori, unit, atau kata kunci pencarian Anda.'
                            : 'Catat pengeluaran operasional pertama Anda untuk mulai melacak biaya rental.'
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
                        ) : (
                            <button
                                type="button"
                                onClick={openAddModal}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white hover:bg-emerald-700"
                            >
                                <PlusIcon className="size-4" />
                                Catat Pengeluaran
                            </button>
                        )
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
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 sm:px-5">
                                    <h2 className="text-xs font-bold text-slate-800">{group.label}</h2>
                                    <div className="flex items-center gap-2 text-[11px]">
                                        <span className="text-slate-500">{group.items.length} item</span>
                                        <span className="font-bold text-slate-800">{formatRupiah(group.total)}</span>
                                    </div>
                                </div>

                                <div className="hidden overflow-x-auto lg:block">
                                    <table className="w-full text-left text-xs">
                                        <thead className="border-b border-slate-100 bg-white text-slate-500">
                                            <tr>
                                                <th className="px-5 py-2.5 font-semibold">Kategori</th>
                                                <th className="px-4 py-2.5 font-semibold">Keterangan & Unit</th>
                                                <th className="px-4 py-2.5 font-semibold">Struk</th>
                                                <th className="px-4 py-2.5 text-right font-semibold">Nominal</th>
                                                {isOwner && (
                                                    <th className="px-5 py-2.5 text-right font-semibold">Aksi</th>
                                                )}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {group.items.map((exp) => {
                                                const meta = getExpenseCategoryMeta(exp.category);
                                                return (
                                                    <tr key={exp.id} className="transition hover:bg-slate-50/70">
                                                        <td className="px-5 py-3.5 align-top">
                                                            <ExpenseCategoryBadge category={exp.category} />
                                                        </td>
                                                        <td className="px-4 py-3.5 align-top">
                                                            <p className="font-semibold text-slate-900">
                                                                {exp.description}
                                                            </p>
                                                            {exp.unit ? (
                                                                <p className="mt-1 inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                                                    <CarIcon className="size-3 text-slate-500" />
                                                                    <span>{exp.unit.name}</span>
                                                                    <span className="font-mono text-slate-500">
                                                                        ({exp.unit.plate_number})
                                                                    </span>
                                                                </p>
                                                            ) : (
                                                                <p className="mt-0.5 text-[11px] text-slate-500">
                                                                    Pengeluaran umum
                                                                </p>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3.5 align-top">
                                                            {exp.receipt_url ? (
                                                                <button
                                                                    type="button"
                                                                    onClick={() =>
                                                                        setLightbox({
                                                                            url: exp.receipt_url!,
                                                                            title: `Struk ${meta.label} — ${formatDateID(exp.spent_on)}`,
                                                                        })
                                                                    }
                                                                    aria-label={`Lihat struk ${exp.description}`}
                                                                    className="group overflow-hidden rounded-lg border border-slate-200 bg-slate-50 transition hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                                                >
                                                                    <img
                                                                        src={exp.receipt_url}
                                                                        alt={`Struk ${exp.description}`}
                                                                        loading="lazy"
                                                                        className="h-11 w-14 object-cover transition group-hover:scale-105"
                                                                    />
                                                                </button>
                                                            ) : (
                                                                <span className="text-slate-400">—</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3.5 text-right align-top font-bold text-slate-900">
                                                            {formatRupiah(exp.amount)}
                                                        </td>
                                                        {isOwner && (
                                                            <td className="px-5 py-3.5 text-right align-top">
                                                                <div className="inline-flex items-center gap-1.5">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openEditModal(exp)}
                                                                        aria-label={`Edit pengeluaran ${exp.description}`}
                                                                        className="inline-flex size-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                                                    >
                                                                        <EditIcon className="size-4" />
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setDeleteTarget(exp)}
                                                                        aria-label={`Hapus pengeluaran ${exp.description}`}
                                                                        className="inline-flex size-9 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                                                    >
                                                                        <TrashIcon className="size-4" />
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        )}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                <div className="divide-y divide-slate-100 lg:hidden">
                                    {group.items.map((exp) => {
                                        const meta = getExpenseCategoryMeta(exp.category);
                                        return (
                                            <div key={exp.id} className="p-4">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="flex min-w-0 items-start gap-2.5">
                                                        <span
                                                            className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${meta.iconClasses}`}
                                                        >
                                                            {meta.icon('size-4')}
                                                        </span>
                                                        <div className="min-w-0">
                                                            <p className="text-xs font-bold text-slate-900">
                                                                {meta.label}
                                                            </p>
                                                            <p className="mt-0.5 text-xs leading-relaxed text-slate-700">
                                                                {exp.description}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <span className="shrink-0 text-sm font-extrabold text-slate-900">
                                                        {formatRupiah(exp.amount)}
                                                    </span>
                                                </div>

                                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pl-11">
                                                    {exp.unit ? (
                                                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                                                            <CarIcon className="size-3.5 text-slate-500" />
                                                            <span>{exp.unit.name}</span>
                                                            <span className="font-mono text-slate-500">
                                                                ({exp.unit.plate_number})
                                                            </span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-[11px] text-slate-500">
                                                            Pengeluaran umum
                                                        </span>
                                                    )}

                                                    {exp.receipt_url && (
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setLightbox({
                                                                    url: exp.receipt_url!,
                                                                    title: `Struk ${meta.label} — ${formatDateID(exp.spent_on)}`,
                                                                })
                                                            }
                                                            className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                                        >
                                                            <img
                                                                src={exp.receipt_url}
                                                                alt={`Struk ${exp.description}`}
                                                                loading="lazy"
                                                                className="size-7 rounded object-cover"
                                                            />
                                                            <span>Lihat Struk</span>
                                                        </button>
                                                    )}
                                                </div>

                                                {isOwner && (
                                                    <div className="mt-3 flex items-center gap-2 pl-11">
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditModal(exp)}
                                                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                                        >
                                                            <EditIcon className="size-3.5" />
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteTarget(exp)}
                                                            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                                        >
                                                            <TrashIcon className="size-3.5" />
                                                            Hapus
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        ))}
                    </div>

                    {paginated && paginated.last_page > 1 && (
                        <div className="mt-4 flex flex-col items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs sm:flex-row">
                            <p className="text-slate-500">
                                Menampilkan {paginated.from ?? 0}–{paginated.to ?? 0} dari {paginated.total} pengeluaran
                            </p>
                            <div className="flex items-center gap-1.5">
                                <button
                                    type="button"
                                    disabled={paginated.current_page <= 1}
                                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                                    className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-40"
                                >
                                    <ChevronLeftIcon className="size-4" />
                                    Sebelumnya
                                </button>
                                <span className="px-2 font-semibold text-slate-700">
                                    Hal {paginated.current_page} / {paginated.last_page}
                                </span>
                                <button
                                    type="button"
                                    disabled={paginated.current_page >= paginated.last_page}
                                    onClick={() => setPage((p) => Math.min(paginated.last_page, p + 1))}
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

            <Modal
                open={modalOpen}
                onClose={() => {
                    setModalOpen(false);
                    clearReceiptSelection();
                }}
                title={editingExpense ? 'Edit Pengeluaran' : 'Catat Pengeluaran'}
                subtitle="Lengkapi rincian biaya agar laba bersih tercatat akurat"
                variant="sheet"
                disableClose={saving}
                footer={
                    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                        <button
                            type="button"
                            onClick={() => {
                                setModalOpen(false);
                                clearReceiptSelection();
                            }}
                            disabled={saving}
                            className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="expense-form"
                            disabled={saving}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60 sm:flex-none"
                        >
                            {saving ? 'Menyimpan...' : editingExpense ? 'Simpan Perubahan' : 'Simpan Pengeluaran'}
                        </button>
                    </div>
                }
            >
                <form id="expense-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                    {formError && (
                        <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                        >
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                            <span>{formError}</span>
                        </div>
                    )}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                            <label htmlFor="exp-date" className="block text-xs font-semibold text-slate-700">
                                Tanggal Pengeluaran <span className="text-rose-600">*</span>
                            </label>
                            <input
                                id="exp-date"
                                type="date"
                                required
                                max={today}
                                value={spentOn}
                                onChange={(e) => setSpentOn(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.spent_on} />
                        </div>

                        <div>
                            <label htmlFor="exp-category" className="block text-xs font-semibold text-slate-700">
                                Kategori <span className="text-rose-600">*</span>
                            </label>
                            <select
                                id="exp-category"
                                value={category}
                                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            >
                                {categories.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {getExpenseCategoryMeta(cat).label}
                                    </option>
                                ))}
                            </select>
                            <FieldError errors={fieldErrors.category} />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="exp-amount" className="block text-xs font-semibold text-slate-700">
                            Nominal (Rp) <span className="text-rose-600">*</span>
                        </label>
                        <div className="relative mt-1">
                            <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-xs font-bold text-slate-500">
                                Rp
                            </span>
                            <input
                                id="exp-amount"
                                type="text"
                                inputMode="numeric"
                                required
                                value={formatThousandsID(amountDigits)}
                                onChange={(e) => setAmountDigits(parseThousandsDigits(e.target.value))}
                                placeholder="150.000"
                                className="min-h-11 w-full rounded-xl border border-slate-300 pr-3 pl-10 text-base font-bold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                        </div>
                        <FieldError errors={fieldErrors.amount} />
                    </div>

                    <div>
                        <label htmlFor="exp-unit" className="block text-xs font-semibold text-slate-700">
                            Terkait Unit Kendaraan{' '}
                            <span className="font-normal text-slate-500">(opsional, kosongkan untuk biaya umum)</span>
                        </label>
                        <select
                            id="exp-unit"
                            value={unitId}
                            onChange={(e) => setUnitId(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        >
                            <option value="">Pengeluaran Umum (Tidak terkait unit)</option>
                            {units.map((u) => (
                                <option key={u.id} value={String(u.id)}>
                                    {u.name} ({u.plate_number})
                                </option>
                            ))}
                        </select>
                        <FieldError errors={fieldErrors.unit_id} />
                    </div>

                    <div>
                        <label htmlFor="exp-description" className="block text-xs font-semibold text-slate-700">
                            Keterangan <span className="text-rose-600">*</span>
                        </label>
                        <textarea
                            id="exp-description"
                            rows={3}
                            required
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Contoh: Ganti oli mesin & filter, isi BBM operasional..."
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.description} />
                    </div>

                    <div>
                        <label htmlFor="exp-receipt-input" className="block text-xs font-semibold text-slate-700">
                            Foto Struk / Nota <span className="font-normal text-slate-500">(opsional, maks. 5 MB)</span>
                        </label>

                        <div className="mt-1.5 flex flex-wrap items-center gap-3">
                            <label
                                htmlFor="exp-receipt-input"
                                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-700 hover:border-emerald-500 hover:bg-emerald-50/40"
                            >
                                <CameraIcon className="size-4 text-emerald-600" />
                                <span>
                                    {receiptFile
                                        ? 'Ganti Foto Struk'
                                        : editingExpense?.receipt_url && !removeReceipt
                                          ? 'Ganti Struk Lama'
                                          : 'Ambil / Pilih Foto'}
                                </span>
                                <input
                                    id="exp-receipt-input"
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                        handleReceiptChange(e.target.files?.[0] ?? null);
                                        e.target.value = '';
                                    }}
                                />
                            </label>

                            {receiptPreviewUrl && (
                                <div className="flex items-center gap-2">
                                    <img
                                        src={receiptPreviewUrl}
                                        alt="Pratinjau struk baru"
                                        className="h-14 w-16 rounded-lg border border-slate-200 object-cover"
                                    />
                                    <button
                                        type="button"
                                        onClick={clearReceiptSelection}
                                        className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 lg:min-h-9"
                                    >
                                        Hapus pilihan
                                    </button>
                                </div>
                            )}

                            {!receiptPreviewUrl && editingExpense?.receipt_url && !removeReceipt && (
                                <div className="flex items-center gap-2">
                                    <img
                                        src={editingExpense.receipt_url}
                                        alt="Struk tersimpan"
                                        className="h-14 w-16 rounded-lg border border-slate-200 object-cover"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setRemoveReceipt(true)}
                                        className="inline-flex min-h-11 items-center rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 lg:min-h-9"
                                    >
                                        Hapus Struk
                                    </button>
                                </div>
                            )}

                            {!receiptPreviewUrl && editingExpense?.receipt_url && removeReceipt && (
                                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
                                    <span>Struk lama akan dihapus saat disimpan.</span>
                                    <button
                                        type="button"
                                        onClick={() => setRemoveReceipt(false)}
                                        className="font-bold underline"
                                    >
                                        Batal hapus
                                    </button>
                                </div>
                            )}
                        </div>
                        <FieldError errors={fieldErrors.receipt} />
                    </div>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={() => void handleDelete()}
                title="Hapus Pengeluaran?"
                description={
                    deleteTarget
                        ? `Pengeluaran "${deleteTarget.description}" sebesar ${formatRupiah(deleteTarget.amount)} pada ${formatDateID(deleteTarget.spent_on)} akan dihapus permanen.`
                        : ''
                }
                confirmLabel="Ya, Hapus"
                variant="danger"
                loading={deleting}
            />

            {lightbox && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={lightbox.title}
                    onClick={() => setLightbox(null)}
                    className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/85 p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="relative max-h-[90vh] max-w-4xl overflow-hidden rounded-2xl bg-white p-2 shadow-2xl"
                    >
                        <div className="flex items-center justify-between gap-4 px-3 py-2">
                            <p className="truncate text-xs font-bold text-slate-800">{lightbox.title}</p>
                            <div className="flex items-center gap-1">
                                <a
                                    href={lightbox.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                                >
                                    Tab baru
                                    <ExternalLinkIcon className="size-3.5" />
                                </a>
                                <button
                                    type="button"
                                    onClick={() => setLightbox(null)}
                                    aria-label="Tutup pratinjau struk"
                                    className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                >
                                    <CloseIcon className="size-5" />
                                </button>
                            </div>
                        </div>
                        <img
                            src={lightbox.url}
                            alt={lightbox.title}
                            className="max-h-[78vh] w-auto rounded-xl object-contain"
                        />
                    </div>
                </div>
            )}
        </AdminLayout>
    );
}
