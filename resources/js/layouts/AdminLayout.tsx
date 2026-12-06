import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import {
    ActivityIcon,
    BanknoteIcon,
    BarChartIcon,
    CalendarIcon,
    CarIcon,
    CloseIcon,
    ContactIcon,
    ExternalLinkIcon,
    LayoutDashboardIcon,
    LockIcon,
    LogOutIcon,
    MenuIcon,
    ReceiptIcon,
    SettingsIcon,
    UserIcon,
    UsersIcon,
    WalletIcon,
} from '@/components/Icons';
import { ToastViewport, toast } from '@/components/Toast';
import { ShopLogo, SkeletonBlock } from '@/components/Ui';
import { ApiRequestError, apiRequest, clearAdminToken, getAdminToken } from '@/lib/api';
import type { AdminUser, BookingCounts, SharedPageProps } from '@/types';

interface AdminState {
    user: AdminUser | null;
    loadingUser: boolean;
    counts: BookingCounts | null;
    token: string | null;
}

// Pages call useAdmin() before rendering <AdminLayout>, so this lives in a
// module store instead of React context; a context would hand them its defaults.
let adminState: AdminState = { user: null, loadingUser: true, counts: null, token: null };
const listeners = new Set<() => void>();

function setAdminState(patch: Partial<AdminState>) {
    adminState = { ...adminState, ...patch };
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function setUser(user: AdminUser) {
    setAdminState({ user, token: getAdminToken() });
}

async function refreshUser() {
    if (!getAdminToken()) {
        return;
    }
    try {
        const data = await apiRequest<{ user: AdminUser }>('/api/admin/me', { auth: true });
        setUser(data.user);
    } catch (err: unknown) {
        if (err instanceof ApiRequestError && err.status !== 401) {
            toast.error(err.message);
        }
    } finally {
        setAdminState({ loadingUser: false });
    }
}

async function refreshCounts() {
    if (!getAdminToken()) {
        return;
    }
    try {
        const data = await apiRequest<BookingCounts>('/api/admin/bookings/counts', { auth: true });
        setAdminState({ counts: data });
    } catch {
        // The badge is cosmetic; a failed refresh keeps the last value.
    }
}

function resetAdmin() {
    setAdminState({ user: null, loadingUser: true, counts: null, token: null });
}

export function useAdmin() {
    const state = useSyncExternalStore(
        subscribe,
        () => adminState,
        () => adminState,
    );

    return {
        user: state.user,
        loadingUser: state.loadingUser,
        counts: state.counts,
        refreshCounts,
        refreshUser,
        setUser,
    };
}

interface NavItem {
    href: string;
    label: string;
    match: (url: string) => boolean;
    icon: (props: { className?: string }) => ReactNode;
    ownerOnly?: boolean;
    badge?: number;
}

interface NavSection {
    title: string;
    items: NavItem[];
}

interface AdminLayoutProps {
    title: string;
    subtitle?: string;
    actions?: ReactNode;
    ownerOnly?: boolean;
    children: ReactNode;
}

export function AdminLayout({ title, subtitle, actions, ownerOnly = false, children }: AdminLayoutProps) {
    const { url, props } = usePage<SharedPageProps>();
    const sharedShop = props.shop;
    const appName = typeof props.name === 'string' && props.name.trim() !== '' ? props.name : 'Jogja Trans Rental';
    const shopName = sharedShop?.name || appName;

    const [authorized, setAuthorized] = useState(false);
    const { user, loadingUser, counts } = useAdmin();
    const [drawerOpen, setDrawerOpen] = useState(false);
    const [loggingOut, setLoggingOut] = useState(false);

    useEffect(() => {
        const token = getAdminToken();
        if (!token) {
            resetAdmin();
            router.visit('/admin/login');
            return;
        }
        setAuthorized(true);
        if (adminState.token !== token || !adminState.user) {
            setAdminState({ loadingUser: true });
            void refreshUser();
        } else {
            setAdminState({ loadingUser: false });
        }
        void refreshCounts();
    }, []);

    useEffect(() => {
        setDrawerOpen(false);
    }, [url]);

    useEffect(() => {
        if (!drawerOpen) {
            return;
        }
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setDrawerOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [drawerOpen]);

    async function handleLogout() {
        if (loggingOut) {
            return;
        }
        setLoggingOut(true);
        try {
            await apiRequest('/api/admin/tokens', { method: 'DELETE', auth: true });
        } catch {
            // Always clear token locally on logout
        } finally {
            resetAdmin();
            clearAdminToken();
            router.visit('/admin/login');
        }
    }

    if (!authorized) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
                <div className="w-full max-w-sm space-y-3 rounded-2xl border border-slate-200 bg-white p-6">
                    <SkeletonBlock className="h-5 w-40" />
                    <SkeletonBlock className="h-4 w-full" />
                    <SkeletonBlock className="h-4 w-2/3" />
                </div>
            </div>
        );
    }

    const currentPath = url.split('?')[0] ?? '/admin';
    const isOwner = user?.role === 'owner';

    const navSections: NavSection[] = [
        {
            title: 'Operasional',
            items: [
                {
                    href: '/admin',
                    label: 'Dashboard',
                    match: (path) => path === '/admin' || path === '/admin/',
                    icon: (p) => <LayoutDashboardIcon {...p} />,
                },
                {
                    href: '/admin/calendar',
                    label: 'Kalender',
                    match: (path) => path.startsWith('/admin/calendar'),
                    icon: (p) => <CalendarIcon {...p} />,
                },
                {
                    href: '/admin/bookings',
                    label: 'Booking',
                    match: (path) => path.startsWith('/admin/bookings'),
                    icon: (p) => <ReceiptIcon {...p} />,
                    badge: counts?.waiting_verification,
                },
                {
                    href: '/admin/units',
                    label: 'Unit',
                    match: (path) => path.startsWith('/admin/units'),
                    icon: (p) => <CarIcon {...p} />,
                },
                {
                    href: '/admin/customers',
                    label: 'Pelanggan',
                    match: (path) => path.startsWith('/admin/customers'),
                    icon: (p) => <ContactIcon {...p} />,
                },
            ],
        },
        {
            title: 'Keuangan & Laporan',
            items: [
                {
                    href: '/admin/expenses',
                    label: 'Pengeluaran',
                    match: (path) => path.startsWith('/admin/expenses'),
                    icon: (p) => <BanknoteIcon {...p} />,
                },
                {
                    href: '/admin/finance',
                    label: 'Laporan Keuangan',
                    match: (path) => path.startsWith('/admin/finance'),
                    icon: (p) => <WalletIcon {...p} />,
                    ownerOnly: true,
                },
                {
                    href: '/admin/reports',
                    label: 'Laporan',
                    match: (path) => path.startsWith('/admin/reports'),
                    icon: (p) => <BarChartIcon {...p} />,
                    ownerOnly: true,
                },
            ],
        },
        {
            title: 'Sistem',
            items: [
                {
                    href: '/admin/activities',
                    label: 'Log Aktivitas',
                    match: (path) => path.startsWith('/admin/activities'),
                    icon: (p) => <ActivityIcon {...p} />,
                    ownerOnly: true,
                },
                {
                    href: '/admin/settings',
                    label: 'Pengaturan',
                    match: (path) => path.startsWith('/admin/settings'),
                    icon: (p) => <SettingsIcon {...p} />,
                    ownerOnly: true,
                },
                {
                    href: '/admin/users',
                    label: 'Pengguna',
                    match: (path) => path.startsWith('/admin/users'),
                    icon: (p) => <UsersIcon {...p} />,
                    ownerOnly: true,
                },
                {
                    href: '/admin/account',
                    label: 'Akun',
                    match: (path) => path.startsWith('/admin/account'),
                    icon: (p) => <UserIcon {...p} />,
                },
            ],
        },
    ];

    const visibleNavSections = navSections
        .map((section) => ({
            ...section,
            items: section.items.filter((item) => !item.ownerOnly || isOwner),
        }))
        .filter((section) => section.items.length > 0);

    const isMenuActive =
        currentPath.startsWith('/admin/customers') ||
        currentPath.startsWith('/admin/expenses') ||
        currentPath.startsWith('/admin/finance') ||
        currentPath.startsWith('/admin/reports') ||
        currentPath.startsWith('/admin/activities') ||
        currentPath.startsWith('/admin/settings') ||
        currentPath.startsWith('/admin/users') ||
        currentPath.startsWith('/admin/account');

    const renderNavList = () => (
        <nav aria-label="Menu admin" className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
            {visibleNavSections.map((section) => (
                <div key={section.title} className="space-y-1">
                    <p className="px-3 pb-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        {section.title}
                    </p>
                    {section.items.map((item) => {
                        const active = item.match(currentPath);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                                className={`flex min-h-11 items-center justify-between gap-2.5 rounded-xl px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 ${
                                    active
                                        ? 'bg-emerald-50 text-emerald-800 shadow-2xs ring-1 ring-emerald-200/80'
                                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                }`}
                            >
                                <span className="flex items-center gap-2.5">
                                    {item.icon({
                                        className: `size-4.5 shrink-0 ${active ? 'text-emerald-600' : 'text-slate-400'}`,
                                    })}
                                    <span>{item.label}</span>
                                </span>
                                {typeof item.badge === 'number' && item.badge > 0 && (
                                    <span
                                        className="inline-flex min-w-5 items-center justify-center rounded-full bg-sky-600 px-1.5 py-0.5 text-[11px] font-bold text-white"
                                        title="Menunggu verifikasi"
                                    >
                                        {item.badge}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                </div>
            ))}
        </nav>
    );

    const forbiddenForStaff = ownerOnly && !loadingUser && user && user.role !== 'owner';

    return (
        <>
            <div className="flex min-h-screen bg-slate-50 text-slate-900">
                <ToastViewport />

                <aside className="no-print hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
                    <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-4">
                        <ShopLogo name={shopName} logoUrl={sharedShop?.logo_url} size="sm" />
                        <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">{shopName}</p>
                            <p className="text-[11px] font-medium text-slate-500">Panel Admin</p>
                        </div>
                    </div>

                    {renderNavList()}

                    <div className="border-t border-slate-200 p-3">
                        <a
                            href="/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-h-11 items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                        >
                            <span>Buka Halaman Toko</span>
                            <ExternalLinkIcon className="size-3.5 text-slate-400" />
                        </a>
                    </div>
                </aside>

                {drawerOpen && (
                    <div
                        className="fixed inset-0 z-50 flex bg-slate-950/50 lg:hidden"
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigasi admin"
                        onClick={() => setDrawerOpen(false)}
                    >
                        <div
                            className="flex h-full w-72 max-w-[85vw] flex-col bg-white shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-4">
                                <div className="flex min-w-0 items-center gap-2.5">
                                    <ShopLogo name={shopName} logoUrl={sharedShop?.logo_url} size="sm" />
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-bold text-slate-900">{shopName}</p>
                                        <p className="text-[11px] text-slate-500">Panel Admin</p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setDrawerOpen(false)}
                                    aria-label="Tutup menu"
                                    className="inline-flex size-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                                >
                                    <CloseIcon className="size-5" />
                                </button>
                            </div>

                            {renderNavList()}

                            <div className="space-y-2 border-t border-slate-200 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                                <a
                                    href="/"
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex min-h-11 items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700"
                                >
                                    <span>Buka Halaman Toko</span>
                                    <ExternalLinkIcon className="size-3.5 text-slate-400" />
                                </a>
                                <button
                                    type="button"
                                    onClick={() => void handleLogout()}
                                    disabled={loggingOut}
                                    className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700"
                                >
                                    <LogOutIcon className="size-4" />
                                    <span>{loggingOut ? 'Keluar...' : 'Keluar'}</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                <div className="flex min-w-0 flex-1 flex-col pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0 print:pb-0">
                    <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
                        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
                            <div className="flex min-w-0 items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setDrawerOpen(true)}
                                    aria-label="Buka menu navigasi"
                                    className="-ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 lg:hidden"
                                >
                                    <MenuIcon className="size-5" />
                                </button>
                                <div className="min-w-0">
                                    <h1 className="truncate text-base font-bold text-slate-900 sm:text-lg">{title}</h1>
                                    {subtitle && (
                                        <p className="hidden truncate text-xs text-slate-500 sm:block">{subtitle}</p>
                                    )}
                                </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                                {user ? (
                                    <Link
                                        href="/admin/account"
                                        className="hidden min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:inline-flex lg:min-h-9"
                                    >
                                        <span className="font-semibold text-slate-800">{user.name}</span>
                                        <span
                                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                                user.role === 'owner'
                                                    ? 'bg-emerald-100 text-emerald-800'
                                                    : 'bg-slate-200 text-slate-700'
                                            }`}
                                        >
                                            {user.role === 'owner' ? 'Owner' : 'Staff'}
                                        </span>
                                    </Link>
                                ) : (
                                    <SkeletonBlock className="hidden h-8 w-28 sm:block" />
                                )}

                                <button
                                    type="button"
                                    onClick={() => void handleLogout()}
                                    disabled={loggingOut}
                                    aria-label="Keluar dari akun admin"
                                    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50"
                                >
                                    <LogOutIcon className="size-4 text-slate-500" />
                                    <span className="hidden sm:inline">{loggingOut ? 'Keluar...' : 'Keluar'}</span>
                                </button>
                            </div>
                        </div>
                    </header>

                    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6 print:p-0">
                        {actions && !forbiddenForStaff && (
                            <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
                                {actions}
                            </div>
                        )}

                        {forbiddenForStaff ? (
                            <div className="mx-auto mt-8 max-w-md rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-xs">
                                <div className="mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                                    <LockIcon className="size-6" />
                                </div>
                                <h2 className="text-base font-bold text-slate-900">Halaman Khusus Owner</h2>
                                <p className="mt-1.5 text-sm text-slate-600">
                                    Akun Anda terdaftar sebagai <strong>Staff</strong>. Fitur ini hanya dapat diakses
                                    oleh Owner.
                                </p>
                                <Link
                                    href="/admin"
                                    className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white transition hover:bg-emerald-700"
                                >
                                    Kembali ke Dashboard
                                </Link>
                            </div>
                        ) : (
                            children
                        )}
                    </main>
                </div>

                <nav
                    aria-label="Navigasi cepat admin"
                    className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
                >
                    <Link
                        href="/admin"
                        aria-current={currentPath === '/admin' || currentPath === '/admin/' ? 'page' : undefined}
                        className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                            currentPath === '/admin' || currentPath === '/admin/'
                                ? 'font-semibold text-emerald-700'
                                : 'text-slate-500'
                        }`}
                    >
                        <LayoutDashboardIcon className="size-5" />
                        <span>Dashboard</span>
                    </Link>
                    <Link
                        href="/admin/calendar"
                        aria-current={currentPath.startsWith('/admin/calendar') ? 'page' : undefined}
                        className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                            currentPath.startsWith('/admin/calendar')
                                ? 'font-semibold text-emerald-700'
                                : 'text-slate-500'
                        }`}
                    >
                        <CalendarIcon className="size-5" />
                        <span>Kalender</span>
                    </Link>
                    <Link
                        href="/admin/bookings"
                        aria-current={currentPath.startsWith('/admin/bookings') ? 'page' : undefined}
                        className={`relative flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                            currentPath.startsWith('/admin/bookings')
                                ? 'font-semibold text-emerald-700'
                                : 'text-slate-500'
                        }`}
                    >
                        <span className="relative">
                            <ReceiptIcon className="size-5" />
                            {typeof counts?.waiting_verification === 'number' && counts.waiting_verification > 0 && (
                                <span className="absolute -top-1.5 -right-2.5 flex min-w-4 items-center justify-center rounded-full bg-sky-600 px-1 text-[9px] font-bold text-white">
                                    {counts.waiting_verification}
                                </span>
                            )}
                        </span>
                        <span>Booking</span>
                    </Link>
                    <Link
                        href="/admin/units"
                        aria-current={currentPath.startsWith('/admin/units') ? 'page' : undefined}
                        className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                            currentPath.startsWith('/admin/units') ? 'font-semibold text-emerald-700' : 'text-slate-500'
                        }`}
                    >
                        <CarIcon className="size-5" />
                        <span>Unit</span>
                    </Link>
                    <button
                        type="button"
                        onClick={() => setDrawerOpen(true)}
                        className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
                            isMenuActive ? 'font-semibold text-emerald-700' : 'text-slate-500'
                        }`}
                    >
                        <MenuIcon className="size-5" />
                        <span>Menu</span>
                    </button>
                </nav>
            </div>
        </>
    );
}
