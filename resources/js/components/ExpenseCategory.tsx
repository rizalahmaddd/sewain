import type { ReactNode } from 'react';
import {
    BuildingIcon,
    CreditCardIcon,
    DropletIcon,
    FileTextIcon,
    FuelIcon,
    MegaphoneIcon,
    ShieldCheckIcon,
    TagIcon,
    UsersIcon,
    WrenchIcon,
} from '@/components/Icons';
import type { ExpenseCategory } from '@/types';

export const DEFAULT_EXPENSE_CATEGORIES: ExpenseCategory[] = [
    'servis',
    'bbm',
    'cuci',
    'pajak',
    'asuransi',
    'gaji',
    'sewa_tempat',
    'marketing',
    'cicilan',
    'lainnya',
];

export interface ExpenseCategoryMeta {
    label: string;
    badgeClasses: string;
    iconClasses: string;
    barClasses: string;
    icon: (className?: string) => ReactNode;
}

export const EXPENSE_CATEGORY_META: Record<ExpenseCategory, ExpenseCategoryMeta> = {
    servis: {
        label: 'Servis & Perawatan',
        badgeClasses: 'border-amber-200 bg-amber-50 text-amber-800',
        iconClasses: 'bg-amber-50 text-amber-700',
        barClasses: 'bg-amber-500',
        icon: (c = 'size-4') => <WrenchIcon className={c} />,
    },
    bbm: {
        label: 'BBM',
        badgeClasses: 'border-sky-200 bg-sky-50 text-sky-800',
        iconClasses: 'bg-sky-50 text-sky-700',
        barClasses: 'bg-sky-500',
        icon: (c = 'size-4') => <FuelIcon className={c} />,
    },
    cuci: {
        label: 'Cuci Kendaraan',
        badgeClasses: 'border-cyan-200 bg-cyan-50 text-cyan-800',
        iconClasses: 'bg-cyan-50 text-cyan-700',
        barClasses: 'bg-cyan-500',
        icon: (c = 'size-4') => <DropletIcon className={c} />,
    },
    pajak: {
        label: 'Pajak & STNK',
        badgeClasses: 'border-violet-200 bg-violet-50 text-violet-800',
        iconClasses: 'bg-violet-50 text-violet-700',
        barClasses: 'bg-violet-500',
        icon: (c = 'size-4') => <FileTextIcon className={c} />,
    },
    asuransi: {
        label: 'Asuransi',
        badgeClasses: 'border-indigo-200 bg-indigo-50 text-indigo-800',
        iconClasses: 'bg-indigo-50 text-indigo-700',
        barClasses: 'bg-indigo-500',
        icon: (c = 'size-4') => <ShieldCheckIcon className={c} />,
    },
    gaji: {
        label: 'Gaji Karyawan',
        badgeClasses: 'border-emerald-200 bg-emerald-50 text-emerald-800',
        iconClasses: 'bg-emerald-50 text-emerald-700',
        barClasses: 'bg-emerald-600',
        icon: (c = 'size-4') => <UsersIcon className={c} />,
    },
    sewa_tempat: {
        label: 'Sewa Tempat',
        badgeClasses: 'border-slate-300 bg-slate-100 text-slate-800',
        iconClasses: 'bg-slate-100 text-slate-700',
        barClasses: 'bg-slate-600',
        icon: (c = 'size-4') => <BuildingIcon className={c} />,
    },
    marketing: {
        label: 'Marketing & Iklan',
        badgeClasses: 'border-pink-200 bg-pink-50 text-pink-800',
        iconClasses: 'bg-pink-50 text-pink-700',
        barClasses: 'bg-pink-500',
        icon: (c = 'size-4') => <MegaphoneIcon className={c} />,
    },
    cicilan: {
        label: 'Cicilan / Leasing',
        badgeClasses: 'border-rose-200 bg-rose-50 text-rose-800',
        iconClasses: 'bg-rose-50 text-rose-700',
        barClasses: 'bg-rose-500',
        icon: (c = 'size-4') => <CreditCardIcon className={c} />,
    },
    lainnya: {
        label: 'Lainnya',
        badgeClasses: 'border-stone-200 bg-stone-100 text-stone-700',
        iconClasses: 'bg-stone-100 text-stone-600',
        barClasses: 'bg-stone-500',
        icon: (c = 'size-4') => <TagIcon className={c} />,
    },
};

export function getExpenseCategoryMeta(category: string): ExpenseCategoryMeta {
    if (category in EXPENSE_CATEGORY_META) {
        return EXPENSE_CATEGORY_META[category as ExpenseCategory];
    }
    return {
        ...EXPENSE_CATEGORY_META.lainnya,
        label: category,
    };
}

export function ExpenseCategoryBadge({ category }: { category: ExpenseCategory }) {
    const meta = getExpenseCategoryMeta(category);
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${meta.badgeClasses}`}
        >
            {meta.icon('size-3.5 shrink-0')}
            <span>{meta.label}</span>
        </span>
    );
}
