import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { CloseIcon } from './Icons';

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    children: ReactNode;
    footer?: ReactNode;
    maxWidth?: string;
    variant?: 'dialog' | 'sheet';
    tone?: 'default' | 'editorial';
    disableClose?: boolean;
}

export function Modal({
    open,
    onClose,
    title,
    subtitle,
    children,
    footer,
    maxWidth = 'max-w-lg',
    variant = 'dialog',
    tone = 'default',
    disableClose = false,
}: ModalProps) {
    useEffect(() => {
        if (!open) {
            return;
        }
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape' && !disableClose) {
                onClose();
            }
        };
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [open, onClose, disableClose]);

    if (!open) {
        return null;
    }

    const isSheet = variant === 'sheet';
    const isEditorial = tone === 'editorial';

    return (
        <div
            className={`fixed inset-0 z-50 flex justify-center backdrop-blur-[2px] ${
                isEditorial ? 'bg-[#143D2D]/55' : 'bg-slate-950/50'
            } ${isSheet ? 'items-end sm:items-center sm:p-4' : 'items-center p-4'}`}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            onClick={() => {
                if (!disableClose) {
                    onClose();
                }
            }}
        >
            <div
                className={`flex max-h-[92vh] w-full flex-col overflow-hidden shadow-2xl ${maxWidth} ${
                    isEditorial ? 'border border-[#DDD8CE] bg-white text-[#1C2420]' : 'bg-white'
                } ${isSheet ? 'rounded-t-3xl sm:rounded-3xl' : 'rounded-2xl'}`}
                onClick={(event) => event.stopPropagation()}
            >
                <div
                    className={`flex items-start justify-between gap-3 border-b px-5 py-4 sm:px-6 ${
                        isEditorial ? 'border-[#215943] bg-[#143D2D] text-white' : 'border-slate-200'
                    }`}
                >
                    <div className="min-w-0">
                        <h2
                            className={`truncate text-base font-bold sm:text-lg ${
                                isEditorial ? 'font-display tracking-tight text-white' : 'font-semibold text-slate-900'
                            }`}
                        >
                            {title}
                        </h2>
                        {subtitle && (
                            <p className={`mt-0.5 text-xs ${isEditorial ? 'text-[#D7E8DF]' : 'text-slate-500'}`}>
                                {subtitle}
                            </p>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            if (!disableClose) {
                                onClose();
                            }
                        }}
                        disabled={disableClose}
                        aria-label="Tutup modal"
                        className={`-mt-1 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-xl transition focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-50 ${
                            isEditorial
                                ? 'text-[#D7E8DF] hover:bg-white/10 hover:text-white focus-visible:outline-[#F3C86A]'
                                : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-emerald-600'
                        }`}
                    >
                        <CloseIcon className="size-5" />
                    </button>
                </div>

                <div
                    className={`flex-1 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5 ${
                        !footer ? 'pb-[max(1.25rem,env(safe-area-inset-bottom))]' : ''
                    }`}
                >
                    {children}
                </div>

                {footer && (
                    <div
                        className={`border-t px-5 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 ${
                            isEditorial ? 'border-[#DDD8CE] bg-[#F7F5F0]' : 'border-slate-200 bg-slate-50'
                        }`}
                    >
                        {footer}
                    </div>
                )}
            </div>
        </div>
    );
}
