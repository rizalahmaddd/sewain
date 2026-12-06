import { useSyncExternalStore } from 'react';
import { AlertCircleIcon, CheckCircleIcon, CloseIcon } from './Icons';

export type ToastVariant = 'success' | 'error' | 'info';

export interface ToastItem {
    id: number;
    variant: ToastVariant;
    message: string;
}

let nextToastId = 1;
let toastsState: ToastItem[] = [];
const listeners = new Set<() => void>();

function emitChange() {
    for (const listener of listeners) {
        listener();
    }
}

export function dismissToast(id: number) {
    toastsState = toastsState.filter((item) => item.id !== id);
    emitChange();
}

export function pushToast(message: string, variant: ToastVariant = 'info', durationMs = 4500) {
    const trimmed = message.trim();
    if (!trimmed) {
        return;
    }
    const id = nextToastId;
    nextToastId += 1;
    toastsState = [...toastsState.slice(-3), { id, variant, message: trimmed }];
    emitChange();

    if (typeof window !== 'undefined' && durationMs > 0) {
        window.setTimeout(() => {
            dismissToast(id);
        }, durationMs);
    }
}

export const toast = {
    success: (message: string) => pushToast(message, 'success', 4200),
    error: (message: string) => pushToast(message, 'error', 5500),
    info: (message: string) => pushToast(message, 'info', 4200),
};

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function getSnapshot() {
    return toastsState;
}

export function ToastViewport() {
    const items = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    if (items.length === 0) {
        return null;
    }

    return (
        <div
            aria-live="polite"
            aria-atomic="false"
            className="no-print pointer-events-none fixed inset-x-0 top-[max(1rem,env(safe-area-inset-top))] z-[60] flex flex-col items-center gap-2 px-4 sm:inset-x-auto sm:right-4 sm:items-end"
        >
            {items.map((item) => {
                const styles =
                    item.variant === 'success'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                        : item.variant === 'error'
                          ? 'border-rose-200 bg-rose-50 text-rose-950'
                          : 'border-slate-200 bg-white text-slate-900';

                return (
                    <div
                        key={item.id}
                        role={item.variant === 'error' ? 'alert' : 'status'}
                        className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-lg ${styles}`}
                    >
                        {item.variant === 'success' ? (
                            <CheckCircleIcon className="mt-0.5 size-4 shrink-0 text-emerald-600" />
                        ) : item.variant === 'error' ? (
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-rose-600" />
                        ) : (
                            <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-slate-500" />
                        )}
                        <p className="flex-1 text-sm leading-snug font-medium">{item.message}</p>
                        <button
                            type="button"
                            onClick={() => dismissToast(item.id)}
                            aria-label="Tutup notifikasi"
                            className="-my-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-black/5 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
                        >
                            <CloseIcon className="size-4" />
                        </button>
                    </div>
                );
            })}
        </div>
    );
}
