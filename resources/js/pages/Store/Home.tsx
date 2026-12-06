import { Head, Link, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    AlertCircleIcon,
    CalendarIcon,
    CameraIcon,
    CarIcon,
    ChevronDownIcon,
    ClockIcon,
    ExternalLinkIcon,
    LockIcon,
    MailIcon,
    MapPinIcon,
    MotorbikeIcon,
    PhoneIcon,
    RefreshIcon,
    SearchIcon,
    ShieldCheckIcon,
    WhatsAppIcon,
} from '@/components/Icons';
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
import { UnitMiniCalendar } from '@/components/UnitMiniCalendar';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import {
    addDaysISO,
    diffDaysInclusive,
    formatDateRangeID,
    formatDateShortID,
    formatRupiah,
    parseISODate,
    todayWIB,
    toWhatsAppNumber,
} from '@/lib/format';
import type {
    AvailabilityResponse,
    AvailabilityUnit,
    Booking,
    FullShop,
    SharedPageProps,
    ShopResponse,
    TransmissionType,
    Unit,
    UnitCategory,
} from '@/types';

const POLL_INTERVAL_MS = 15_000;
const MAX_IDENTITY_BYTES = 4 * 1024 * 1024;

function clampTimeToHours(time: string, openTime: string, closeTime: string): string {
    if (time >= openTime && time <= closeTime) {
        return time;
    }
    return openTime;
}

function getUpcomingWeekend(todayISO: string): { start: string; end: string } {
    const parsed = parseISODate(todayISO);
    if (!parsed) {
        return { start: addDaysISO(todayISO, 1), end: addDaysISO(todayISO, 2) };
    }
    const weekday = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
    const daysToSaturday = weekday === 6 ? 0 : weekday === 0 ? 6 : 6 - weekday;
    const saturday = addDaysISO(todayISO, daysToSaturday === 0 ? 7 : daysToSaturday);
    return { start: saturday, end: addDaysISO(saturday, 1) };
}

