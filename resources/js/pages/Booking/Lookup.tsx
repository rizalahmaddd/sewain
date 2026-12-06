import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { AlertCircleIcon, ArrowLeftIcon, SearchIcon } from '@/components/Icons';
import { FieldError } from '@/components/Ui';
import { PublicLayout } from '@/layouts/PublicLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import type { SharedPageProps } from '@/types';

export default function BookingLookup() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';

    const [code, setCode] = useState('');
    const [phone, setPhone] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (submitting) {
            return;
        }
        setError(null);
        setFieldErrors({});

        const localErrors: FieldErrors = {};
        if (!code.trim()) {
            localErrors.code = ['Kode booking wajib diisi.'];
        }
        if (!phone.trim()) {
            localErrors.phone = ['Nomor WhatsApp/HP wajib diisi.'];
        }
        if (Object.keys(localErrors).length > 0) {
            setFieldErrors(localErrors);
            return;
        }

        setSubmitting(true);
        try {
            const res = await apiRequest<{ booking: { code: string } }>('/api/booking-lookups', {
                method: 'POST',
                body: {
                    code: code.trim().toUpperCase(),
                    phone: phone.trim(),
                },
            });
            router.visit(`/booking/${encodeURIComponent(res.booking.code)}`);
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setFieldErrors(err.fieldErrors);
                    setError(err.message);
                } else {
                    setError(err.message);
                }
            } else {
                setError('Gagal mencari booking. Coba lagi.');
            }
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <PublicLayout maxWidth="max-w-2xl">
            <Head title={`Cek Status Booking | ${shopName}`} />

            <div className="mb-5">
                <Link
                    href="/"
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#948D7E] bg-white px-3.5 text-xs font-bold text-[#1C2420] transition hover:bg-[#F1EFE9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                >
                    <ArrowLeftIcon className="size-4 text-[#1B543E]" />
                    Beranda
                </Link>
            </div>

            <div className="mx-auto max-w-md overflow-hidden rounded-3xl border border-[#DDD8CE] bg-white">
                <div className="bg-[#143D2D] px-6 py-5 text-white">
                    <h1 className="font-display text-xl font-extrabold tracking-tight text-white">
                        Cek Status Booking
                    </h1>
                    <p className="mt-1 text-xs text-[#D7E8DF]">Masukkan kode booking dan nomor WhatsApp Anda.</p>
                </div>

                <div className="p-6">
                    {error && (
                        <div
                            role="alert"
                            className="mb-4 flex items-start gap-2 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900"
                        >
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-700" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                        <div>
                            <label htmlFor="lookup-code" className="block text-xs font-bold text-[#525E57]">
                                Kode Booking <span className="text-rose-700">*</span>
                            </label>
                            <input
                                id="lookup-code"
                                type="text"
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                required
                                value={code}
                                onChange={(e) => setCode(e.target.value.toUpperCase())}
                                placeholder="Misal: BK-7Q2M9XKD"
                                className="mt-1.5 min-h-12 w-full rounded-xl border border-[#948D7E] bg-white px-4 font-mono text-base font-bold tracking-wider text-[#1C2420] uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal placeholder:normal-case placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none"
                            />
                            <FieldError errors={fieldErrors.code} />
                        </div>

                        <div>
                            <label htmlFor="lookup-phone" className="block text-xs font-bold text-[#525E57]">
                                Nomor WhatsApp <span className="text-rose-700">*</span>
                            </label>
                            <input
                                id="lookup-phone"
                                type="tel"
                                inputMode="tel"
                                autoComplete="tel"
                                required
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="08xxxxxxxxxx"
                                className="mt-1.5 min-h-12 w-full rounded-xl border border-[#948D7E] bg-white px-4 text-base text-[#1C2420] placeholder:text-[#525E57]/75 focus:border-[#1B543E] focus:ring-2 focus:ring-[#1B543E]/25 focus:outline-none"
                            />
                            <FieldError errors={fieldErrors.phone} />
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1B543E] px-5 text-sm font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] disabled:opacity-60"
                        >
                            <SearchIcon className="size-4" />
                            <span>{submitting ? 'Mencari...' : 'Cari Booking'}</span>
                        </button>
                    </form>

                    <p className="mt-5 text-center text-xs text-[#525E57]">
                        Belum pesan?{' '}
                        <Link
                            href="/#armada"
                            className="font-bold text-[#1B543E] underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                        >
                            Lihat armada
                        </Link>
                    </p>
                </div>
            </div>
        </PublicLayout>
    );
}
