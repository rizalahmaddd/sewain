import { useState } from 'react';
import type { ReactNode } from 'react';
import type { BookingStatus, TransmissionType, UnitCategory } from '@/types';
import {
    AlertCircleIcon,
    CarIcon,
    CheckCircleIcon,
    CheckIcon,
    ClockIcon,
    CopyIcon,
    LockIcon,
    MotorbikeIcon,
    RefreshIcon,
} from './Icons';

export interface StatusMeta {
    label: string;
    shortLabel: string;
    classes: string;
    barClasses: string;
    dotClasses: string;
    icon: 'clock' | 'lock' | 'alert' | 'check';
}

export const STATUS_META: Record<BookingStatus, StatusMeta> = {
    pending_payment: {
        label: 'Menunggu Pembayaran',
        shortLabel: 'Menunggu Bayar',
        classes: 'border-amber-200 bg-amber-50 text-amber-800',
        barClasses: 'border-amber-300 bg-amber-100 text-amber-950 hover:bg-amber-200/80',
        dotClasses: 'bg-amber-500',
        icon: 'clock',
    },
    waiting_verification: {
        label: 'Menunggu Verifikasi',
        shortLabel: 'Verifikasi',
        classes: 'border-sky-200 bg-sky-50 text-sky-800',
        barClasses: 'border-sky-300 bg-sky-100 text-sky-950 hover:bg-sky-200/80',
        dotClasses: 'bg-sky-500',
        icon: 'clock',
    },
    confirmed: {
        label: 'Terkonfirmasi (Terkunci)',
        shortLabel: 'Terkunci',
        classes: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        barClasses: 'border-emerald-300 bg-emerald-100 text-emerald-950 hover:bg-emerald-200/80',
        dotClasses: 'bg-emerald-600',
        icon: 'lock',
    },
    ongoing: {
        label: 'Sedang Disewa',
        shortLabel: 'Disewa',
        classes: 'border-indigo-200 bg-indigo-50 text-indigo-800',
        barClasses: 'border-indigo-300 bg-indigo-100 text-indigo-950 hover:bg-indigo-200/80',
        dotClasses: 'bg-indigo-600',
        icon: 'check',
    },
    completed: {
        label: 'Selesai',
        shortLabel: 'Selesai',
        classes: 'border-slate-200 bg-slate-100 text-slate-700',
        barClasses: 'border-slate-300 bg-slate-200/80 text-slate-800 hover:bg-slate-200',
        dotClasses: 'bg-slate-500',
        icon: 'check',
    },
    cancelled: {
        label: 'Dibatalkan',
        shortLabel: 'Dibatalkan',
        classes: 'border-rose-200 bg-rose-50 text-rose-800',
        barClasses: 'border-rose-300 bg-rose-100 text-rose-950',
        dotClasses: 'bg-rose-500',
        icon: 'alert',
    },
    expired: {
        label: 'Kedaluwarsa',
        shortLabel: 'Kedaluwarsa',
        classes: 'border-stone-200 bg-stone-100 text-stone-600',
        barClasses: 'border-stone-300 bg-stone-100 text-stone-600',
        dotClasses: 'bg-stone-400',
        icon: 'alert',
    },
};

