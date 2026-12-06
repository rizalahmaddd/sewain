import { Head, router, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircleIcon, CameraIcon, PlusIcon, TrashIcon } from '@/components/Icons';
import { toast } from '@/components/Toast';
import { ErrorState, FieldError, ShopLogo, SkeletonBlock } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import type { BankAccount, FullShop, SharedPageProps } from '@/types';

export default function AdminSettings() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user, loadingUser } = useAdmin();
    const isOwner = user?.role === 'owner';

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [name, setName] = useState('');
    const [tagline, setTagline] = useState('');
    const [description, setDescription] = useState('');
    const [whatsapp, setWhatsapp] = useState('');
    const [email, setEmail] = useState('');
    const [address, setAddress] = useState('');
    const [mapsUrl, setMapsUrl] = useState('');
    const [openTime, setOpenTime] = useState('07:00');
    const [closeTime, setCloseTime] = useState('21:00');
    const [paymentWindowMinutes, setPaymentWindowMinutes] = useState('120');
    const [terms, setTerms] = useState('');
    const [pickupInstructions, setPickupInstructions] = useState('');
    const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);

    const [existingLogoUrl, setExistingLogoUrl] = useState<string | null>(null);
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoPreviewUrl, setLogoPreviewUrl] = useState<string | null>(null);

    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    const fetchSettings = useCallback(async (signal?: AbortSignal) => {
        try {
            const res = await apiRequest<{ shop: FullShop }>('/api/admin/settings', { auth: true, signal });
            const s = res.shop;
            setName(s.name ?? '');
            setTagline(s.tagline ?? '');
            setDescription(s.description ?? '');
            setWhatsapp(s.whatsapp ?? '');
            setEmail(s.email ?? '');
            setAddress(s.address ?? '');
            setMapsUrl(s.maps_url ?? '');
            setOpenTime(s.open_time ?? '07:00');
            setCloseTime(s.close_time ?? '21:00');
            setPaymentWindowMinutes(String(s.payment_window_minutes ?? 120));
            setTerms(s.terms ?? '');
            setPickupInstructions(s.pickup_instructions ?? '');
            setBankAccounts(Array.isArray(s.bank_accounts) ? s.bank_accounts : []);
            setExistingLogoUrl(s.logo_url ?? null);
            setError(null);
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                return;
            }
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal memuat pengaturan toko.';
            setError(msg);
        } finally {
            if (!signal?.aborted) {
                setLoading(false);
            }
        }
    }, []);

    useEffect(() => {
        if (loadingUser || !isOwner) {
            return;
        }
        const controller = new AbortController();
        setLoading(true);
        void fetchSettings(controller.signal);
        return () => controller.abort();
    }, [loadingUser, isOwner, fetchSettings]);

    useEffect(() => {
        return () => {
            if (logoPreviewUrl) {
                URL.revokeObjectURL(logoPreviewUrl);
            }
        };
    }, [logoPreviewUrl]);

    function handleLogoChange(file: File | null) {
        if (logoPreviewUrl) {
            URL.revokeObjectURL(logoPreviewUrl);
            setLogoPreviewUrl(null);
        }
        setLogoFile(file);
        if (file) {
            setLogoPreviewUrl(URL.createObjectURL(file));
        }
    }

    function addBankRow() {
        setBankAccounts((prev) => [...prev, { bank: '', account_number: '', account_name: '' }]);
    }

    function updateBankRow(index: number, field: keyof BankAccount, value: string) {
        setBankAccounts((prev) => prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)));
    }

    function removeBankRow(index: number) {
        setBankAccounts((prev) => prev.filter((_, idx) => idx !== index));
    }

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (saving) {
            return;
        }
        setFormError(null);
        setFieldErrors({});

        const cleanBanks = bankAccounts
            .map((b) => ({
                bank: b.bank.trim(),
                account_number: b.account_number.trim(),
                account_name: b.account_name.trim(),
            }))
            .filter((b) => b.bank || b.account_number || b.account_name);

        const fd = new FormData();
        fd.append('name', name.trim());
        fd.append('tagline', tagline.trim());
        fd.append('description', description.trim());
        fd.append('whatsapp', whatsapp.trim());
        fd.append('email', email.trim());
        fd.append('address', address.trim());
        fd.append('maps_url', mapsUrl.trim());
        fd.append('open_time', openTime);
        fd.append('close_time', closeTime);
        fd.append('payment_window_minutes', paymentWindowMinutes);
        fd.append('terms', terms);
        fd.append('pickup_instructions', pickupInstructions);
        fd.append('bank_accounts', JSON.stringify(cleanBanks));
        if (logoFile) {
            fd.append('logo', logoFile);
        }

        setSaving(true);
        try {
            const res = await apiRequest<{ shop: FullShop }>('/api/admin/settings', {
                method: 'POST',
                formData: fd,
                auth: true,
            });
            setExistingLogoUrl(res.shop.logo_url ?? null);
            setLogoFile(null);
            if (logoPreviewUrl) {
                URL.revokeObjectURL(logoPreviewUrl);
                setLogoPreviewUrl(null);
            }
            toast.success('Pengaturan toko berhasil disimpan.');
            router.reload({ only: ['shop', 'name'] });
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
                setFormError('Gagal menyimpan pengaturan.');
            }
        } finally {
            setSaving(false);
        }
    }

    return (
        <AdminLayout
            title="Pengaturan Toko"
            subtitle="Atur profil bisnis, jam operasional, rekening transfer, dan syarat sewa"
            ownerOnly
        >
            <Head title={`Pengaturan Toko | ${shopName}`} />

            {loading || loadingUser ? (
                <div className="space-y-4">
                    <SkeletonBlock className="h-56 rounded-2xl" />
                    <SkeletonBlock className="h-44 rounded-2xl" />
                    <SkeletonBlock className="h-44 rounded-2xl" />
                </div>
            ) : error ? (
                <ErrorState
                    message={error}
                    onRetry={() => {
                        setLoading(true);
                        void fetchSettings();
                    }}
                />
            ) : (
                <form onSubmit={(e) => void handleSubmit(e)} className="mx-auto max-w-4xl space-y-6">
                    {formError && (
                        <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
                        >
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                            <span>{formError}</span>
                        </div>
                    )}

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="text-sm font-bold text-slate-900">Profil Toko & Kontak</h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Ditampilkan di halaman depan storefront dan bukti booking pelanggan.
                        </p>

                        <div className="mt-4 flex flex-wrap items-center gap-4 border-b border-slate-100 pb-4">
                            <ShopLogo name={name || shopName} logoUrl={logoPreviewUrl ?? existingLogoUrl} size="lg" />
                            <div>
                                <label
                                    htmlFor="set-logo-input"
                                    className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    <CameraIcon className="size-4 text-emerald-600" />
                                    <span>{logoFile ? 'Ganti Logo' : 'Unggah Logo Toko'}</span>
                                    <input
                                        id="set-logo-input"
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        className="sr-only"
                                        onChange={(e) => handleLogoChange(e.target.files?.[0] ?? null)}
                                    />
                                </label>
                                <p className="mt-1 text-[11px] text-slate-500">
                                    JPG, PNG, atau WebP (rasio persegi disarankan)
                                </p>
                                <FieldError errors={fieldErrors.logo} />
                            </div>
                        </div>

                        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="set-name" className="block text-xs font-semibold text-slate-700">
                                    Nama Rental / Toko <span className="text-rose-600">*</span>
                                </label>
                                <input
                                    id="set-name"
                                    type="text"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.name} />
                            </div>
                            <div>
                                <label htmlFor="set-tagline" className="block text-xs font-semibold text-slate-700">
                                    Tagline
                                </label>
                                <input
                                    id="set-tagline"
                                    type="text"
                                    value={tagline}
                                    onChange={(e) => setTagline(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.tagline} />
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="set-desc" className="block text-xs font-semibold text-slate-700">
                                    Deskripsi Singkat
                                </label>
                                <textarea
                                    id="set-desc"
                                    rows={2}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.description} />
                            </div>
                            <div>
                                <label htmlFor="set-wa" className="block text-xs font-semibold text-slate-700">
                                    Nomor WhatsApp Toko
                                </label>
                                <input
                                    id="set-wa"
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    value={whatsapp}
                                    onChange={(e) => setWhatsapp(e.target.value)}
                                    placeholder="62812xxxxxxxx"
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.whatsapp} />
                            </div>
                            <div>
                                <label htmlFor="set-email" className="block text-xs font-semibold text-slate-700">
                                    Email Toko
                                </label>
                                <input
                                    id="set-email"
                                    type="email"
                                    autoComplete="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.email} />
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="set-address" className="block text-xs font-semibold text-slate-700">
                                    Alamat Garasi
                                </label>
                                <textarea
                                    id="set-address"
                                    rows={2}
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.address} />
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="set-maps" className="block text-xs font-semibold text-slate-700">
                                    Link Google Maps
                                </label>
                                <input
                                    id="set-maps"
                                    type="url"
                                    value={mapsUrl}
                                    onChange={(e) => setMapsUrl(e.target.value)}
                                    placeholder="https://maps.google.com/..."
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.maps_url} />
                            </div>
                        </div>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="text-sm font-bold text-slate-900">Jam Operasional (WIB)</h2>
                        <p className="mt-0.5 text-xs text-slate-500">
                            Membatasi pilihan jam ambil & kembali pada formulir booking pelanggan.
                        </p>

                        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label htmlFor="set-open" className="block text-xs font-semibold text-slate-700">
                                    Jam Buka
                                </label>
                                <input
                                    id="set-open"
                                    type="time"
                                    required
                                    value={openTime}
                                    onChange={(e) => setOpenTime(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.open_time} />
                            </div>
                            <div>
                                <label htmlFor="set-close" className="block text-xs font-semibold text-slate-700">
                                    Jam Tutup
                                </label>
                                <input
                                    id="set-close"
                                    type="time"
                                    required
                                    value={closeTime}
                                    onChange={(e) => setCloseTime(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.close_time} />
                            </div>
                        </div>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-bold text-slate-900">Pembayaran & Rekening Bank</h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Rekening tujuan transfer yang ditampilkan ke pelanggan setelah booking dibuat.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={addBankRow}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                            >
                                <PlusIcon className="size-4" />
                                Tambah Rekening
                            </button>
                        </div>

                        <div className="mt-4 max-w-xs">
                            <label htmlFor="set-window" className="block text-xs font-semibold text-slate-700">
                                Batas Waktu Pembayaran (menit)
                            </label>
                            <input
                                id="set-window"
                                type="number"
                                inputMode="numeric"
                                min={10}
                                max={1440}
                                required
                                value={paymentWindowMinutes}
                                onChange={(e) => setPaymentWindowMinutes(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.payment_window_minutes} />
                        </div>

                        <div className="mt-4 space-y-3">
                            {bankAccounts.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4 text-center text-xs text-slate-500">
                                    Belum ada rekening bank. Klik &ldquo;Tambah Rekening&rdquo; untuk menambahkan.
                                </p>
                            ) : (
                                bankAccounts.map((acc, idx) => (
                                    <div
                                        key={idx}
                                        className="grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-end"
                                    >
                                        <div className="sm:col-span-3">
                                            <label
                                                htmlFor={`bank-name-${idx}`}
                                                className="block text-[11px] font-semibold text-slate-600"
                                            >
                                                Nama Bank
                                            </label>
                                            <input
                                                id={`bank-name-${idx}`}
                                                type="text"
                                                value={acc.bank}
                                                onChange={(e) => updateBankRow(idx, 'bank', e.target.value)}
                                                placeholder="BCA"
                                                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                            />
                                        </div>
                                        <div className="sm:col-span-4">
                                            <label
                                                htmlFor={`bank-num-${idx}`}
                                                className="block text-[11px] font-semibold text-slate-600"
                                            >
                                                No. Rekening
                                            </label>
                                            <input
                                                id={`bank-num-${idx}`}
                                                type="text"
                                                inputMode="numeric"
                                                value={acc.account_number}
                                                onChange={(e) => updateBankRow(idx, 'account_number', e.target.value)}
                                                placeholder="8730123456"
                                                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 font-mono text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                            />
                                        </div>
                                        <div className="sm:col-span-4">
                                            <label
                                                htmlFor={`bank-holder-${idx}`}
                                                className="block text-[11px] font-semibold text-slate-600"
                                            >
                                                Atas Nama
                                            </label>
                                            <input
                                                id={`bank-holder-${idx}`}
                                                type="text"
                                                value={acc.account_name}
                                                onChange={(e) => updateBankRow(idx, 'account_name', e.target.value)}
                                                placeholder="PT Jogja Trans"
                                                className="mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                            />
                                        </div>
                                        <div className="sm:col-span-1 sm:text-right">
                                            <button
                                                type="button"
                                                onClick={() => removeBankRow(idx)}
                                                aria-label="Hapus rekening"
                                                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-rose-600 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 sm:size-11 sm:px-0"
                                            >
                                                <TrashIcon className="size-4" />
                                                <span className="sm:hidden">Hapus Rekening</span>
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                            <FieldError errors={fieldErrors.bank_accounts} />
                        </div>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <h2 className="text-sm font-bold text-slate-900">Syarat & Instruksi Pengambilan</h2>
                        <div className="mt-4 space-y-4">
                            <div>
                                <label htmlFor="set-terms" className="block text-xs font-semibold text-slate-700">
                                    Syarat & Ketentuan Sewa{' '}
                                    <span className="font-normal text-slate-500">(1 poin per baris)</span>
                                </label>
                                <textarea
                                    id="set-terms"
                                    rows={4}
                                    value={terms}
                                    onChange={(e) => setTerms(e.target.value)}
                                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.terms} />
                            </div>
                            <div>
                                <label htmlFor="set-pickup" className="block text-xs font-semibold text-slate-700">
                                    Instruksi Pengambilan Unit
                                </label>
                                <textarea
                                    id="set-pickup"
                                    rows={3}
                                    value={pickupInstructions}
                                    onChange={(e) => setPickupInstructions(e.target.value)}
                                    placeholder="Bawa e-KTP asli dan tunjukkan kode booking saat tiba di garasi..."
                                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={fieldErrors.pickup_instructions} />
                            </div>
                        </div>
                    </section>

                    <div className="sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 flex justify-end rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-md backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-emerald-600 px-6 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60 sm:w-auto"
                        >
                            {saving ? 'Menyimpan Pengaturan...' : 'Simpan Semua Pengaturan'}
                        </button>
                    </div>
                </form>
            )}
        </AdminLayout>
    );
}
