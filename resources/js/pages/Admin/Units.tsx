import { Head, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AlertCircleIcon, CameraIcon, CarIcon, EditIcon, PlusIcon, RefreshIcon, TrashIcon } from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { toast } from '@/components/Toast';
import {
    EmptyState,
    ErrorState,
    FieldError,
    SkeletonBlock,
    UnitPhoto,
    categoryLabel,
    transmissionLabel,
} from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import { formatRupiah } from '@/lib/format';
import type { AdminUnit, SharedPageProps, TransmissionType, UnitCategory } from '@/types';

export default function AdminUnits() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user } = useAdmin();
    const isOwner = user?.role === 'owner';

    const [units, setUnits] = useState<AdminUnit[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingUnit, setEditingUnit] = useState<AdminUnit | null>(null);
    const [name, setName] = useState('');
    const [category, setCategory] = useState<UnitCategory>('mobil');
    const [plateNumber, setPlateNumber] = useState('');
    const [transmission, setTransmission] = useState<TransmissionType>('matic');
    const [seats, setSeats] = useState('5');
    const [year, setYear] = useState('2024');
    const [dailyPrice, setDailyPrice] = useState('350000');
    const [description, setDescription] = useState('');
    const [isActive, setIsActive] = useState(true);
    const [photoFile, setPhotoFile] = useState<File | null>(null);
    const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    const [togglingId, setTogglingId] = useState<number | null>(null);

    const [deleteTarget, setDeleteTarget] = useState<AdminUnit | null>(null);
    const [deleting, setDeleting] = useState(false);

    const fetchUnits = useCallback(async (signal?: AbortSignal) => {
        try {
            const res = await apiRequest<{ units: AdminUnit[] }>('/api/admin/units', { auth: true, signal });
            setUnits(res.units ?? []);
            setError(null);
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                return;
            }
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal memuat daftar unit.';
            setError(msg);
        } finally {
            if (!signal?.aborted) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        void fetchUnits(controller.signal);
        return () => controller.abort();
    }, [fetchUnits]);

    useEffect(() => {
        return () => {
            if (photoPreviewUrl) {
                URL.revokeObjectURL(photoPreviewUrl);
            }
        };
    }, [photoPreviewUrl]);

    function openCreateModal() {
        setEditingUnit(null);
        setName('');
        setCategory('mobil');
        setPlateNumber('');
        setTransmission('matic');
        setSeats('5');
        setYear('2024');
        setDailyPrice('350000');
        setDescription('');
        setIsActive(true);
        setPhotoFile(null);
        if (photoPreviewUrl) {
            URL.revokeObjectURL(photoPreviewUrl);
            setPhotoPreviewUrl(null);
        }
        setFormError(null);
        setFieldErrors({});
        setModalOpen(true);
    }

    function openEditModal(unit: AdminUnit) {
        setEditingUnit(unit);
        setName(unit.name);
        setCategory(unit.category);
        setPlateNumber(unit.plate_number);
        setTransmission(unit.transmission);
        setSeats(String(unit.seats));
        setYear(String(unit.year));
        setDailyPrice(String(Math.round(Number(unit.daily_price))));
        setDescription(unit.description ?? '');
        setIsActive(unit.is_active);
        setPhotoFile(null);
        if (photoPreviewUrl) {
            URL.revokeObjectURL(photoPreviewUrl);
            setPhotoPreviewUrl(null);
        }
        setFormError(null);
        setFieldErrors({});
        setModalOpen(true);
    }

    function handlePhotoChange(file: File | null) {
        if (photoPreviewUrl) {
            URL.revokeObjectURL(photoPreviewUrl);
            setPhotoPreviewUrl(null);
        }
        setPhotoFile(file);
        if (file) {
            setPhotoPreviewUrl(URL.createObjectURL(file));
        }
    }

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (saving) {
            return;
        }
        setFormError(null);
        setFieldErrors({});

        const fd = new FormData();
        fd.append('name', name.trim());
        fd.append('category', category);
        fd.append('plate_number', plateNumber.trim().toUpperCase());
        fd.append('transmission', transmission);
        fd.append('seats', seats);
        fd.append('year', year);
        fd.append('description', description.trim());
        fd.append('daily_price', dailyPrice);
        fd.append('is_active', isActive ? '1' : '0');
        if (photoFile) {
            fd.append('photo', photoFile);
        }

        setSaving(true);
        try {
            if (editingUnit) {
                await apiRequest<{ unit: AdminUnit }>(`/api/admin/units/${editingUnit.id}`, {
                    method: 'POST',
                    formData: fd,
                    auth: true,
                });
                toast.success(`Unit ${name.trim()} berhasil diperbarui.`);
            } else {
                await apiRequest<{ unit: AdminUnit }>('/api/admin/units', {
                    method: 'POST',
                    formData: fd,
                    auth: true,
                });
                toast.success(`Unit ${name.trim()} berhasil ditambahkan.`);
            }
            setModalOpen(false);
            void fetchUnits();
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
                setFormError('Gagal menyimpan data unit.');
            }
        } finally {
            setSaving(false);
        }
    }

    async function handleToggleActive(unit: AdminUnit) {
        if (!isOwner || togglingId !== null) {
            return;
        }
        setTogglingId(unit.id);
        const nextActive = !unit.is_active;

        const fd = new FormData();
        fd.append('name', unit.name);
        fd.append('category', unit.category);
        fd.append('plate_number', unit.plate_number);
        fd.append('transmission', unit.transmission);
        fd.append('seats', String(unit.seats));
        fd.append('year', String(unit.year));
        fd.append('description', unit.description ?? '');
        fd.append('daily_price', String(Math.round(Number(unit.daily_price))));
        fd.append('is_active', nextActive ? '1' : '0');

        try {
            await apiRequest<{ unit: AdminUnit }>(`/api/admin/units/${unit.id}`, {
                method: 'POST',
                formData: fd,
                auth: true,
            });
            setUnits((prev) => prev.map((u) => (u.id === unit.id ? { ...u, is_active: nextActive } : u)));
            toast.success(`${unit.name} ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`);
        } catch (err: unknown) {
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal mengubah status unit.';
            toast.error(msg);
        } finally {
            setTogglingId(null);
        }
    }

    async function handleDelete() {
        if (!deleteTarget || deleting) {
            return;
        }
        setDeleting(true);
        try {
            await apiRequest(`/api/admin/units/${deleteTarget.id}`, {
                method: 'DELETE',
                auth: true,
            });
            toast.success(`Unit ${deleteTarget.name} berhasil dihapus.`);
            setDeleteTarget(null);
            void fetchUnits();
        } catch (err: unknown) {
            const msg =
                err instanceof ApiRequestError
                    ? err.message
                    : 'Unit tidak dapat dihapus. Nonaktifkan unit jika sudah memiliki riwayat booking.';
            toast.error(msg);
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    }

    return (
        <AdminLayout
            title="Armada & Unit"
            subtitle={
                isOwner
                    ? 'Kelola daftar kendaraan, foto, tarif harian, dan status aktif'
                    : 'Daftar armada kendaraan (mode lihat saja untuk Staff)'
            }
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setLoading(true);
                            void fetchUnits();
                        }}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                    {isOwner && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <PlusIcon className="size-4" />
                            Tambah Unit
                        </button>
                    )}
                </div>
            }
        >
            <Head title={`Armada & Unit | ${shopName}`} />

            {loading ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, idx) => (
                        <SkeletonBlock key={idx} className="h-72 rounded-2xl" />
                    ))}
                </div>
            ) : error ? (
                <ErrorState
                    message={error}
                    onRetry={() => {
                        setLoading(true);
                        void fetchUnits();
                    }}
                />
            ) : units.length === 0 ? (
                <EmptyState
                    icon={<CarIcon className="size-6" />}
                    title="Belum ada unit kendaraan"
                    description="Tambahkan mobil atau motor pertama untuk mulai menerima booking online."
                    action={
                        isOwner ? (
                            <button
                                type="button"
                                onClick={openCreateModal}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white"
                            >
                                <PlusIcon className="size-4" />
                                Tambah Unit
                            </button>
                        ) : undefined
                    }
                />
            ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {units.map((unit) => (
                        <article
                            key={unit.id}
                            className={`flex flex-col overflow-hidden rounded-2xl border bg-white shadow-2xs ${
                                unit.is_active ? 'border-slate-200' : 'border-slate-200/80 opacity-75'
                            }`}
                        >
                            <div className="relative">
                                <UnitPhoto
                                    photoUrl={unit.photo_url}
                                    name={unit.name}
                                    category={unit.category}
                                    className="aspect-[4/3] w-full"
                                />
                                <div className="absolute top-3 left-3 flex items-center gap-1.5">
                                    <span className="rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-medium text-white">
                                        {categoryLabel(unit.category)}
                                    </span>
                                    <span className="rounded-full bg-white/95 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-800 shadow-2xs">
                                        {unit.plate_number}
                                    </span>
                                </div>
                                <div className="absolute top-3 right-3">
                                    <span
                                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-2xs ${
                                            unit.is_active
                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                                : 'border-slate-300 bg-slate-100 text-slate-600'
                                        }`}
                                    >
                                        {unit.is_active ? 'Aktif' : 'Nonaktif'}
                                    </span>
                                </div>
                            </div>

                            <div className="flex flex-1 flex-col p-4">
                                <h2 className="text-base font-bold text-slate-900">{unit.name}</h2>
                                <div className="mt-1.5 flex flex-wrap gap-1.5 text-[11px] font-medium text-slate-600">
                                    <span className="rounded bg-slate-100 px-2 py-0.5">
                                        {transmissionLabel(unit.transmission)}
                                    </span>
                                    <span className="rounded bg-slate-100 px-2 py-0.5">{unit.seats} Kursi</span>
                                    <span className="rounded bg-slate-100 px-2 py-0.5">{unit.year}</span>
                                    <span className="rounded bg-slate-100 px-2 py-0.5">
                                        {unit.bookings_count} booking
                                    </span>
                                </div>

                                {unit.description && (
                                    <p className="mt-2 line-clamp-2 text-xs text-slate-500">{unit.description}</p>
                                )}

                                <div className="mt-auto pt-4">
                                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                                        <span className="text-xs text-slate-500">Tarif / hari</span>
                                        <span className="text-sm font-extrabold text-emerald-700">
                                            {formatRupiah(unit.daily_price)}
                                        </span>
                                    </div>

                                    {isOwner && (
                                        <div className="mt-3 flex items-center gap-2">
                                            <button
                                                type="button"
                                                disabled={togglingId === unit.id}
                                                onClick={() => void handleToggleActive(unit)}
                                                className={`inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                                    unit.is_active
                                                        ? 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                                                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                                }`}
                                            >
                                                {togglingId === unit.id
                                                    ? '...'
                                                    : unit.is_active
                                                      ? 'Nonaktifkan'
                                                      : 'Aktifkan'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(unit)}
                                                aria-label={`Edit ${unit.name}`}
                                                className="inline-flex min-h-11 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                            >
                                                <EditIcon className="size-3.5" />
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeleteTarget(unit)}
                                                aria-label={`Hapus ${unit.name}`}
                                                className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                                            >
                                                <TrashIcon className="size-4" />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            <Modal
                open={modalOpen}
                onClose={() => !saving && setModalOpen(false)}
                title={editingUnit ? `Edit Unit — ${editingUnit.name}` : 'Tambah Unit Baru'}
                maxWidth="max-w-xl"
                variant="sheet"
                disableClose={saving}
                footer={
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            onClick={() => setModalOpen(false)}
                            disabled={saving}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:flex-none"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="unit-form"
                            disabled={saving}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60 sm:flex-none"
                        >
                            {saving ? 'Menyimpan...' : editingUnit ? 'Simpan Perubahan' : 'Tambah Unit'}
                        </button>
                    </div>
                }
            >
                <form id="unit-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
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
                            <label htmlFor="unit-name" className="block text-xs font-semibold text-slate-700">
                                Nama Unit <span className="text-rose-600">*</span>
                            </label>
                            <input
                                id="unit-name"
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Toyota Avanza Veloz"
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.name} />
                        </div>
                        <div>
                            <label htmlFor="unit-plate" className="block text-xs font-semibold text-slate-700">
                                Nomor Polisi (Plat) <span className="text-rose-600">*</span>
                            </label>
                            <input
                                id="unit-plate"
                                type="text"
                                required
                                value={plateNumber}
                                onChange={(e) => setPlateNumber(e.target.value.toUpperCase())}
                                placeholder="AB 1234 KJ"
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 font-mono text-base text-slate-900 uppercase focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.plate_number} />
                        </div>

                        <div>
                            <label htmlFor="unit-category" className="block text-xs font-semibold text-slate-700">
                                Kategori
                            </label>
                            <select
                                id="unit-category"
                                value={category}
                                onChange={(e) => setCategory(e.target.value as UnitCategory)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            >
                                <option value="mobil">Mobil</option>
                                <option value="motor">Motor</option>
                            </select>
                            <FieldError errors={fieldErrors.category} />
                        </div>

                        <div>
                            <label htmlFor="unit-transmission" className="block text-xs font-semibold text-slate-700">
                                Transmisi
                            </label>
                            <select
                                id="unit-transmission"
                                value={transmission}
                                onChange={(e) => setTransmission(e.target.value as TransmissionType)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            >
                                <option value="matic">Matic</option>
                                <option value="manual">Manual</option>
                            </select>
                            <FieldError errors={fieldErrors.transmission} />
                        </div>

                        <div>
                            <label htmlFor="unit-seats" className="block text-xs font-semibold text-slate-700">
                                Jumlah Kursi
                            </label>
                            <input
                                id="unit-seats"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={50}
                                required
                                value={seats}
                                onChange={(e) => setSeats(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.seats} />
                        </div>

                        <div>
                            <label htmlFor="unit-year" className="block text-xs font-semibold text-slate-700">
                                Tahun Kendaraan
                            </label>
                            <input
                                id="unit-year"
                                type="number"
                                inputMode="numeric"
                                min={1990}
                                max={2100}
                                required
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.year} />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="unit-price" className="block text-xs font-semibold text-slate-700">
                            Tarif Sewa Harian (Rp) <span className="text-rose-600">*</span>
                        </label>
                        <input
                            id="unit-price"
                            type="number"
                            inputMode="numeric"
                            min={1000}
                            step={1000}
                            required
                            value={dailyPrice}
                            onChange={(e) => setDailyPrice(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base font-semibold text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.daily_price} />
                    </div>

                    <div>
                        <label htmlFor="unit-desc" className="block text-xs font-semibold text-slate-700">
                            Deskripsi Singkat
                        </label>
                        <textarea
                            id="unit-desc"
                            rows={3}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Kondisi unit, fasilitas (helm, jas hujan, charger, AC dingin)..."
                            className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.description} />
                    </div>

                    <div>
                        <label htmlFor="unit-photo-input" className="block text-xs font-semibold text-slate-700">
                            Foto Unit{' '}
                            {editingUnit && (
                                <span className="font-normal text-slate-500">
                                    (opsional, kosongkan untuk pertahankan foto lama)
                                </span>
                            )}
                        </label>
                        <div className="mt-1.5 flex items-center gap-3">
                            <label
                                htmlFor="unit-photo-input"
                                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-xs font-semibold text-slate-700 hover:border-emerald-500"
                            >
                                <CameraIcon className="size-4 text-emerald-600" />
                                <span>{photoFile ? 'Ganti Foto' : 'Pilih Foto'}</span>
                                <input
                                    id="unit-photo-input"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    className="sr-only"
                                    onChange={(e) => handlePhotoChange(e.target.files?.[0] ?? null)}
                                />
                            </label>
                            {(photoPreviewUrl || editingUnit?.photo_url) && (
                                <img
                                    src={photoPreviewUrl || editingUnit?.photo_url || ''}
                                    alt="Preview unit"
                                    className="h-14 w-20 rounded-lg border border-slate-200 object-cover"
                                />
                            )}
                        </div>
                        <FieldError errors={fieldErrors.photo} />
                    </div>

                    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800">
                        <input
                            type="checkbox"
                            checked={isActive}
                            onChange={(e) => setIsActive(e.target.checked)}
                            className="size-5 rounded text-emerald-600"
                        />
                        <span>Unit aktif & tampil di halaman toko publik</span>
                    </label>
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={() => void handleDelete()}
                title={`Hapus ${deleteTarget?.name ?? 'Unit'}?`}
                description={
                    deleteTarget && deleteTarget.bookings_count > 0
                        ? `Unit ini sudah memiliki ${deleteTarget.bookings_count} riwayat booking dan mungkin tidak bisa dihapus permanen. Disarankan menonaktifkan unit saja.`
                        : 'Data unit yang dihapus tidak dapat dikembalikan.'
                }
                confirmLabel="Hapus Unit"
                variant="danger"
                loading={deleting}
            />
        </AdminLayout>
    );
}
