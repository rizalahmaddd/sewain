import { Head, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useState } from 'react';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { AlertCircleIcon, EditIcon, PlusIcon, RefreshIcon, TrashIcon, UsersIcon } from '@/components/Icons';
import { Modal } from '@/components/Modal';
import { toast } from '@/components/Toast';
import { EmptyState, ErrorState, FieldError, SkeletonBlock } from '@/components/Ui';
import { AdminLayout, useAdmin } from '@/layouts/AdminLayout';
import { ApiRequestError, apiRequest } from '@/lib/api';
import type { FieldErrors } from '@/lib/api';
import { formatDateTimeWIB } from '@/lib/format';
import type { AdminRole, AdminUser, SharedPageProps } from '@/types';

export default function AdminUsers() {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const { user: currentUser, loadingUser } = useAdmin();
    const isOwner = currentUser?.role === 'owner';

    const [users, setUsers] = useState<AdminUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [editingUser, setEditingUser] = useState<AdminUser | null>(null);
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [role, setRole] = useState<AdminRole>('staff');
    const [password, setPassword] = useState('');
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

    const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
    const [deleting, setDeleting] = useState(false);

    const fetchUsers = useCallback(async (signal?: AbortSignal) => {
        try {
            const res = await apiRequest<{ users: AdminUser[] }>('/api/admin/users', { auth: true, signal });
            setUsers(res.users ?? []);
            setError(null);
        } catch (err: unknown) {
            if (err instanceof DOMException && err.name === 'AbortError') {
                return;
            }
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal memuat daftar pengguna.';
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
        void fetchUsers(controller.signal);
        return () => controller.abort();
    }, [loadingUser, isOwner, fetchUsers]);

    function openCreateModal() {
        setEditingUser(null);
        setName('');
        setEmail('');
        setRole('staff');
        setPassword('');
        setFormError(null);
        setFieldErrors({});
        setModalOpen(true);
    }

    function openEditModal(target: AdminUser) {
        setEditingUser(target);
        setName(target.name);
        setEmail(target.email);
        setRole(target.role);
        setPassword('');
        setFormError(null);
        setFieldErrors({});
        setModalOpen(true);
    }

    async function handleSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (saving) {
            return;
        }
        setFormError(null);
        setFieldErrors({});
        setSaving(true);

        try {
            if (editingUser) {
                await apiRequest<{ user: AdminUser }>(`/api/admin/users/${editingUser.id}`, {
                    method: 'PUT',
                    auth: true,
                    body: {
                        name: name.trim(),
                        email: email.trim(),
                        role,
                    },
                });
                toast.success(`Data ${name.trim()} berhasil diperbarui.`);
            } else {
                await apiRequest<{ user: AdminUser }>('/api/admin/users', {
                    method: 'POST',
                    auth: true,
                    body: {
                        name: name.trim(),
                        email: email.trim(),
                        role,
                        password,
                    },
                });
                toast.success(`Pengguna ${name.trim()} berhasil ditambahkan.`);
            }
            setModalOpen(false);
            void fetchUsers();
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
                setFormError('Gagal menyimpan data pengguna.');
            }
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete() {
        if (!deleteTarget || deleting) {
            return;
        }
        setDeleting(true);
        try {
            await apiRequest(`/api/admin/users/${deleteTarget.id}`, {
                method: 'DELETE',
                auth: true,
            });
            toast.success(`Pengguna ${deleteTarget.name} berhasil dihapus.`);
            setDeleteTarget(null);
            void fetchUsers();
        } catch (err: unknown) {
            const msg = err instanceof ApiRequestError ? err.message : 'Gagal menghapus pengguna.';
            toast.error(msg);
            setDeleteTarget(null);
        } finally {
            setDeleting(false);
        }
    }

    return (
        <AdminLayout
            title="Pengguna Admin"
            subtitle="Kelola akses Owner dan Staff untuk operasional rental"
            ownerOnly
            actions={
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setLoading(true);
                            void fetchUsers();
                        }}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <RefreshIcon className="size-3.5 text-slate-500" />
                        Refresh
                    </button>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white shadow-xs hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                    >
                        <PlusIcon className="size-4" />
                        Tambah Pengguna
                    </button>
                </div>
            }
        >
            <Head title={`Pengguna Admin | ${shopName}`} />

            {loading || loadingUser ? (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4">
                    <SkeletonBlock className="h-12 w-full" />
                    <SkeletonBlock className="h-12 w-full" />
                    <SkeletonBlock className="h-12 w-full" />
                </div>
            ) : error ? (
                <ErrorState
                    message={error}
                    onRetry={() => {
                        setLoading(true);
                        void fetchUsers();
                    }}
                />
            ) : users.length === 0 ? (
                <EmptyState
                    icon={<UsersIcon className="size-6" />}
                    title="Belum ada pengguna lain"
                    description="Tambahkan staff untuk membantu verifikasi pembayaran dan operasional harian."
                />
            ) : (
                <>
                    <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs lg:block">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                                <tr>
                                    <th className="px-4 py-3 font-semibold">Nama</th>
                                    <th className="px-4 py-3 font-semibold">Email</th>
                                    <th className="px-4 py-3 font-semibold">Peran</th>
                                    <th className="px-4 py-3 font-semibold">Terdaftar</th>
                                    <th className="px-4 py-3 text-right font-semibold">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {users.map((u) => {
                                    const isSelf = currentUser?.id === u.id;
                                    return (
                                        <tr key={u.id} className="hover:bg-slate-50/70">
                                            <td className="px-4 py-3.5 font-semibold text-slate-900">
                                                {u.name}
                                                {isSelf && (
                                                    <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                                        Anda
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-slate-600">{u.email}</td>
                                            <td className="px-4 py-3.5">
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                                                        u.role === 'owner'
                                                            ? 'bg-emerald-50 text-emerald-800'
                                                            : 'bg-slate-100 text-slate-700'
                                                    }`}
                                                >
                                                    {u.role === 'owner' ? 'Owner' : 'Staff'}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3.5 text-slate-500">
                                                {u.created_at ? formatDateTimeWIB(u.created_at) : '-'}
                                            </td>
                                            <td className="px-4 py-3.5 text-right">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditModal(u)}
                                                        className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                                    >
                                                        <EditIcon className="size-3.5" />
                                                        Edit
                                                    </button>
                                                    {!isSelf && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteTarget(u)}
                                                            aria-label={`Hapus ${u.name}`}
                                                            className="inline-flex size-9 items-center justify-center rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                                                        >
                                                            <TrashIcon className="size-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:hidden">
                        {users.map((u) => {
                            const isSelf = currentUser?.id === u.id;
                            return (
                                <div key={u.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <p className="text-sm font-bold text-slate-900">
                                                {u.name}
                                                {isSelf && (
                                                    <span className="ml-2 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                                        Anda
                                                    </span>
                                                )}
                                            </p>
                                            <p className="truncate text-xs text-slate-500">{u.email}</p>
                                        </div>
                                        <span
                                            className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                                                u.role === 'owner'
                                                    ? 'bg-emerald-50 text-emerald-800'
                                                    : 'bg-slate-100 text-slate-700'
                                            }`}
                                        >
                                            {u.role === 'owner' ? 'Owner' : 'Staff'}
                                        </span>
                                    </div>
                                    <div className="mt-3 flex justify-end gap-2 border-t border-slate-100 pt-2.5">
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(u)}
                                            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                                        >
                                            <EditIcon className="size-3.5" />
                                            Edit
                                        </button>
                                        {!isSelf && (
                                            <button
                                                type="button"
                                                onClick={() => setDeleteTarget(u)}
                                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-rose-200 px-3.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                                            >
                                                <TrashIcon className="size-3.5" />
                                                Hapus
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

            <Modal
                open={modalOpen}
                onClose={() => !saving && setModalOpen(false)}
                title={editingUser ? `Edit Pengguna — ${editingUser.name}` : 'Tambah Pengguna Admin'}
                maxWidth="max-w-md"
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
                            form="user-form"
                            disabled={saving}
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-emerald-600 px-5 text-xs font-bold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-60 sm:flex-none"
                        >
                            {saving ? 'Menyimpan...' : editingUser ? 'Simpan Perubahan' : 'Tambah Pengguna'}
                        </button>
                    </div>
                }
            >
                <form id="user-form" onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
                    {formError && (
                        <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
                        >
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                            <span>{formError}</span>
                        </div>
                    )}

                    <div>
                        <label htmlFor="usr-name" className="block text-xs font-semibold text-slate-700">
                            Nama Lengkap <span className="text-rose-600">*</span>
                        </label>
                        <input
                            id="usr-name"
                            type="text"
                            autoComplete="name"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.name} />
                    </div>

                    <div>
                        <label htmlFor="usr-email" className="block text-xs font-semibold text-slate-700">
                            Email <span className="text-rose-600">*</span>
                        </label>
                        <input
                            id="usr-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        />
                        <FieldError errors={fieldErrors.email} />
                    </div>

                    <div>
                        <label htmlFor="usr-role" className="block text-xs font-semibold text-slate-700">
                            Peran (Role)
                        </label>
                        <select
                            id="usr-role"
                            value={role}
                            onChange={(e) => setRole(e.target.value as AdminRole)}
                            className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                        >
                            <option value="staff">Staff (Operasional booking & kalender)</option>
                            <option value="owner">Owner (Akses penuh termasuk pengaturan & unit)</option>
                        </select>
                        <FieldError errors={fieldErrors.role} />
                    </div>

                    {!editingUser && (
                        <div>
                            <label htmlFor="usr-password" className="block text-xs font-semibold text-slate-700">
                                Password Awal <span className="text-rose-600">*</span>
                            </label>
                            <input
                                id="usr-password"
                                type="password"
                                autoComplete="new-password"
                                required
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="mt-1 min-h-11 w-full rounded-xl border border-slate-300 px-3 text-base text-slate-900 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                            />
                            <FieldError errors={fieldErrors.password} />
                        </div>
                    )}
                </form>
            </Modal>

            <ConfirmDialog
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={() => void handleDelete()}
                title={`Hapus Pengguna ${deleteTarget?.name ?? ''}?`}
                description="Pengguna yang dihapus tidak akan bisa login lagi ke portal admin."
                confirmLabel="Hapus Pengguna"
                variant="danger"
                loading={deleting}
            />
        </AdminLayout>
    );
}
