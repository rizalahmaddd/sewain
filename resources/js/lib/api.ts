import { router } from '@inertiajs/react';

const ADMIN_TOKEN_KEY = 'sewa_admin_token';

export type FieldErrors = Record<string, string[]>;

export class ApiRequestError extends Error {
    status: number;
    fieldErrors: FieldErrors;

    constructor(status: number, message: string, fieldErrors: FieldErrors = {}) {
        super(message);
        this.name = 'ApiRequestError';
        this.status = status;
        this.fieldErrors = fieldErrors;
    }
}

export function getAdminToken(): string | null {
    if (typeof window === 'undefined') {
        return null;
    }
    return window.localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string): void {
    if (typeof window === 'undefined') {
        return;
    }
    window.localStorage.setItem(ADMIN_TOKEN_KEY, token);
}

export function clearAdminToken(): void {
    if (typeof window === 'undefined') {
        return;
    }
    window.localStorage.removeItem(ADMIN_TOKEN_KEY);
}

interface RequestOptions {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    formData?: FormData;
    auth?: boolean;
    signal?: AbortSignal;
}

interface ErrorPayload {
    message?: unknown;
    errors?: unknown;
}

function parseFieldErrors(raw: unknown): FieldErrors {
    if (!raw || typeof raw !== 'object') {
        return {};
    }
    const result: FieldErrors = {};
    for (const [key, val] of Object.entries(raw)) {
        if (Array.isArray(val)) {
            const messages = val.filter((item): item is string => typeof item === 'string');
            if (messages.length > 0) {
                result[key] = messages;
            }
        } else if (typeof val === 'string') {
            result[key] = [val];
        }
    }
    return result;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, formData, auth = false, signal } = options;

    const headers: Record<string, string> = {
        Accept: 'application/json',
    };

    if (auth) {
        const token = getAdminToken();
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
    }

    let requestBody: BodyInit | undefined;
    if (formData) {
        requestBody = formData;
    } else if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        requestBody = JSON.stringify(body);
    }

    let response: Response;
    try {
        response = await fetch(path, {
            method,
            headers,
            body: requestBody,
            signal,
        });
    } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
            throw err;
        }
        throw new ApiRequestError(0, 'Gagal terhubung ke server. Periksa koneksi internet Anda.');
    }

    if (response.status === 401 && auth) {
        clearAdminToken();
        router.visit('/admin/login');
        throw new ApiRequestError(401, 'Sesi admin telah berakhir. Silakan masuk kembali.');
    }

    if (response.status === 204) {
        return undefined as T;
    }

    let payload: unknown = null;
    const text = await response.text();
    if (text) {
        try {
            payload = JSON.parse(text);
        } catch {
            payload = null;
        }
    }

    if (!response.ok) {
        const errorObj = (payload && typeof payload === 'object' ? payload : {}) as ErrorPayload;
        const message =
            typeof errorObj.message === 'string' && errorObj.message.trim() !== ''
                ? errorObj.message
                : response.status >= 500
                  ? 'Terjadi kesalahan pada server. Coba lagi sebentar.'
                  : 'Permintaan tidak dapat diproses.';
        const fieldErrors = response.status === 422 ? parseFieldErrors(errorObj.errors) : {};
        throw new ApiRequestError(response.status, message, fieldErrors);
    }

    return payload as T;
}
