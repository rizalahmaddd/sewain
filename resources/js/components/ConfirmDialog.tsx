import { useEffect, useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
    open: boolean;
    onClose: () => void;
    onConfirm: (reason?: string) => void | Promise<void>;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'primary' | 'danger';
    loading?: boolean;
    reasonMode?: 'none' | 'optional' | 'required';
    reasonLabel?: string;
    reasonPlaceholder?: string;
    children?: ReactNode;
}

export function ConfirmDialog({
    open,
    onClose,
    onConfirm,
    title,
    description,
    confirmLabel = 'Konfirmasi',
    cancelLabel = 'Batal',
    variant = 'primary',
    loading = false,
    reasonMode = 'none',
    reasonLabel = 'Alasan',
    reasonPlaceholder = 'Tuliskan keterangan...',
    children,
}: ConfirmDialogProps) {
    const reasonId = useId();
    const [reason, setReason] = useState('');
    const [reasonError, setReasonError] = useState<string | null>(null);

    useEffect(() => {
        if (open) {
            setReason('');
            setReasonError(null);
        }
    }, [open]);

    function handleSubmit() {
        if (loading) {
            return;
        }
        const trimmed = reason.trim();
        if (reasonMode === 'required' && !trimmed) {
            setReasonError(`${reasonLabel} wajib diisi.`);
            return;
        }
        setReasonError(null);
        void onConfirm(reasonMode === 'none' ? undefined : trimmed);
    }

    const confirmClasses =
        variant === 'danger'
            ? 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:outline-rose-600'
            : 'bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:outline-emerald-600';

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            maxWidth="max-w-md"
            disableClose={loading}
            footer={
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={loading}
                        className={`inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold shadow-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60 ${confirmClasses}`}
                    >
                        {loading ? 'Memproses...' : confirmLabel}
                    </button>
                </div>
            }
        >
            <p className="text-sm leading-relaxed text-slate-600">{description}</p>

            {children && <div className="mt-4">{children}</div>}

            {reasonMode !== 'none' && (
                <div className="mt-4">
                    <label htmlFor={reasonId} className="block text-xs font-semibold text-slate-700">
                        {reasonLabel}
                        {reasonMode === 'required' ? (
                            <span className="text-rose-600"> *</span>
                        ) : (
                            <span className="font-normal text-slate-500"> (opsional)</span>
                        )}
                    </label>
                    <textarea
                        id={reasonId}
                        rows={3}
                        value={reason}
                        onChange={(e) => {
                            setReason(e.target.value);
                            if (reasonError) {
                                setReasonError(null);
                            }
                        }}
                        placeholder={reasonPlaceholder}
                        disabled={loading}
                        className="mt-1.5 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 focus:outline-none lg:text-sm"
                    />
                    {reasonError && (
                        <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                            {reasonError}
                        </p>
                    )}
                </div>
            )}
        </Modal>
    );
}