export default function StoreHome() {
    const { props } = usePage<SharedPageProps>();
    const sharedShop = props.shop;
    const appName = typeof props.name === 'string' && props.name.trim() !== '' ? props.name : 'Jogja Trans Rental';

    const today = useMemo(() => todayWIB(), []);
    const defaultStart = useMemo(() => addDaysISO(today, 1), [today]);
    const defaultEnd = useMemo(() => addDaysISO(today, 2), [today]);
    const weekendRange = useMemo(() => getUpcomingWeekend(today), [today]);

    const [shopData, setShopData] = useState<FullShop | null>(null);
    const [baseUnits, setBaseUnits] = useState<Unit[]>([]);
    const [shopLoading, setShopLoading] = useState(true);
    const [shopError, setShopError] = useState<string | null>(null);

    const [startOn, setStartOn] = useState(defaultStart);
    const [endOn, setEndOn] = useState(defaultEnd);
    const [pickupTime, setPickupTime] = useState('09:00');
    const [returnTime, setReturnTime] = useState('09:00');
    const [categoryFilter, setCategoryFilter] = useState<'all' | UnitCategory>('all');
    const [transmissionFilter, setTransmissionFilter] = useState<'all' | TransmissionType>('all');
    const [onlyAvailable, setOnlyAvailable] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [mobileScheduleOpen, setMobileScheduleOpen] = useState(false);
    const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

    const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);
    const [availLoading, setAvailLoading] = useState(true);
    const [availError, setAvailError] = useState<string | null>(null);

    const [selectedUnitId, setSelectedUnitId] = useState<number | null>(null);
    const [modalStartOn, setModalStartOn] = useState(defaultStart);
    const [modalEndOn, setModalEndOn] = useState(defaultEnd);
    const [modalPickupTime, setModalPickupTime] = useState('09:00');
    const [modalReturnTime, setModalReturnTime] = useState('09:00');
    const [customerName, setCustomerName] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [customerEmail, setCustomerEmail] = useState('');
    const [idNumber, setIdNumber] = useState('');
    const [identityPhoto, setIdentityPhoto] = useState<File | null>(null);
    const [identityPreviewUrl, setIdentityPreviewUrl] = useState<string | null>(null);
    const [notes, setNotes] = useState('');
    const [agreeTerms, setAgreeTerms] = useState(false);
    const [showTerms, setShowTerms] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [calendarRefreshKey, setCalendarRefreshKey] = useState(0);
    const [miniCalConflict, setMiniCalConflict] = useState(false);

    const [openFaq, setOpenFaq] = useState<number | null>(0);

    const loadShop = useCallback(async (signal?: AbortSignal) => {
        try {
            const data = await apiRequest<ShopResponse>('/api/shop', { signal });
            setShopData(data.shop);
            setBaseUnits(data.units ?? []);
            setShopError(null);

            const open = data.shop.open_time || '07:00';
            const close = data.shop.close_time || '21:00';
            setPickupTime((prev) => clampTimeToHours(prev, open, close));
            setReturnTime((prev) => clampTimeToHours(prev, open, close));
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                return;
            }
            const message = err instanceof ApiRequestError ? err.message : 'Gagal memuat informasi rental.';
            setShopError(message);
        } finally {
            if (!signal?.aborted) {
                setShopLoading(false);
            }
        }
    }, []);

    const loadAvailability = useCallback(
        async (sOn: string, eOn: string, options: { silent?: boolean; signal?: AbortSignal } = {}) => {
            if (!sOn || !eOn || eOn < sOn || sOn < today) {
                return;
            }
            if (!options.silent) {
                setAvailLoading(true);
            }
            try {
                const data = await apiRequest<AvailabilityResponse>(
                    `/api/availability?start_on=${encodeURIComponent(sOn)}&end_on=${encodeURIComponent(eOn)}`,
                    { signal: options.signal },
                );
                setAvailability(data);
                setAvailError(null);
            } catch (err: unknown) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                if (!options.silent) {
                    const message = err instanceof ApiRequestError ? err.message : 'Gagal memeriksa ketersediaan unit.';
                    setAvailError(message);
                }
            } finally {
                if (!options.signal?.aborted) {
                    setAvailLoading(false);
                }
            }
        },
        [today],
    );

    useEffect(() => {
        const controller = new AbortController();
        setShopLoading(true);
        void loadShop(controller.signal);
        return () => controller.abort();
    }, [loadShop]);

    useEffect(() => {
        if (!startOn || !endOn || endOn < startOn || startOn < today) {
            return;
        }
        const controller = new AbortController();
        void loadAvailability(startOn, endOn, { signal: controller.signal });

        const intervalId = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                void loadAvailability(startOn, endOn, { silent: true });
            }
        }, POLL_INTERVAL_MS);

        return () => {
            controller.abort();
            window.clearInterval(intervalId);
        };
    }, [startOn, endOn, today, loadAvailability]);

    useEffect(() => {
        return () => {
            if (identityPreviewUrl) {
                URL.revokeObjectURL(identityPreviewUrl);
            }
        };
    }, [identityPreviewUrl]);

    const openTime = shopData?.open_time || '07:00';
    const closeTime = shopData?.close_time || '21:00';
    const selectedDaysCount = useMemo(() => diffDaysInclusive(startOn, endOn), [startOn, endOn]);
    const isRangeValid = Boolean(startOn && endOn && startOn >= today && endOn >= startOn);

    const displayUnits: AvailabilityUnit[] = useMemo(() => {
        if (availability && availability.units.length > 0) {
            return availability.units;
        }
        const days = Math.max(1, selectedDaysCount);
        return baseUnits.map((unit) => ({
            ...unit,
            available: true,
            total_price: String(Number(unit.daily_price) * days),
        }));
    }, [availability, baseUnits, selectedDaysCount]);

    const availableCount = useMemo(
        () => displayUnits.reduce((acc, unit) => acc + (unit.available ? 1 : 0), 0),
        [displayUnits],
    );

    const filteredUnits = useMemo(() => {
        const query = searchQuery.trim().toLowerCase();
        const list = displayUnits.filter((unit) => {
            if (categoryFilter !== 'all' && unit.category !== categoryFilter) {
                return false;
            }
            if (transmissionFilter !== 'all' && unit.transmission !== transmissionFilter) {
                return false;
            }
            if (onlyAvailable && !unit.available) {
                return false;
            }
            if (query && !`${unit.name} ${unit.description}`.toLowerCase().includes(query)) {
                return false;
            }
            return true;
        });
        return [...list].sort((a, b) => Number(b.available) - Number(a.available));
    }, [displayUnits, categoryFilter, transmissionFilter, onlyAvailable, searchQuery]);

    const categoryCounts = useMemo(() => {
        let mobil = 0;
        let motor = 0;
        for (const u of displayUnits) {
            if (u.category === 'mobil') {
                mobil += 1;
            } else {
                motor += 1;
            }
        }
        return { all: displayUnits.length, mobil, motor };
    }, [displayUnits]);

    const spotlightUnit = useMemo(() => {
        if (displayUnits.length === 0) {
            return null;
        }
        return displayUnits.find((u) => u.available) ?? displayUnits[0];
    }, [displayUnits]);

    const selectedUnit = useMemo(
        () => displayUnits.find((u) => u.id === selectedUnitId) ?? null,
        [displayUnits, selectedUnitId],
    );

    const modalDays = useMemo(() => diffDaysInclusive(modalStartOn, modalEndOn), [modalStartOn, modalEndOn]);
    const modalTotalPrice = useMemo(() => {
        if (!selectedUnit || modalDays <= 0) {
            return 0;
        }
        return Number(selectedUnit.daily_price) * modalDays;
    }, [selectedUnit, modalDays]);

    const hasActiveFilters =
        categoryFilter !== 'all' || transmissionFilter !== 'all' || onlyAvailable || searchQuery.trim() !== '';

    function resetFilters() {
        setCategoryFilter('all');
        setTransmissionFilter('all');
        setOnlyAvailable(false);
        setSearchQuery('');
    }

    function openUnitModal(unit: AvailabilityUnit) {
        setSelectedUnitId(unit.id);
        setModalStartOn(startOn);
        setModalEndOn(endOn >= startOn ? endOn : startOn);
        setModalPickupTime(pickupTime);
        setModalReturnTime(returnTime);
        setFormError(null);
        setFieldErrors({});
        setMiniCalConflict(false);
    }

    function closeUnitModal() {
        if (submitting) {
            return;
        }
        setSelectedUnitId(null);
    }

    function handleMiniCalendarSelect(iso: string) {
        if (modalStartOn === modalEndOn && iso >= modalStartOn) {
            setModalEndOn(iso);
            return;
        }
        setModalStartOn(iso);
        setModalEndOn(iso);
    }

    function handleIdentityPhotoChange(file: File | null) {
        if (identityPreviewUrl) {
            URL.revokeObjectURL(identityPreviewUrl);
            setIdentityPreviewUrl(null);
        }
        if (!file) {
            setIdentityPhoto(null);
            return;
        }
        if (file.size > MAX_IDENTITY_BYTES) {
            setIdentityPhoto(null);
            setFieldErrors((prev) => ({
                ...prev,
                identity_photo: ['Ukuran foto KTP maksimal 4 MB.'],
            }));
            return;
        }
        setIdentityPhoto(file);
        setIdentityPreviewUrl(URL.createObjectURL(file));
        setFieldErrors((prev) => {
            const next = { ...prev };
            delete next.identity_photo;
            return next;
        });
    }

    async function handleBookingSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (!selectedUnit || submitting) {
            return;
        }

        setFormError(null);
        setFieldErrors({});

        const localErrors: FieldErrors = {};
        if (!modalStartOn || modalStartOn < today) {
            localErrors.start_on = ['Tanggal mulai minimal hari ini.'];
        }
        if (!modalEndOn || modalEndOn < modalStartOn) {
            localErrors.end_on = ['Tanggal selesai tidak boleh sebelum tanggal mulai.'];
        }
        if (modalPickupTime < openTime || modalPickupTime > closeTime) {
            localErrors.pickup_time = [`Jam ambil harus di antara ${openTime} – ${closeTime} WIB.`];
        }
        if (modalReturnTime < openTime || modalReturnTime > closeTime) {
            localErrors.return_time = [`Jam kembali harus di antara ${openTime} – ${closeTime} WIB.`];
        }
        if (!customerName.trim()) {
            localErrors.customer_name = ['Nama lengkap wajib diisi.'];
        }
        if (!customerPhone.trim()) {
            localErrors.customer_phone = ['Nomor WhatsApp / HP wajib diisi.'];
        }
        if (!/^\d{16}$/.test(idNumber.trim())) {
            localErrors.id_number = ['NIK KTP harus terdiri dari 16 digit angka.'];
        }
        if (!identityPhoto) {
            localErrors.identity_photo = ['Foto KTP wajib diunggah.'];
        }
        if (!agreeTerms) {
            localErrors.agree_terms = ['Anda harus menyetujui syarat & ketentuan sewa.'];
        }

        if (Object.keys(localErrors).length > 0) {
            setFieldErrors(localErrors);
            setFormError('Mohon lengkapi kolom wajib yang ditandai merah.');
            return;
        }

        const fd = new FormData();
        fd.append('unit_id', String(selectedUnit.id));
        fd.append('start_on', modalStartOn);
        fd.append('end_on', modalEndOn);
        fd.append('pickup_time', modalPickupTime);
        fd.append('return_time', modalReturnTime);
        fd.append('customer_name', customerName.trim());
        fd.append('customer_phone', customerPhone.trim());
        if (customerEmail.trim()) {
            fd.append('customer_email', customerEmail.trim());
        }
        fd.append('id_number', idNumber.trim());
        if (identityPhoto) {
            fd.append('identity_photo', identityPhoto);
        }
        if (notes.trim()) {
            fd.append('notes', notes.trim());
        }
        fd.append('agree_terms', '1');

        setSubmitting(true);
        try {
            const data = await apiRequest<{ booking: Booking }>('/api/bookings', {
                method: 'POST',
                formData: fd,
            });
            toast.success('Booking berhasil dibuat! Silakan lanjutkan pembayaran.');
            router.visit(`/booking/${encodeURIComponent(data.booking.code)}`);
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setFieldErrors(err.fieldErrors);
                    setFormError(err.message);
                } else if (err.status === 409) {
                    setFormError(err.message);
                    toast.error(err.message);
                    setCalendarRefreshKey((k) => k + 1);
                    void loadAvailability(startOn, endOn, { silent: true });
                } else {
                    setFormError(err.message);
                    toast.error(err.message);
                }
            } else {
                setFormError('Gagal mengirim booking. Coba lagi.');
            }
        } finally {
            setSubmitting(false);
        }
    }

    const shopName = shopData?.name || sharedShop?.name || appName;
    const shopTagline = shopData?.tagline || sharedShop?.tagline || 'Sewa mobil & motor, jadwal langsung terkunci.';
    const paymentWindow = shopData?.payment_window_minutes ?? 120;
    const termsLines = useMemo(
        () =>
            (shopData?.terms || '')
                .split('\n')
                .map((line) => line.trim())
                .filter(Boolean),
        [shopData?.terms],
    );

    const datePresets = [
        {
            label: 'Besok',
            start: addDaysISO(today, 1),
            end: addDaysISO(today, 1),
        },
        {
            label: '2 Hari',
            start: addDaysISO(today, 1),
            end: addDaysISO(today, 2),
        },
        {
            label: '3 Hari',
            start: addDaysISO(today, 1),
            end: addDaysISO(today, 3),
        },
        {
            label: 'Weekend',
            start: weekendRange.start,
            end: weekendRange.end,
        },
    ];

    const activeSecondaryFilterCount =
        Number(transmissionFilter !== 'all') + Number(onlyAvailable) + Number(searchQuery.trim() !== '');

    const faqs = [
        {
            q: 'Jam operasional ambil dan kembali unit?',
            a: `Setiap hari pukul ${openTime} – ${closeTime} WIB.`,
        },
        {
            q: 'Apa syarat dokumen sewa?',
            a: 'Siapkan e-KTP asli (16 digit NIK) dan unggah foto KTP saat booking.',
        },
        {
            q: 'Bagaimana konfirmasi pembayarannya?',
            a: `Jadwal ditahan ${paymentWindow} menit untuk transfer dan unggah bukti, lalu admin mengunci jadwal Anda.`,
        },
        {
            q: 'Bisa dibatalkan jika rencana berubah?',
            a: 'Bisa langsung dari halaman detail booking selama status belum dikonfirmasi.',
        },
    ];

    return (
        <PublicLayout shopOverride={shopData ?? sharedShop} showFloatingWhatsApp>
            <Head title={`${shopName}: ${shopTagline}`} />

            {/* HERO + SCHEDULE CONSOLE */}
            <section className="-mx-4 -mt-6 border-b border-[#215943] bg-[#143D2D] px-4 pt-5 pb-6 text-[#F7F5F0] sm:mx-0 sm:mt-0 sm:rounded-3xl sm:border sm:p-7 lg:p-8">
                <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12 lg:gap-8">
                    <div className="lg:col-span-7">
                        <h1 className="font-display text-[clamp(1.45rem,3.1vw,2.5rem)] leading-[1.14] font-extrabold tracking-tight text-white">
                            {shopTagline}
                        </h1>

                        {shopData?.description && (
                            <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-[#D7E8DF]">
                                {shopData.description}
                            </p>
                        )}

                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium text-[#D7E8DF]">
                            <span className="inline-flex items-center gap-1.5">
                                <ClockIcon className="size-4 text-[#F3C86A]" />
                                {openTime} – {closeTime} WIB
                            </span>
                            {displayUnits.length > 0 && (
                                <span className="inline-flex items-center gap-1.5">
                                    <CarIcon className="size-4 text-[#F3C86A]" />
                                    {availableCount} dari {displayUnits.length} unit tersedia
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Single featured unit spotlight on desktop */}
                    <div className="hidden lg:col-span-5 lg:block">
                        {spotlightUnit ? (
                            <div className="overflow-hidden rounded-2xl border border-[#2C6B52] bg-[#1B543E]">
                                <div className="relative">
                                    <UnitPhoto
                                        photoUrl={spotlightUnit.photo_url}
                                        name={spotlightUnit.name}
                                        category={spotlightUnit.category}
                                        className="aspect-[16/9] w-full"
                                    />
                                    <div className="absolute top-3 right-3">
                                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#143D2D] px-2.5 py-1 text-xs font-bold text-[#D7E8DF]">
                                            <span className="size-2 rounded-full bg-emerald-400" />
                                            {spotlightUnit.available ? 'Tersedia' : 'Cek Jadwal'}
                                        </span>
                                    </div>
                                </div>
                                <div className="flex items-center justify-between gap-3 p-4">
                                    <div className="min-w-0">
                                        <p className="font-display truncate text-base font-bold text-white">
                                            {spotlightUnit.name}
                                        </p>
                                        <p className="mt-0.5 text-xs text-[#D7E8DF]">
                                            {categoryLabel(spotlightUnit.category)} ·{' '}
                                            {transmissionLabel(spotlightUnit.transmission)} ·{' '}
                                            <span className="font-mono font-bold text-[#F3C86A]">
                                                {formatRupiah(spotlightUnit.daily_price)}/hr
                                            </span>
                                        </p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => openUnitModal(spotlightUnit)}
                                        className="inline-flex min-h-11 shrink-0 items-center rounded-xl bg-[#F3C86A] px-4 text-xs font-extrabold text-[#143D2D] transition hover:bg-[#F7D78C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A]"
                                    >
                                        Booking
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <SkeletonBlock className="h-52 w-full rounded-2xl bg-white/10" />
                        )}
                    </div>
                </div>

                {/* Date & Time Console */}
                <div className="mt-5 rounded-2xl border border-[#DDD8CE] bg-white p-3 text-[#1C2420] shadow-lg sm:mt-6 sm:p-4">
                    <div className="flex flex-col gap-2.5 sm:mb-3.5 sm:flex-row sm:items-center sm:justify-between">
                        <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                            {datePresets.map((preset) => {
                                const active = startOn === preset.start && endOn === preset.end;
                                return (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        onClick={() => {
                                            setStartOn(preset.start);
                                            setEndOn(preset.end);
                                        }}
                                        className={`inline-flex min-h-11 items-center justify-center rounded-xl border px-2 text-xs font-bold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] sm:px-3.5 ${
                                            active
                                                ? 'border-[#1B543E] bg-[#1B543E] text-white'
                                                : 'border-[#948D7E]/70 bg-[#F7F5F0] text-[#1C2420] hover:bg-[#EAE6DC]'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="hidden items-center gap-2 sm:inline-flex">
                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E7F2EC] px-2.5 py-1 text-xs font-bold text-[#143D2D]">
                                <CalendarIcon className="size-3.5 text-[#1B543E]" />
                                {isRangeValid
                                    ? `${formatDateRangeID(startOn, endOn)} (${selectedDaysCount} hari)`
                                    : 'Pilih tanggal'}
                            </span>
                            <button
                                type="button"
                                onClick={() => void loadAvailability(startOn, endOn)}
                                disabled={availLoading}
                                aria-label="Perbarui jadwal"
                                className="hidden min-h-10 items-center gap-1.5 rounded-xl border border-[#948D7E]/70 bg-[#F7F5F0] px-3 text-xs font-bold text-[#1C2420] transition hover:bg-[#EAE6DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:opacity-60 md:inline-flex"
                            >
                                <RefreshIcon className={`size-3.5 ${availLoading ? 'animate-spin' : ''}`} />
                                {availLoading ? 'Memuat...' : 'Perbarui'}
                            </button>
                        </div>
                    </div>

                    {/* Compact mobile schedule bar */}
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#DDD8CE] bg-[#F7F5F0] p-2 md:hidden">
                        <div className="min-w-0 flex-1 pl-1">
                            <p className="truncate text-xs font-bold text-[#1C2420]">
                                {isRangeValid
                                    ? `${formatDateShortID(startOn)} – ${formatDateShortID(endOn)} (${selectedDaysCount} hari)`
                                    : 'Pilih tanggal sewa'}
                            </p>
                            <p className="text-[11px] text-[#525E57]">
                                {pickupTime} – {returnTime} WIB
                            </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => void loadAvailability(startOn, endOn)}
                                disabled={availLoading}
                                aria-label="Perbarui jadwal"
                                className="inline-flex size-11 items-center justify-center rounded-xl border border-[#948D7E] bg-white text-[#1B543E] transition hover:bg-[#EAE6DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:opacity-60"
                            >
                                <RefreshIcon className={`size-4 ${availLoading ? 'animate-spin' : ''}`} />
                            </button>
                            <button
                                type="button"
                                aria-expanded={mobileScheduleOpen}
                                onClick={() => setMobileScheduleOpen((v) => !v)}
                                className="inline-flex min-h-11 items-center gap-1 rounded-xl bg-[#1B543E] px-3.5 text-xs font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                            >
                                <span>{mobileScheduleOpen ? 'Tutup' : 'Ubah'}</span>
                                <ChevronDownIcon
                                    className={`size-3.5 transition-transform ${mobileScheduleOpen ? 'rotate-180' : ''}`}
                                />
                            </button>
                        </div>
                    </div>

                    <div
                        className={`${
                            mobileScheduleOpen ? 'mt-3 grid' : 'hidden'
                        } grid-cols-2 gap-2.5 md:mt-0 md:grid md:grid-cols-4 md:gap-3`}
                    >
                        <div>
                            <label htmlFor="hero-start-on" className="block text-xs font-bold text-[#525E57]">
                                Mulai
                            </label>
                            <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                <input
                                    id="hero-start-on"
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
                                    className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="hero-end-on" className="block text-xs font-bold text-[#525E57]">
                                Selesai
                            </label>
                            <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                <input
                                    id="hero-end-on"
                                    type="date"
                                    min={startOn || today}
                                    value={endOn}
                                    onChange={(e) => setEndOn(e.target.value)}
                                    className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="hero-pickup-time" className="block text-xs font-bold text-[#525E57]">
                                Jam Ambil
                            </label>
                            <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                <input
                                    id="hero-pickup-time"
                                    type="time"
                                    min={openTime}
                                    max={closeTime}
                                    value={pickupTime}
                                    onChange={(e) => setPickupTime(e.target.value)}
                                    className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="hero-return-time" className="block text-xs font-bold text-[#525E57]">
                                Jam Kembali
                            </label>
                            <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                <input
                                    id="hero-return-time"
                                    type="time"
                                    min={openTime}
                                    max={closeTime}
                                    value={returnTime}
                                    onChange={(e) => setReturnTime(e.target.value)}
                                    className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-semibold text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* FLEET CATALOG */}
            <section id="armada" className="mt-7 scroll-mt-20 sm:mt-9">
                <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-end">
                    <div>
                        <h2 className="font-display text-xl font-extrabold tracking-tight text-[#1C2420] sm:text-2xl">
                            Armada Siap Jalan
                        </h2>
                        <p className="mt-0.5 text-xs text-[#525E57] sm:text-sm">
                            Pilih unit untuk melihat kalender 90 hari dan pesan.
                        </p>
                    </div>

                    <div className="flex items-stretch gap-2">
                        <div
                            role="tablist"
                            aria-label="Filter kategori unit"
                            className="inline-flex flex-1 gap-1 rounded-2xl border border-[#DDD8CE] bg-[#EAE6DC] p-1 sm:flex-initial"
                        >
                            {(
                                [
                                    { key: 'all', label: `Semua (${categoryCounts.all})` },
                                    { key: 'mobil', label: `Mobil (${categoryCounts.mobil})` },
                                    { key: 'motor', label: `Motor (${categoryCounts.motor})` },
                                ] as const
                            ).map((tab) => {
                                const active = categoryFilter === tab.key;
                                return (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={active}
                                        onClick={() => setCategoryFilter(tab.key)}
                                        className={`inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] sm:flex-initial sm:px-3.5 sm:text-sm ${
                                            active ? 'bg-[#1B543E] text-white' : 'text-[#1C2420] hover:bg-white/70'
                                        }`}
                                    >
                                        {tab.key === 'mobil' && <CarIcon className="hidden size-3.5 sm:inline" />}
                                        {tab.key === 'motor' && <MotorbikeIcon className="hidden size-3.5 sm:inline" />}
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            type="button"
                            aria-expanded={mobileFilterOpen}
                            onClick={() => setMobileFilterOpen((v) => !v)}
                            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-2xl border px-3 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] md:hidden ${
                                mobileFilterOpen || activeSecondaryFilterCount > 0
                                    ? 'border-[#1B543E] bg-[#1B543E] text-white'
                                    : 'border-[#948D7E] bg-white text-[#1C2420]'
                            }`}
                        >
                            <SearchIcon className="size-4" />
                            <span>
                                Filter{activeSecondaryFilterCount > 0 ? ` (${activeSecondaryFilterCount})` : ''}
                            </span>
                        </button>
                    </div>
                </div>

                {/* Search & transmission filter bar */}
                <div
                    className={`${
                        mobileFilterOpen ? 'mt-3 flex' : 'hidden'
                    } flex-col gap-2.5 rounded-2xl border border-[#DDD8CE] bg-white p-3 md:mt-4 md:flex md:flex-row md:items-center md:justify-between`}
                >
                    <div className="relative flex-1">
                        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-[#525E57]" />
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Cari nama unit..."
                            aria-label="Cari nama kendaraan"
                            className="min-h-11 w-full rounded-xl border border-[#948D7E] bg-[#F7F5F0]/50 pr-3 pl-10 text-sm text-[#1C2420] placeholder:text-[#525E57] focus:border-[#1B543E] focus:bg-white focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none"
                        />
                    </div>

                    <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex flex-1 gap-1 rounded-xl border border-[#DDD8CE] bg-[#F7F5F0] p-1 text-xs md:flex-initial">
                            {(
                                [
                                    { key: 'all', label: 'Semua' },
                                    { key: 'matic', label: 'Matic' },
                                    { key: 'manual', label: 'Manual' },
                                ] as const
                            ).map((item) => {
                                const active = transmissionFilter === item.key;
                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => setTransmissionFilter(item.key)}
                                        className={`min-h-10 flex-1 rounded-lg px-2.5 font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] md:flex-initial md:px-3 ${
                                            active ? 'bg-[#1B543E] text-white' : 'text-[#525E57] hover:bg-[#EAE6DC]'
                                        }`}
                                    >
                                        {item.label}
                                    </button>
                                );
                            })}
                        </div>

                        <button
                            type="button"
                            aria-pressed={onlyAvailable}
                            onClick={() => setOnlyAvailable((v) => !v)}
                            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] ${
                                onlyAvailable
                                    ? 'border-[#1B543E] bg-[#E7F2EC] text-[#143D2D]'
                                    : 'border-[#948D7E] bg-[#F7F5F0] text-[#1C2420] hover:bg-[#EAE6DC]'
                            }`}
                        >
                            <span
                                className={`size-2.5 rounded-full ${onlyAvailable ? 'bg-[#1B543E]' : 'bg-[#948D7E]'}`}
                            />
                            <span>Tersedia</span>
                        </button>
                    </div>
                </div>

                {shopError && !shopLoading ? (
                    <div className="mt-5">
                        <ErrorState
                            message={shopError}
                            onRetry={() => {
                                setShopLoading(true);
                                void loadShop();
                            }}
                        />
                    </div>
                ) : availError && !availLoading && displayUnits.length === 0 ? (
                    <div className="mt-5">
                        <ErrorState message={availError} onRetry={() => void loadAvailability(startOn, endOn)} />
                    </div>
                ) : (shopLoading || availLoading) && displayUnits.length === 0 ? (
                    <div
                        aria-busy="true"
                        aria-label="Memuat daftar armada"
                        className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
                    >
                        {Array.from({ length: 6 }).map((_, idx) => (
                            <div key={idx} className="overflow-hidden rounded-2xl border border-[#DDD8CE] bg-white">
                                <SkeletonBlock className="aspect-[16/10] w-full rounded-none bg-[#EAE6DC]" />
                                <div className="space-y-3 p-5">
                                    <SkeletonBlock className="h-5 w-2/3 bg-[#EAE6DC]" />
                                    <SkeletonBlock className="h-4 w-1/2 bg-[#EAE6DC]" />
                                    <SkeletonBlock className="h-11 w-full rounded-xl bg-[#EAE6DC]" />
                                </div>
                            </div>
                        ))}
                    </div>
                ) : filteredUnits.length === 0 ? (
                    <div className="mt-5">
                        <EmptyState
                            icon={<CarIcon className="size-6 text-[#1B543E]" />}
                            title="Tidak ada unit yang cocok"
                            description="Ubah kata kunci pencarian atau reset filter untuk melihat unit lain."
                            action={
                                hasActiveFilters ? (
                                    <button
                                        type="button"
                                        onClick={resetFilters}
                                        className="inline-flex min-h-11 items-center rounded-xl bg-[#1B543E] px-4 text-xs font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                                    >
                                        Reset Semua Filter
                                    </button>
                                ) : undefined
                            }
                        />
                    </div>
                ) : (
                    <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                        {filteredUnits.map((unit) => {
                            const available = unit.available;
                            return (
                                <article
                                    key={unit.id}
                                    className={`group flex flex-col overflow-hidden rounded-2xl border bg-white transition ${
                                        available
                                            ? 'border-[#DDD8CE] hover:border-[#1B543E]'
                                            : 'border-[#DDD8CE] bg-[#FAF9F6]'
                                    }`}
                                >
                                    <div className="relative overflow-hidden">
                                        <UnitPhoto
                                            photoUrl={unit.photo_url}
                                            name={unit.name}
                                            category={unit.category}
                                            className={`aspect-[16/10] w-full transition duration-300 ${
                                                available ? 'group-hover:scale-[1.02]' : 'grayscale-[30%] opacity-80'
                                            }`}
                                        />

                                        <div className="absolute top-3 left-3">
                                            <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#143D2D]/90 px-2.5 py-1 text-xs font-semibold text-white">
                                                {unit.category === 'mobil' ? (
                                                    <CarIcon className="size-3.5 text-[#F3C86A]" />
                                                ) : (
                                                    <MotorbikeIcon className="size-3.5 text-[#F3C86A]" />
                                                )}
                                                {categoryLabel(unit.category)} · {unit.year}
                                            </span>
                                        </div>

                                        <div className="absolute top-3 right-3">
                                            {available ? (
                                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B543E] px-2.5 py-1 text-xs font-bold text-[#D7E8DF]">
                                                    <span className="size-2 rounded-full bg-emerald-400" />
                                                    Tersedia
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 rounded-lg border border-[#948D7E] bg-white px-2.5 py-1 text-xs font-bold text-[#525E57]">
                                                    <LockIcon className="size-3 text-[#525E57]" />
                                                    Terbooking
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <div className="flex flex-1 flex-col p-4 sm:p-5">
                                        <h3 className="font-display text-lg leading-snug font-bold tracking-tight text-[#1C2420]">
                                            {unit.name}
                                        </h3>

                                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-semibold text-[#525E57]">
                                            <span className="rounded-md bg-[#F1EFE9] px-2 py-0.5">
                                                {transmissionLabel(unit.transmission)}
                                            </span>
                                            <span className="rounded-md bg-[#F1EFE9] px-2 py-0.5">
                                                {unit.seats} Kursi
                                            </span>
                                        </div>

                                        {unit.description && (
                                            <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-[#525E57]">
                                                {unit.description}
                                            </p>
                                        )}

                                        <div className="mt-auto pt-4">
                                            <div className="flex items-end justify-between rounded-xl border border-[#DDD8CE] bg-[#F7F5F0] px-3.5 py-2.5">
                                                <div>
                                                    <p className="text-xs font-medium text-[#525E57]">Per hari</p>
                                                    <p className="font-mono text-xs font-bold text-[#1C2420]">
                                                        {formatRupiah(unit.daily_price)}
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <p className="text-xs font-medium text-[#525E57]">
                                                        Total {Math.max(1, selectedDaysCount)} hari
                                                    </p>
                                                    <p className="font-mono text-base font-extrabold text-[#1B543E]">
                                                        {formatRupiah(unit.total_price)}
                                                    </p>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => openUnitModal(unit)}
                                                className={`mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-xl px-4 text-sm font-bold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] ${
                                                    available
                                                        ? 'bg-[#1B543E] text-white hover:bg-[#236B4F]'
                                                        : 'border border-[#948D7E] bg-white text-[#1C2420] hover:bg-[#F7F5F0]'
                                                }`}
                                            >
                                                {available ? 'Booking Unit' : 'Lihat Kalender Kosong'}
                                            </button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </section>

            {/* HOW IT WORKS: Clean hairline strip */}
            <section id="cara-booking" className="mt-12 scroll-mt-20 border-y border-[#D5CFC2] py-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-display text-xl font-extrabold tracking-tight text-[#1C2420] sm:text-2xl">
                        Cara Booking
                    </h2>
                    <Link
                        href="/cek-booking"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#948D7E] bg-white px-4 text-xs font-bold text-[#1B543E] transition hover:bg-[#F1EFE9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                    >
                        <SearchIcon className="size-4" />
                        Cek Status Booking
                    </Link>
                </div>

                <ol className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:divide-x lg:divide-[#D5CFC2]">
                    {[
                        {
                            step: '01',
                            title: 'Pilih Jadwal & Unit',
                            desc: 'Cek unit yang kosong sesuai tanggal dan jam sewa.',
                        },
                        {
                            step: '02',
                            title: 'Isi Data & e-KTP',
                            desc: 'Lengkapi data penyewa beserta foto KTP.',
                        },
                        {
                            step: '03',
                            title: 'Transfer & Upload',
                            desc: `Unggah bukti bayar dalam ${paymentWindow} menit.`,
                        },
                        {
                            step: '04',
                            title: 'Jadwal Terkunci',
                            desc: 'Admin verifikasi bukti bayar dan unit siap diambil.',
                        },
                    ].map((item, idx) => (
                        <li
                            key={item.step}
                            className={`flex flex-col ${idx === 0 ? 'lg:pr-6' : idx === 3 ? 'lg:pl-6' : 'lg:px-6'}`}
                        >
                            <span className="font-display text-2xl font-extrabold text-[#1B543E]">{item.step}</span>
                            <h3 className="font-display mt-2 text-base font-bold text-[#1C2420]">{item.title}</h3>
                            <p className="mt-1 text-xs leading-relaxed text-[#525E57]">{item.desc}</p>
                        </li>
                    ))}
                </ol>
            </section>

            {/* FAQ & GARAGE CONCIERGE */}
            <section className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="rounded-3xl border border-[#DDD8CE] bg-white p-5 sm:p-6 lg:col-span-7">
                    <h2 className="font-display text-lg font-extrabold tracking-tight text-[#1C2420] sm:text-xl">
                        Pertanyaan Umum
                    </h2>
                    <div className="mt-4 space-y-2">
                        {faqs.map((faq, index) => {
                            const isOpen = openFaq === index;
                            return (
                                <div
                                    key={faq.q}
                                    className={`rounded-2xl border transition ${
                                        isOpen
                                            ? 'border-[#1B543E] bg-[#F7F5F0]'
                                            : 'border-[#DDD8CE] bg-white hover:border-[#948D7E]'
                                    }`}
                                >
                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        onClick={() => setOpenFaq(isOpen ? null : index)}
                                        className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-left text-sm font-bold text-[#1C2420] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                                    >
                                        <span>{faq.q}</span>
                                        <ChevronDownIcon
                                            className={`size-4 shrink-0 text-[#1B543E] transition-transform ${
                                                isOpen ? 'rotate-180' : ''
                                            }`}
                                        />
                                    </button>
                                    {isOpen && (
                                        <p className="px-4 pb-3.5 text-xs leading-relaxed text-[#525E57]">{faq.a}</p>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="flex flex-col justify-between rounded-3xl border border-[#215943] bg-[#143D2D] p-5 text-white sm:p-6 lg:col-span-5">
                    <div>
                        <h2 className="font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
                            Lokasi & Kontak
                        </h2>

                        <dl className="mt-4 space-y-3.5 text-sm">
                            {(shopData?.address || sharedShop?.address) && (
                                <div className="flex items-start gap-3">
                                    <MapPinIcon className="mt-0.5 size-4 shrink-0 text-[#F3C86A]" />
                                    <div>
                                        <dt className="text-xs font-bold text-[#D7E8DF]">Alamat</dt>
                                        <dd className="mt-0.5 text-xs leading-relaxed text-white">
                                            {shopData?.address || sharedShop?.address}
                                        </dd>
                                    </div>
                                </div>
                            )}
                            <div className="flex items-start gap-3">
                                <ClockIcon className="mt-0.5 size-4 shrink-0 text-[#F3C86A]" />
                                <div>
                                    <dt className="text-xs font-bold text-[#D7E8DF]">Jam Buka</dt>
                                    <dd className="mt-0.5 text-xs text-white">
                                        Setiap hari, {openTime} – {closeTime} WIB
                                    </dd>
                                </div>
                            </div>
                            {(shopData?.whatsapp || sharedShop?.whatsapp) && (
                                <div className="flex items-start gap-3">
                                    <PhoneIcon className="mt-0.5 size-4 shrink-0 text-[#F3C86A]" />
                                    <div>
                                        <dt className="text-xs font-bold text-[#D7E8DF]">WhatsApp</dt>
                                        <dd className="mt-0.5 font-mono text-xs text-white">
                                            {shopData?.whatsapp || sharedShop?.whatsapp}
                                        </dd>
                                    </div>
                                </div>
                            )}
                            {shopData?.email && (
                                <div className="flex items-start gap-3">
                                    <MailIcon className="mt-0.5 size-4 shrink-0 text-[#F3C86A]" />
                                    <div>
                                        <dt className="text-xs font-bold text-[#D7E8DF]">Email</dt>
                                        <dd className="mt-0.5 text-xs text-white">{shopData.email}</dd>
                                    </div>
                                </div>
                            )}
                        </dl>
                    </div>

                    <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
                        {shopData?.maps_url && (
                            <a
                                href={shopData.maps_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 text-xs font-bold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A]"
                            >
                                <MapPinIcon className="size-4 text-[#F3C86A]" />
                                Buka Maps
                                <ExternalLinkIcon className="size-3.5 text-white/80" />
                            </a>
                        )}
                        {(shopData?.whatsapp || sharedShop?.whatsapp) && (
                            <a
                                href={`https://wa.me/${toWhatsAppNumber(shopData?.whatsapp || sharedShop?.whatsapp || '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#F3C86A] px-4 text-xs font-extrabold text-[#143D2D] transition hover:bg-[#F7D78C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A]"
                            >
                                <WhatsAppIcon className="size-4" />
                                Chat WhatsApp
                            </a>
                        )}
                    </div>
                </div>
            </section>

            {/* BOOKING MODAL */}
            <Modal
                open={Boolean(selectedUnit)}
                onClose={closeUnitModal}
                title={selectedUnit?.name ?? 'Booking Unit'}
                subtitle={
                    selectedUnit
                        ? `${categoryLabel(selectedUnit.category)} · ${transmissionLabel(selectedUnit.transmission)} · ${selectedUnit.seats} kursi · ${selectedUnit.year}`
                        : undefined
                }
                maxWidth="max-w-2xl"
                variant="sheet"
                tone="editorial"
                disableClose={submitting}
                footer={
                    selectedUnit ? (
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2 text-xs text-[#525E57]">
                                <span className="font-semibold">
                                    {formatRupiah(selectedUnit.daily_price)} × {Math.max(1, modalDays)} hari
                                </span>
                                <span className="font-mono text-base font-extrabold text-[#1B543E]">
                                    {formatRupiah(modalTotalPrice)}
                                </span>
                            </div>
                            <button
                                type="submit"
                                form="store-booking-form"
                                disabled={submitting || modalDays <= 0 || miniCalConflict}
                                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1B543E] px-5 text-sm font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {submitting ? 'Membuat Booking...' : `Buat Booking (${formatRupiah(modalTotalPrice)})`}
                            </button>
                        </div>
                    ) : undefined
                }
            >
                {selectedUnit && (
                    <form id="store-booking-form" onSubmit={(e) => void handleBookingSubmit(e)} className="space-y-5">
                        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-[#DDD8CE] bg-[#F7F5F0] p-3.5 sm:grid-cols-5">
                            <div className="overflow-hidden rounded-xl border border-[#DDD8CE] sm:col-span-2">
                                <UnitPhoto
                                    photoUrl={selectedUnit.photo_url}
                                    name={selectedUnit.name}
                                    category={selectedUnit.category}
                                    className="aspect-[4/3] w-full"
                                />
                            </div>
                            <div className="flex flex-col justify-between sm:col-span-3">
                                <div>
                                    <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-[#525E57]">
                                        {selectedUnit.plate_number && (
                                            <span className="rounded-md border border-[#948D7E] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#1C2420]">
                                                {selectedUnit.plate_number}
                                            </span>
                                        )}
                                        <span className="rounded-md bg-[#EAE6DC] px-2 py-0.5">
                                            {transmissionLabel(selectedUnit.transmission)}
                                        </span>
                                        <span className="rounded-md bg-[#EAE6DC] px-2 py-0.5">
                                            {selectedUnit.seats} Kursi
                                        </span>
                                        <span className="rounded-md bg-[#EAE6DC] px-2 py-0.5">{selectedUnit.year}</span>
                                    </div>
                                    {selectedUnit.description && (
                                        <p className="mt-2.5 text-xs leading-relaxed text-[#525E57]">
                                            {selectedUnit.description}
                                        </p>
                                    )}
                                </div>
                                <div className="mt-3 flex items-center justify-between rounded-xl border border-[#1B543E]/25 bg-[#E7F2EC] px-3.5 py-2">
                                    <p className="text-xs font-semibold text-[#143D2D]">Tarif per hari</p>
                                    <p className="font-mono text-sm font-extrabold text-[#143D2D]">
                                        {formatRupiah(selectedUnit.daily_price)}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <UnitMiniCalendar
                            unitId={selectedUnit.id}
                            startOn={modalStartOn}
                            endOn={modalEndOn}
                            refreshKey={calendarRefreshKey}
                            onConflictChange={setMiniCalConflict}
                            onSelectDate={handleMiniCalendarSelect}
                        />

                        {formError && (
                            <div
                                role="alert"
                                className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900"
                            >
                                <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-700" />
                                <span>{formError}</span>
                            </div>
                        )}

                        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                            <div>
                                <label htmlFor="modal-start" className="block text-xs font-bold text-[#525E57]">
                                    Mulai
                                </label>
                                <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                    <input
                                        id="modal-start"
                                        type="date"
                                        min={today}
                                        value={modalStartOn}
                                        onChange={(e) => {
                                            const next = e.target.value;
                                            setModalStartOn(next);
                                            if (next && modalEndOn < next) {
                                                setModalEndOn(next);
                                            }
                                        }}
                                        className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-medium text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                    />
                                </div>
                                <FieldError errors={fieldErrors.start_on} />
                            </div>
                            <div>
                                <label htmlFor="modal-end" className="block text-xs font-bold text-[#525E57]">
                                    Selesai
                                </label>
                                <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                    <input
                                        id="modal-end"
                                        type="date"
                                        min={modalStartOn || today}
                                        value={modalEndOn}
                                        onChange={(e) => setModalEndOn(e.target.value)}
                                        className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-medium text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                    />
                                </div>
                                <FieldError errors={fieldErrors.end_on} />
                            </div>
                            <div>
                                <label htmlFor="modal-pickup" className="block text-xs font-bold text-[#525E57]">
                                    Jam Ambil
                                </label>
                                <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                    <input
                                        id="modal-pickup"
                                        type="time"
                                        min={openTime}
                                        max={closeTime}
                                        value={modalPickupTime}
                                        onChange={(e) => setModalPickupTime(e.target.value)}
                                        className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-medium text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                    />
                                </div>
                                <FieldError errors={fieldErrors.pickup_time} />
                            </div>
                            <div>
                                <label htmlFor="modal-return" className="block text-xs font-bold text-[#525E57]">
                                    Jam Kembali
                                </label>
                                <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[#948D7E] bg-white px-3 transition focus-within:border-[#1B543E] focus-within:ring-2 focus-within:ring-[#1B543E]/25">
                                    <input
                                        id="modal-return"
                                        type="time"
                                        min={openTime}
                                        max={closeTime}
                                        value={modalReturnTime}
                                        onChange={(e) => setModalReturnTime(e.target.value)}
                                        className="min-h-11 w-full border-0 bg-transparent p-0 text-sm font-medium text-[#1C2420] focus:outline-none [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                                    />
                                </div>
                                <FieldError errors={fieldErrors.return_time} />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                                <label htmlFor="customer-name" className="block text-xs font-bold text-[#525E57]">
                                    Nama Lengkap (sesuai KTP) <span className="text-rose-700">*</span>
                                </label>
                                <input
                                    id="customer-name"
                                    type="text"
                                    autoComplete="name"
                                    required
                                    value={customerName}
                                    onChange={(e) => setCustomerName(e.target.value)}
                                    placeholder="Nama lengkap sesuai KTP"
                                    className="mt-1 min-h-11 w-full rounded-xl border border-[#948D7E] bg-white px-3 text-base text-[#1C2420] placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.customer_name} />
                            </div>

                            <div>
                                <label htmlFor="customer-phone" className="block text-xs font-bold text-[#525E57]">
                                    Nomor WhatsApp <span className="text-rose-700">*</span>
                                </label>
                                <input
                                    id="customer-phone"
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    required
                                    value={customerPhone}
                                    onChange={(e) => setCustomerPhone(e.target.value)}
                                    placeholder="08xxxxxxxxxx"
                                    className="mt-1 min-h-11 w-full rounded-xl border border-[#948D7E] bg-white px-3 text-base text-[#1C2420] placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.customer_phone} />
                            </div>

                            <div>
                                <label htmlFor="customer-email" className="block text-xs font-bold text-[#525E57]">
                                    Email <span className="font-normal text-[#525E57]">(opsional)</span>
                                </label>
                                <input
                                    id="customer-email"
                                    type="email"
                                    autoComplete="email"
                                    value={customerEmail}
                                    onChange={(e) => setCustomerEmail(e.target.value)}
                                    placeholder="email@domain.com"
                                    className="mt-1 min-h-11 w-full rounded-xl border border-[#948D7E] bg-white px-3 text-base text-[#1C2420] placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.customer_email} />
                            </div>

                            <div>
                                <label htmlFor="id-number" className="block text-xs font-bold text-[#525E57]">
                                    NIK KTP (16 digit) <span className="text-rose-700">*</span>
                                </label>
                                <input
                                    id="id-number"
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="off"
                                    maxLength={16}
                                    required
                                    value={idNumber}
                                    onChange={(e) => setIdNumber(e.target.value.replace(/\D/g, '').slice(0, 16))}
                                    placeholder="16 digit angka NIK"
                                    className="mt-1 min-h-11 w-full rounded-xl border border-[#948D7E] bg-white px-3 font-mono text-base text-[#1C2420] placeholder:font-sans placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.id_number} />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="identity-photo-input" className="block text-xs font-bold text-[#525E57]">
                                Foto e-KTP <span className="text-rose-700">*</span>{' '}
                                <span className="font-normal text-[#525E57]">(maks. 4 MB)</span>
                            </label>
                            <div className="mt-1.5 flex flex-col gap-3 sm:flex-row sm:items-center">
                                <label
                                    htmlFor="identity-photo-input"
                                    className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#948D7E] bg-[#F7F5F0] px-4 py-2.5 text-xs font-bold text-[#143D2D] transition hover:border-[#1B543E] hover:bg-[#E7F2EC]"
                                >
                                    <CameraIcon className="size-4 text-[#1B543E]" />
                                    <span>{identityPhoto ? 'Ganti Foto KTP' : 'Pilih / Foto KTP'}</span>
                                    <input
                                        id="identity-photo-input"
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        className="sr-only"
                                        onChange={(e) => handleIdentityPhotoChange(e.target.files?.[0] ?? null)}
                                    />
                                </label>

                                {identityPreviewUrl && (
                                    <div className="flex items-center gap-3 rounded-xl border border-[#DDD8CE] bg-white p-1.5 pr-3">
                                        <img
                                            src={identityPreviewUrl}
                                            alt="Preview KTP"
                                            className="h-12 w-20 rounded-lg border border-[#DDD8CE] object-cover"
                                        />
                                        <div className="min-w-0 text-xs">
                                            <p className="max-w-44 truncate font-semibold text-[#1C2420]">
                                                {identityPhoto?.name}
                                            </p>
                                            <button
                                                type="button"
                                                onClick={() => handleIdentityPhotoChange(null)}
                                                className="inline-flex min-h-11 items-center px-1 font-bold text-rose-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                                            >
                                                Hapus
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                            <FieldError errors={fieldErrors.identity_photo} />
                        </div>

                        <div>
                            <label htmlFor="booking-notes" className="block text-xs font-bold text-[#525E57]">
                                Catatan <span className="font-normal text-[#525E57]">(opsional)</span>
                            </label>
                            <textarea
                                id="booking-notes"
                                rows={2}
                                maxLength={500}
                                value={notes}
                                onChange={(e) => setNotes(e.target.value)}
                                placeholder="Contoh: Minta 2 helm atau titik antar"
                                className="mt-1 w-full rounded-xl border border-[#948D7E] bg-white px-3 py-2 text-base text-[#1C2420] placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.notes} />
                        </div>

                        <div className="rounded-2xl border border-[#DDD8CE] bg-[#F7F5F0] p-3.5">
                            <div className="flex items-start gap-2.5">
                                <label
                                    htmlFor="agree-terms"
                                    className="-m-2.5 flex size-11 shrink-0 cursor-pointer items-center justify-center"
                                >
                                    <input
                                        id="agree-terms"
                                        type="checkbox"
                                        checked={agreeTerms}
                                        onChange={(e) => setAgreeTerms(e.target.checked)}
                                        className="size-5 rounded border-[#948D7E] text-[#1B543E] focus:ring-[#1B543E]"
                                    />
                                </label>
                                <div className="flex-1 text-xs leading-relaxed text-[#1C2420]">
                                    <label htmlFor="agree-terms" className="cursor-pointer font-semibold">
                                        Saya menyetujui syarat & ketentuan sewa.
                                    </label>
                                    {termsLines.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setShowTerms((v) => !v)}
                                            className="mt-1 inline-flex min-h-11 items-center rounded-lg px-1 font-bold text-[#1B543E] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] lg:mt-0 lg:ml-1.5 lg:min-h-0"
                                        >
                                            {showTerms ? 'Tutup syarat' : 'Lihat syarat'}
                                        </button>
                                    )}
                                </div>
                            </div>

                            {showTerms && termsLines.length > 0 && (
                                <ul className="mt-3 list-disc space-y-1 border-t border-[#DDD8CE] pt-2.5 pl-5 text-xs text-[#525E57]">
                                    {termsLines.map((line, i) => (
                                        <li key={i}>{line}</li>
                                    ))}
                                </ul>
                            )}
                            <FieldError errors={fieldErrors.agree_terms} />
                        </div>

                        <p className="flex items-center gap-2 rounded-xl border border-[#1B543E]/25 bg-[#E7F2EC] px-3.5 py-2.5 text-xs font-medium text-[#143D2D]">
                            <ShieldCheckIcon className="size-4 shrink-0 text-[#1B543E]" />
                            <span>Jadwal otomatis ditahan {paymentWindow} menit untuk pembayaran.</span>
                        </p>
                    </form>
                )}
            </Modal>
        </PublicLayout>
    );
}
