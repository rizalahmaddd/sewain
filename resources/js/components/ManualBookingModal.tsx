import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import { addDaysISO, diffDaysInclusive, formatRupiah, todayWIB } from '@/lib/format';
import type { AdminBookingDetail, AvailabilityResponse, AvailabilityUnit } from '@/types';
import { AlertCircleIcon, CameraIcon } from './Icons';
import { Modal } from './Modal';
import { toast } from './Toast';
import { FieldError } from './Ui';

interface ManualBookingModalProps {
    open: boolean;
    onClose: () => void;
    onCreated: (booking: AdminBookingDetail) => void;
    prefillUnitId?: number | null;
    prefillStartOn?: string | null;
    prefillEndOn?: string | null;
}

export function ManualBookingModal({
    open,
    onClose,
    onCreated,
    prefillUnitId = null,
    prefillStartOn = null,
    prefillEndOn = null,
}: ManualBookingModalProps) {
    const today = useMemo(() => todayWIB(), []);

    const [startOn, setStartOn] = useState(today);
    const [endOn, setEndOn] = useState(() => addDaysISO(today, 1));
    const [pickupTime, setPickupTime] = useState('09:00');
    const [returnTime, setReturnTime] = useState('09:00');
    const [unitId, setUnitId] = useState<string>('');

    const [units, setUnits] = useState<AvailabilityUnit[]>([]);
    const [checkingAvail, setCheckingAvail] = useState(false);

    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [customerEmail, setCustomerEmail] = useState('');
    const [idNumber, setIdNumber] = useState('');
    const [identityPhoto, setIdentityPhoto] = useState<File | null>(null);
    const [notes, setNotes] = useState('');
    const [adminNote, setAdminNote] = useState('');
    const [payment, setPayment] = useState<'unpaid' | 'paid'>('paid');
    const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('cash');

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    useEffect(() => {
        if (!open) {
            return;
        }
        const initStart = prefillStartOn || today;
        const initEnd = prefillEndOn && prefillEndOn >= initStart ? prefillEndOn : initStart;
        setStartOn(initStart);
        setEndOn(initEnd);
        setPickupTime('09:00');
        setReturnTime('09:00');
        setUnitId(prefillUnitId ? String(prefillUnitId) : '');
        setCustomerName('');
        setCustomerPhone('');
        setCustomerEmail('');
        setIdNumber('');
        setIdentityPhoto(null);
        setNotes('');
        setAdminNote('');
        setPayment('paid');
        setPaymentMethod('cash');
        setError(null);
        setFieldErrors({});
    }, [open, prefillUnitId, prefillStartOn, prefillEndOn, today]);

    const checkAvailability = useCallback(
        async (sOn: string, eOn: string, signal?: AbortSignal) => {
            if (!sOn || !eOn || eOn < sOn || sOn < today) {
                return;
            }
            setCheckingAvail(true);
            try {
                const res = await apiRequest<AvailabilityResponse>(
                    `/api/availability?start_on=${encodeURIComponent(sOn)}&end_on=${encodeURIComponent(eOn)}`,
                    { signal },
                );
                setUnits(res.units ?? []);
                setUnitId((prev) => {
                    if (prev && res.units.some((u) => String(u.id) === prev)) {
                        return prev;
                    }
                    const firstAvail = res.units.find((u) => u.available);
                    return firstAvail ? String(firstAvail.id) : res.units[0] ? String(res.units[0].id) : '';
                });
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
            } finally {
                if (!signal?.aborted) {
                    setCheckingAvail(false);
                }
            }
        },
        [today],
    );

    useEffect(() => {
        if (!open) {
            return;
        }
        const controller = new AbortController();
        void checkAvailability(startOn, endOn, controller.signal);
        return () => controller.abort();
    }, [open, startOn, endOn, checkAvailability]);

    const selectedUnit = useMemo(() => units.find((u) => String(u.id) === unitId) ?? null, [units, unitId]);
    const days = useMemo(() => diffDaysInclusive(startOn, endOn), [startOn, endOn]);

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (submitting) {
            return;
        }

        setError(null);
        setFieldErrors({});

        const localErrors: FieldErrors = {};
        if (!unitId) {
            localErrors.unit_id = ['Pilih unit kendaraan.'];
        }
        if (!startOn || startOn < today) {
            localErrors.start_on = ['Tanggal mulai minimal hari ini.'];
        }
        if (!endOn || endOn < startOn) {
            localErrors.end_on = ['Tanggal selesai minimal sama dengan tanggal mulai.'];
        }
        if (!customerName.trim()) {
            localErrors.customer_name = ['Nama penyewa wajib diisi.'];
        }
        if (!customerPhone.trim()) {
            localErrors.customer_phone = ['Nomor telepon wajib diisi.'];
        }
        if (Object.keys(localErrors).length > 0) {
            setFieldErrors(localErrors);
            return;
        }

        const fd = new FormData();
        fd.append('unit_id', unitId);
        fd.append('start_on', startOn);
        fd.append('end_on', endOn);
        fd.append('pickup_time', pickupTime);
        fd.append('return_time', returnTime);
        fd.append('customer_name', customerName.trim());
        fd.append('customer_phone', customerPhone.trim());
        if (customerEmail.trim()) {
            fd.append('customer_email', customerEmail.trim());
        }
        if (idNumber.trim()) {
            fd.append('id_number', idNumber.trim());
        }
        if (identityPhoto) {
            fd.append('identity_photo', identityPhoto);
        }
        if (notes.trim()) {
            fd.append('notes', notes.trim());
        }
        if (adminNote.trim()) {
            fd.append('admin_note', adminNote.trim());
        }
        fd.append('payment', payment);
        if (payment === 'paid') {
            fd.append('payment_method', paymentMethod);
        }

        setSubmitting(true);
        try {
            const res = await apiRequest<{ booking: AdminBookingDetail }>('/api/admin/bookings', {
                method: 'POST',
                formData: fd,
                auth: true,
            });
            toast.success(`Booking manual ${res.booking.code} berhasil dibuat.`);
            onCreated(res.booking);
            onClose();
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setFieldErrors(err.fieldErrors);
                    setError(err.message);
                } else {
                    setError(err.message);
                    toast.error(err.message);
                    if (err.status === 409) {
                        void checkAvailability(startOn, endOn);
                    }
                }
            } else {
                setError('Gagal membuat booking manual.');
            }
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <Modal
            open={open}
            onClose={onClose}
            title="Buat Booking Manual"
            subtitle="Untuk pesanan langsung (walk-in) atau via WhatsApp admin"
            maxWidth="max-w-2xl"
            disableClose={submitting}
            footer={
                <div className="flex flex-col-reverse items-stretch justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="text-xs text-slate-600">
                        {selectedUnit && days > 0 ? (
                            <span>
                                Total ({days} hari):{' '}
                                <strong className="text-sm font-extrabold text-emerald-700">
                                    {formatRupiah(selectedUnit.total_price)}
                                </strong>
                            </span>
                        ) : (
                            <span>Pilih tanggal & unit untuk melihat total</span>
                        )}
                    </div>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={submitting}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:flex-none"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            form="manual-booking-form"
                            disabled={submitting || !selectedUnit || !selectedUnit.available}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50 sm:flex-none"
                        >
                            {submitting ? 'Menyimpan...' : 'Simpan Booking'}
                        </button>
                    </div>
                </div>
            }
        >
            <form id="manual-booking-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                {error && (
                    <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                    >
                        <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                        <span>{error}</span>
                    </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                        <label htmlFor="mb-start" className="block text-xs font-semibold text-slate-700">
                            Tanggal Mulai
                        </label>
                        <input
                            id="mb-start"
                            type="date"
                            min={today}
                            value={startOn}
                            onChange={(e) => {
                                const next = e.target.value;
                                setStartOn(next);
                                if (next && endOn < next) {
                                    setEndOn(next);
                                }
                            }}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.start_on} />
                    </div>
                    <div>
                        <label htmlFor="mb-end" className="block text-xs font-semibold text-slate-700">
                            Tanggal Selesai
                        </label>
                        <input
                            id="mb-end"
                            type="date"
                            min={startOn || today}
                            value={endOn}
                            onChange={(e) => setEndOn(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.end_on} />
                    </div>
                    <div>
                        <label htmlFor="mb-pickup" className="block text-xs font-semibold text-slate-700">
                            Jam Ambil
                        </label>
                        <input
                            id="mb-pickup"
                            type="time"
                            value={pickupTime}
                            onChange={(e) => setPickupTime(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.pickup_time} />
                    </div>
                    <div>
                        <label htmlFor="mb-return" className="block text-xs font-semibold text-slate-700">
                            Jam Kembali
                        </label>
                        <input
                            id="mb-return"
                            type="time"
                            value={returnTime}
                            onChange={(e) => setReturnTime(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-2.5 text-base font-medium text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.return_time} />
                    </div>
                </div>

                <div>
                    <div className="flex items-center justify-between">
                        <label htmlFor="mb-unit" className="block text-xs font-semibold text-slate-700">
                            Pilih Unit <span className="text-rose-600">*</span>
                        </label>
                        {checkingAvail && <span className="text-[11px] text-slate-500">Mengecek jadwal...</span>}
                    </div>
                    <select
                        id="mb-unit"
                        value={unitId}
                        onChange={(e) => setUnitId(e.target.value)}
                        className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    >
                        <option value="">-- Pilih unit --</option>
                        {units.map((u) => (
                            <option key={u.id} value={u.id} disabled={!u.available}>
                                {u.name} ({u.plate_number}) — {formatRupiah(u.total_price)}{' '}
                                {u.available ? '✓ Tersedia' : '✗ Terbooking'}
                            </option>
                        ))}
                    </select>
                    <FieldError errors={fieldErrors.unit_id} />
                    {selectedUnit && !selectedUnit.available && (
                        <p className="mt-1 text-xs font-medium text-rose-600">
                            Unit ini sedang tidak tersedia pada tanggal tersebut.
                        </p>
                    )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                        <label htmlFor="mb-name" className="block text-xs font-semibold text-slate-700">
                            Nama Penyewa <span className="text-rose-600">*</span>
                        </label>
                        <input
                            id="mb-name"
                            type="text"
                            autoComplete="name"
                            required
                            value={customerName}
                            onChange={(e) => setCustomerName(e.target.value)}
                            placeholder="Nama lengkap"
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.customer_name} />
                    </div>
                    <div>
                        <label htmlFor="mb-phone" className="block text-xs font-semibold text-slate-700">
                            No. WhatsApp / HP <span className="text-rose-600">*</span>
                        </label>
                        <input
                            id="mb-phone"
                            type="tel"
                            inputMode="tel"
                            autoComplete="tel"
                            required
                            value={customerPhone}
                            onChange={(e) => setCustomerPhone(e.target.value)}
                            placeholder="0812xxxxxxxx"
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.customer_phone} />
                    </div>
                    <div>
                        <label htmlFor="mb-email" className="block text-xs font-semibold text-slate-700">
                            Email <span className="font-normal text-slate-500">(opsional)</span>
                        </label>
                        <input
                            id="mb-email"
                            type="email"
                            autoComplete="email"
                            value={customerEmail}
                            onChange={(e) => setCustomerEmail(e.target.value)}
                            placeholder="nama@email.com"
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.customer_email} />
                    </div>
                    <div>
                        <label htmlFor="mb-nik" className="block text-xs font-semibold text-slate-700">
                            NIK KTP <span className="font-normal text-slate-500">(opsional)</span>
                        </label>
                        <input
                            id="mb-nik"
                            type="text"
                            inputMode="numeric"
                            maxLength={16}
                            value={idNumber}
                            onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, '').slice(0, 16))}
                            placeholder="16 digit NIK"
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 font-mono text-base text-slate-900 placeholder:font-sans focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.id_number} />
                    </div>
                </div>

                <div>
                    <label htmlFor="mb-ktp" className="block text-xs font-semibold text-slate-700">
                        Foto KTP <span className="font-normal text-slate-500">(opsional)</span>
                    </label>
                    <label
                        htmlFor="mb-ktp"
                        className="mt-1 flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:border-emerald-500"
                    >
                        <CameraIcon className="size-4 shrink-0 text-emerald-600" />
                        <span className="truncate">{identityPhoto ? identityPhoto.name : 'Unggah Foto KTP'}</span>
                        <input
                            id="mb-ktp"
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="sr-only"
                            onChange={(e) => setIdentityPhoto(e.target.files?.[0] ?? null)}
                        />
                    </label>
                    <FieldError errors={fieldErrors.identity_photo} />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                        <label htmlFor="mb-notes" className="block text-xs font-semibold text-slate-700">
                            Catatan Penyewa <span className="font-normal text-slate-500">(opsional)</span>
                        </label>
                        <input
                            id="mb-notes"
                            type="text"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Catatan untuk pelanggan"
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="mb-admin-note" className="block text-xs font-semibold text-slate-700">
                            Catatan Internal Admin <span className="font-normal text-slate-500">(opsional)</span>
                        </label>
                        <input
                            id="mb-admin-note"
                            type="text"
                            value={adminNote}
                            onChange={(e) => setAdminNote(e.target.value)}
                            placeholder="Catatan internal"
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                    </div>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5">
                    <p className="text-xs font-semibold text-slate-800">Status Pembayaran</p>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <label
                            className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                                payment === 'paid'
                                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                                    : 'border-slate-200 bg-white text-slate-700'
                            }`}
                        >
                            <input
                                type="radio"
                                name="mb-payment"
                                value="paid"
                                checked={payment === 'paid'}
                                onChange={() => setPayment('paid')}
                                className="size-4 text-emerald-600"
                            />
                            <div>
                                <p className="font-bold">Sudah Lunas (Kunci Jadwal)</p>
                                <p className="text-[11px] opacity-80">Status langsung Terkonfirmasi</p>
                            </div>
                        </label>
                        <label
                            className={`flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs ${
                                payment === 'unpaid'
                                    ? 'border-amber-500 bg-amber-50 text-amber-950'
                                    : 'border-slate-200 bg-white text-slate-700'
                            }`}
                        >
                            <input
                                type="radio"
                                name="mb-payment"
                                value="unpaid"
                                checked={payment === 'unpaid'}
                                onChange={() => setPayment('unpaid')}
                                className="size-4 text-amber-600"
                            />
                            <div>
                                <p className="font-bold">Belum Bayar (Hold Sementara)</p>
                                <p className="text-[11px] opacity-80">Status Menunggu Pembayaran</p>
                            </div>
                        </label>
                    </div>

                    {payment === 'paid' && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-700">Metode Bayar:</span>
                            {(['cash', 'transfer'] as const).map((method) => (
                                <label
                                    key={method}
                                    className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs"
                                >
                                    <input
                                        type="radio"
                                        name="mb-method"
                                        value={method}
                                        checked={paymentMethod === method}
                                        onChange={() => setPaymentMethod(method)}
                                        className="size-4 text-emerald-600"
                                    />
                                    <span className="font-medium text-slate-800">
                                        {method === 'cash' ? 'Tunai' : 'Transfer Bank'}
                                    </span>
                                </label>
                            ))}
                        </div>
                    )}
                </div>
            </form>
        </Modal>
    );
}