export function StatusBadge({ status, compact = false }: { status: BookingStatus; compact?: boolean }) {
    const meta = STATUS_META[status];
    const label = compact ? meta.shortLabel : meta.label;

    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${meta.classes}`}
        >
            {meta.icon === 'lock' && <LockIcon className="size-3.5 shrink-0" />}
            {meta.icon === 'clock' && <ClockIcon className="size-3.5 shrink-0" />}
            {meta.icon === 'check' && <CheckCircleIcon className="size-3.5 shrink-0" />}
            {meta.icon === 'alert' && <AlertCircleIcon className="size-3.5 shrink-0" />}
            <span>{label}</span>
        </span>
    );
}

export function transmissionLabel(transmission: TransmissionType): string {
    return transmission === 'matic' ? 'Matic' : 'Manual';
}

export function categoryLabel(category: UnitCategory): string {
    return category === 'mobil' ? 'Mobil' : 'Motor';
}

export function ShopLogo({
    name,
    logoUrl,
    size = 'md',
}: {
    name: string;
    logoUrl?: string | null;
    size?: 'sm' | 'md' | 'lg';
}) {
    const [imgError, setImgError] = useState(false);
    const sizeClasses =
        size === 'sm' ? 'size-8 rounded-lg' : size === 'lg' ? 'size-12 rounded-xl' : 'size-9 rounded-xl';
    const textClasses = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';
    const initial = name.trim().charAt(0).toUpperCase() || '?';

    if (logoUrl && !imgError) {
        return (
            <img
                src={logoUrl}
                alt={name}
                onError={() => setImgError(true)}
                className={`${sizeClasses} shrink-0 bg-white object-cover ring-1 ring-slate-900/5`}
            />
        );
    }

    return (
        <span
            aria-hidden="true"
            className={`${sizeClasses} ${textClasses} flex shrink-0 items-center justify-center bg-linear-to-br from-emerald-500 to-emerald-800 font-extrabold text-white shadow-xs`}
        >
            {initial}
        </span>
    );
}

export function UnitPlaceholder({
    category,
    name,
    size = 'md',
}: {
    category: UnitCategory;
    name: string;
    size?: 'sm' | 'md';
}) {
    const initial = name.trim().charAt(0).toUpperCase() || (category === 'mobil' ? 'M' : 'R');
    const isSmall = size === 'sm';

    return (
        <div
            className={`relative flex shrink-0 items-center justify-center rounded-xl border ${
                category === 'mobil'
                    ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
            } ${isSmall ? 'size-10' : 'size-14'}`}
        >
            {category === 'mobil' ? (
                <CarIcon className={isSmall ? 'size-5' : 'size-6'} />
            ) : (
                <MotorbikeIcon className={isSmall ? 'size-5' : 'size-6'} />
            )}
            {!isSmall && (
                <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border border-white bg-slate-900 text-[10px] font-semibold text-white">
                    {initial}
                </span>
            )}
        </div>
    );
}

export function UnitPhoto({
    photoUrl,
    name,
    category,
    className = 'aspect-[4/3] w-full',
}: {
    photoUrl: string | null;
    name: string;
    category: UnitCategory;
    className?: string;
}) {
    const [failed, setFailed] = useState(false);

    if (photoUrl && !failed) {
        return (
            <div className={`overflow-hidden bg-slate-100 ${className}`}>
                <img
                    src={photoUrl}
                    alt={name}
                    onError={() => setFailed(true)}
                    loading="lazy"
                    className="h-full w-full object-cover"
                />
            </div>
        );
    }

    return (
        <div
            className={`flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200/70 text-slate-400 ${className}`}
        >
            {category === 'mobil' ? <CarIcon className="size-10" /> : <MotorbikeIcon className="size-10" />}
            <span className="text-[11px] font-medium text-slate-500">{categoryLabel(category)}</span>
        </div>
    );
}

export function FieldError({ errors }: { errors?: string[] }) {
    if (!errors || errors.length === 0) {
        return null;
    }
    return (
        <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
            {errors[0]}
        </p>
    );
}

export function SkeletonBlock({ className = '' }: { className?: string }) {
    return <div className={`animate-pulse rounded-lg bg-slate-200/80 ${className}`} aria-hidden="true" />;
}

export function EmptyState({
    icon,
    title,
    description,
    action,
}: {
    icon?: ReactNode;
    title: string;
    description?: string;
    action?: ReactNode;
}) {
    return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
            {icon && (
                <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                    {icon}
                </div>
            )}
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export function ErrorState({
    title = 'Gagal memuat data',
    message,
    onRetry,
}: {
    title?: string;
    message: string;
    onRetry?: () => void;
}) {
    return (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-rose-200 bg-rose-50/70 px-6 py-10 text-center">
            <div className="mb-3 flex size-11 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <AlertCircleIcon className="size-5" />
            </div>
            <h3 className="text-sm font-semibold text-rose-950">{title}</h3>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-rose-700">{message}</p>
            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-300 bg-white px-4 text-xs font-semibold text-rose-800 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
                >
                    <RefreshIcon className="size-4" />
                    Coba Lagi
                </button>
            )}
        </div>
    );
}

export function CopyButton({
    value,
    label = 'Salin',
    copiedLabel = 'Disalin',
    className = '',
}: {
    value: string;
    label?: string;
    copiedLabel?: string;
    className?: string;
}) {
    const [copied, setCopied] = useState(false);

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
        } catch {
            // Clipboard may be blocked in non-HTTPS contexts
        }
    }

    return (
        <button
            type="button"
            onClick={() => void handleCopy()}
            className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium whitespace-nowrap text-slate-700 transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 active:scale-[0.98] lg:min-h-9 lg:px-2.5 lg:py-1 ${className}`}
        >
            {copied ? (
                <>
                    <CheckIcon className="size-3.5 text-emerald-600" />
                    <span className="text-emerald-700">{copiedLabel}</span>
                </>
            ) : (
                <>
                    <CopyIcon className="size-3.5 text-slate-500" />
                    <span>{label}</span>
                </>
            )}
        </button>
    );
}
