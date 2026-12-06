import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { AlertCircleIcon, ArrowLeftIcon, EyeIcon, EyeOffIcon, LockIcon } from '@/components/Icons';
import { ToastViewport, toast } from '@/components/Toast';
import { FieldError, ShopLogo } from '@/components/Ui';
import { ApiRequestError, apiRequest, getAdminToken, setAdminToken } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import type { AdminUser, SharedPageProps } from '@/types';

export default function AdminLogin() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    useEffect(() => {
        if (getAdminToken()) {
            router.visit('/admin');
        }
    }, []);

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (submitting) {
            return;
        }
        setError(null);
        setFieldErrors({});
        setSubmitting(true);

        try {
            const res = await apiRequest<{ token: string; user: AdminUser }>('/api/admin/tokens', {
                method: 'POST',
                body: {
                    email: email.trim(),
                    password,
                },
            });
            setAdminToken(res.token);
            toast.success(`Selamat datang kembali, ${res.user.name}.`);
            router.visit('/admin');
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setFieldErrors(err.fieldErrors);
                    setError(err.message);
                } else {
                    setError(err.message);
                }
            } else {
                setError('Gagal masuk ke portal admin. Coba lagi.');
            }
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
            <Head title={`Masuk Admin | ${shopName}`} />
            <ToastViewport />

            <div className="w-full max-w-md">
                <div className="mb-4">
                    <Link
                        href="/"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
                    >
                        <ArrowLeftIcon className="size-4" />
                        Kembali ke Halaman Toko
                    </Link>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                    <div className="flex items-center gap-3">
                        <ShopLogo name={shopName} logoUrl={props.shop?.logo_url} size="md" />
                        <div>
                            <p className="text-xs font-semibold text-emerald-700">Portal Admin</p>
                            <h1 className="text-lg font-bold text-slate-900">{shopName}</h1>
                        </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                        Masuk untuk mengelola kalender sewa, verifikasi bukti pembayaran, dan armada kendaraan.
                    </p>

                    {error && (
                        <div
                            role="alert"
                            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                        >
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                            <span>{error}</span>
                        </div>
                    )}

                    {props.demo && (
                        <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
                            Demo: masuk dengan <strong>owner@sewain.solusikoding.com</strong> /{' '}
                            <strong>password</strong>. Semua data kembali seperti semula tiap jam.
                        </p>
                    )}

                    <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
                        <div>
                            <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
                                Email
                            </label>
                            <input
                                id="admin-email"
                                type="email"
                                required
                                autoComplete="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="admin@rental.id"
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.email} />
                        </div>

                        <div>
                            <div className="flex items-center justify-between">
                                <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                                    Password
                                </label>
                                <Link
                                    href="/admin/forgot-password"
                                    className="-my-2 inline-flex min-h-11 items-center rounded-lg px-1.5 text-xs font-semibold text-emerald-700 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:my-0 lg:min-h-0"
                                >
                                    Lupa password?
                                </Link>
                            </div>
                            <div className="relative mt-1">
                                <input
                                    id="admin-password"
                                    type={showPassword ? 'text' : 'password'}
                                    required
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="min-h-11 w-full rounded-xl border border-slate-300 pr-11 pl-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                    className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-r-xl text-slate-500 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600"
                                >
                                    {showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
                                </button>
                            </div>
                            <FieldError errors={fieldErrors.password} />
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60"
                        >
                            <LockIcon className="size-4" />
                            {submitting ? 'Memeriksa...' : 'Masuk ke Dashboard'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
