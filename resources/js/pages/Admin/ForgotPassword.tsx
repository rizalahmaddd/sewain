import { Head, Link, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { AlertCircleIcon, ArrowLeftIcon, CheckCircleIcon, MailIcon } from '@/components/Icons';
import { ToastViewport } from '@/components/Toast';
import { FieldError, ShopLogo } from '@/components/Ui';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import type { SharedPageProps } from '@/types';

export default function AdminForgotPassword() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';

    const [email, setEmail] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (submitting) {
            return;
        }
        setError(null);
        setFieldErrors({});
        setSubmitting(true);

        try {
            const res = await apiRequest<{ message: string }>('/api/admin/password/forgot', {
                method: 'POST',
                body: { email: email.trim() },
            });
            setSuccessMessage(
                res.message || 'Jika email terdaftar, tautan reset password telah dikirim ke kotak masuk Anda.',
            );
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setFieldErrors(err.fieldErrors);
                    setError(err.message);
                } else {
                    setError(err.message);
                }
            } else {
                setError('Gagal mengirim permintaan reset password. Coba lagi.');
            }
        } finally {
            setSubmitting(false);
        }
    }

    return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-10">
            <Head title={`Lupa Password Admin | ${shopName}`} />
            <ToastViewport />

            <div className="w-full max-w-md">
                <div className="mb-4">
                    <Link
                        href="/admin/login"
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-200/60 hover:text-slate-900"
                    >
                        <ArrowLeftIcon className="size-4" />
                        Kembali ke Login
                    </Link>
                </div>

                <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                    <div className="flex items-center gap-3">
                        <ShopLogo name={shopName} logoUrl={props.shop?.logo_url} size="md" />
                        <div>
                            <p className="text-xs font-semibold text-emerald-700">Reset Password</p>
                            <h1 className="text-lg font-bold text-slate-900">Lupa Password Admin</h1>
                        </div>
                    </div>

                    <p className="mt-3 text-xs leading-relaxed text-slate-500">
                        Masukkan alamat email akun admin Anda. Kami akan mengirimkan tautan untuk mengatur ulang
                        password.
                    </p>

                    {successMessage && (
                        <div
                            role="status"
                            className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-900"
                        >
                            <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                            <span>{successMessage}</span>
                        </div>
                    )}

                    {error && (
                        <div
                            role="alert"
                            className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                        >
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
                        <div>
                            <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-700">
                                Email Admin
                            </label>
                            <input
                                id="forgot-email"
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

                        <button
                            type="submit"
                            disabled={submitting}
                            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60"
                        >
                            <MailIcon className="size-4" />
                            {submitting ? 'Mengirim...' : 'Kirim Tautan Reset'}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
