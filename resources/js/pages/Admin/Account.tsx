import { Head, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { AlertCircleIcon, EyeIcon, EyeOffIcon, KeyIcon, UserIcon } from '@/components/Icons';
import { toast } from '@/components/Toast';
import { FieldError, SkeletonBlock } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import type { AdminUser, SharedPageProps } from '@/types';

export default function AdminAccount() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user, loadingUser, setUser } = useAdmin();

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [savingProfile, setSavingProfile] = useState(false);
    const [profileError, setProfileError] = useState<string | null>(null);
    const [profileFieldErrors, setProfileFieldErrors] = useState<FieldErrors>({});

    const [currentPassword, setCurrentPassword] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirmation, setPasswordConfirmation] = useState('');
    const [showPasswords, setShowPasswords] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);
    const [passwordError, setPasswordError] = useState<string | null>(null);
    const [passwordFieldErrors, setPasswordFieldErrors] = useState<FieldErrors>({});

    useEffect(() => {
        if (user) {
            setName(user.name);
            setEmail(user.email);
        }
    }, [user]);

    async function handleProfileSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (savingProfile) {
            return;
        }
        setProfileError(null);
        setProfileFieldErrors({});
        setSavingProfile(true);

        try {
            const res = await apiRequest<{ user: AdminUser }>('/api/admin/account', {
                method: 'PUT',
                auth: true,
                body: {
                    name: name.trim(),
                    email: email.trim(),
                },
            });
            setUser(res.user);
            toast.success('Profil akun berhasil diperbarui.');
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setProfileFieldErrors(err.fieldErrors);
                    setProfileError(err.message);
                } else {
                    setProfileError(err.message);
                    toast.error(err.message);
                }
            } else {
                setProfileError('Gagal memperbarui profil.');
            }
        } finally {
            setSavingProfile(false);
        }
    }

    async function handlePasswordSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (savingPassword) {
            return;
        }
        setPasswordError(null);
        setPasswordFieldErrors({});
        setSavingPassword(true);

        try {
            await apiRequest('/api/admin/account/password', {
                method: 'PUT',
                auth: true,
                body: {
                    current_password: currentPassword,
                    password,
                    password_confirmation: passwordConfirmation,
                },
            });
            setCurrentPassword('');
            setPassword('');
            setPasswordConfirmation('');
            toast.success('Password berhasil diubah. Sesi perangkat lain telah dikeluarkan.');
        } catch (err: unknown) {
            if (err instanceof ApiRequestError) {
                if (err.status === 422) {
                    setPasswordFieldErrors(err.fieldErrors);
                    setPasswordError(err.message);
                } else {
                    setPasswordError(err.message);
                    toast.error(err.message);
                }
            } else {
                setPasswordError('Gagal mengubah password.');
            }
        } finally {
            setSavingPassword(false);
        }
    }

    return (
        <AdminLayout title="Akun Saya" subtitle="Perbarui informasi profil dan keamanan password Anda">
            <Head title={`Akun Saya | ${shopName}`} />

            {loadingUser && !user ? (
                <div className="mx-auto max-w-2xl space-y-6">
                    <SkeletonBlock className="h-56 rounded-2xl" />
                    <SkeletonBlock className="h-64 rounded-2xl" />
                </div>
            ) : (
                <div className="mx-auto max-w-2xl space-y-6">
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                                    <UserIcon className="size-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-slate-900">Profil Pengguna</h2>
                                    <p className="text-xs text-slate-500">
                                        Peran Anda:{' '}
                                        <strong className="uppercase text-slate-800">
                                            {user?.role === 'owner' ? 'Owner' : 'Staff'}
                                        </strong>
                                    </p>
                                </div>
                            </div>
                        </div>

                        {profileError && (
                            <div
                                role="alert"
                                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                            >
                                <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                                <span>{profileError}</span>
                            </div>
                        )}

                        <form onSubmit={(e) => void handleProfileSubmit(e)} className="mt-4 space-y-4">
                            <div>
                                <label htmlFor="acc-name" className="block text-xs font-semibold text-slate-700">
                                    Nama Lengkap
                                </label>
                                <input
                                    id="acc-name"
                                    type="text"
                                    autoComplete="name"
                                    required
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={profileFieldErrors.name} />
                            </div>

                            <div>
                                <label htmlFor="acc-email" className="block text-xs font-semibold text-slate-700">
                                    Email
                                </label>
                                <input
                                    id="acc-email"
                                    type="email"
                                    autoComplete="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={profileFieldErrors.email} />
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={savingProfile}
                                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60 sm:w-auto"
                                >
                                    {savingProfile ? 'Menyimpan...' : 'Simpan Profil'}
                                </button>
                            </div>
                        </form>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                                <div className="flex size-10 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                                    <KeyIcon className="size-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-slate-900">Ubah Password</h2>
                                    <p className="text-xs text-slate-500">
                                        Setelah diubah, sesi login di perangkat lain akan otomatis keluar.
                                    </p>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowPasswords((v) => !v)}
                                className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:min-h-9 lg:px-2.5"
                            >
                                {showPasswords ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
                                {showPasswords ? 'Sembunyikan' : 'Tampilkan'}
                            </button>
                        </div>

                        {passwordError && (
                            <div
                                role="alert"
                                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                            >
                                <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                                <span>{passwordError}</span>
                            </div>
                        )}

                        <form onSubmit={(e) => void handlePasswordSubmit(e)} className="mt-4 space-y-4">
                            <div>
                                <label htmlFor="acc-cur-pw" className="block text-xs font-semibold text-slate-700">
                                    Password Saat Ini
                                </label>
                                <input
                                    id="acc-cur-pw"
                                    type={showPasswords ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    required
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={passwordFieldErrors.current_password} />
                            </div>

                            <div>
                                <label htmlFor="acc-new-pw" className="block text-xs font-semibold text-slate-700">
                                    Password Baru
                                </label>
                                <input
                                    id="acc-new-pw"
                                    type={showPasswords ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={passwordFieldErrors.password} />
                            </div>

                            <div>
                                <label htmlFor="acc-conf-pw" className="block text-xs font-semibold text-slate-700">
                                    Konfirmasi Password Baru
                                </label>
                                <input
                                    id="acc-conf-pw"
                                    type={showPasswords ? 'text' : 'password'}
                                    autoComplete="new-password"
                                    required
                                    value={passwordConfirmation}
                                    onChange={(e) => setPasswordConfirmation(e.target.value)}
                                    className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                                />
                                <FieldError errors={passwordFieldErrors.password_confirmation} />
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={savingPassword}
                                    className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-5 text-xs font-bold text-white hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60 sm:w-auto"
                                >
                                    {savingPassword ? 'Memproses...' : 'Perbarui Password'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}
        </AdminLayout>
    );
}
