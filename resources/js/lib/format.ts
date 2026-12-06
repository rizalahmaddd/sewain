import type { Booking } from '@/types';

const MONTH_NAMES_SHORT_ID = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
] as const;

const MONTH_NAMES_FULL_ID = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
] as const;

const DAY_NAMES_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'] as const;

const WIB_TIMEZONE = 'Asia/Jakarta';

const rupiahsFormatter = new Intl.NumberFormat('id-ID', {
    maximumFractionDigits: 0,
});

const wibDatePartsFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

const wibDateTimePartsFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: WIB_TIMEZONE,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
});

/** Formats a decimal string or number as Indonesian Rupiah, e.g. "Rp 350.000". */
export function formatRupiah(value: string | number): string {
    const numeric = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(numeric)) {
        return 'Rp 0';
    }
    return `Rp ${rupiahsFormatter.format(Math.round(numeric))}`;
}

/** Formats compact Rupiah for tight chart axes, e.g. "Rp 1,2 jt" or "Rp 400 rb". */
export function formatRupiahCompact(value: string | number): string {
    const numeric = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(numeric) || numeric <= 0) {
        return 'Rp 0';
    }
    if (numeric >= 1_000_000) {
        const millions = numeric / 1_000_000;
        const formatted = millions % 1 === 0 ? millions.toFixed(0) : millions.toFixed(1).replace('.', ',');
        return `Rp ${formatted} jt`;
    }
    if (numeric >= 1_000) {
        return `Rp ${Math.round(numeric / 1_000)} rb`;
    }
    return formatRupiah(numeric);
}

/** Parses YYYY-MM-DD safely without local timezone shifts. */
export function parseISODate(dateStr: string): { year: number; month: number; day: number } | null {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (!match) {
        return null;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) {
        return null;
    }
    return { year, month, day };
}

/** Formats YYYY-MM-DD into "17 Des 2026". */
export function formatDateID(dateStr: string): string {
    const parsed = parseISODate(dateStr);
    if (!parsed) {
        return dateStr;
    }
    const monthLabel = MONTH_NAMES_SHORT_ID[parsed.month - 1] ?? '';
    return `${parsed.day} ${monthLabel} ${parsed.year}`;
}

/** Formats YYYY-MM-DD into "Sen, 17 Des 2026". */
export function formatDateWithDayID(dateStr: string): string {
    const parsed = parseISODate(dateStr);
    if (!parsed) {
        return dateStr;
    }
    const utcDay = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day)).getUTCDay();
    const dayLabel = DAY_NAMES_SHORT_ID[utcDay] ?? '';
    const monthLabel = MONTH_NAMES_SHORT_ID[parsed.month - 1] ?? '';
    return `${dayLabel}, ${parsed.day} ${monthLabel} ${parsed.year}`;
}

/** Formats YYYY-MM-DD into short day + month, e.g. "17 Des". */
export function formatDateShortID(dateStr: string): string {
    const parsed = parseISODate(dateStr);
    if (!parsed) {
        return dateStr;
    }
    const monthLabel = MONTH_NAMES_SHORT_ID[parsed.month - 1] ?? '';
    return `${parsed.day} ${monthLabel}`;
}

/** Formats a date range nicely, e.g. "17 Des 2026 – 19 Des 2026" or single date if equal. */
export function formatDateRangeID(startOn: string, endOn: string): string {
    if (startOn === endOn) {
        return formatDateID(startOn);
    }
    return `${formatDateID(startOn)} – ${formatDateID(endOn)}`;
}

/** Formats an RFC3339 timestamp into Indonesian WIB date + time, e.g. "17 Des 2026, 09:00 WIB". */
export function formatDateTimeWIB(isoTimestamp: string, includeZone = true): string {
    const date = new Date(isoTimestamp);
    if (Number.isNaN(date.getTime())) {
        return isoTimestamp;
    }
    const parts = wibDateTimePartsFormatter.formatToParts(date);
    const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const day = Number(lookup.day ?? '1');
    const monthIndex = Number(lookup.month ?? '1') - 1;
    const year = lookup.year ?? '';
    const rawHour = lookup.hour ?? '00';
    const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
    const minute = (lookup.minute ?? '00').padStart(2, '0');
    const monthLabel = MONTH_NAMES_SHORT_ID[monthIndex] ?? '';
    const base = `${day} ${monthLabel} ${year}, ${hour}:${minute}`;
    return includeZone ? `${base} WIB` : base;
}

/** Alias kept for consistent imports across components. */
export const formatDateTimeID = formatDateTimeWIB;

/** Returns today's date as YYYY-MM-DD in Asia/Jakarta (WIB). */
export function todayWIB(): string {
    const parts = wibDatePartsFormatter.formatToParts(new Date());
    const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${lookup.year}-${lookup.month}-${lookup.day}`;
}

/** Adds days to a YYYY-MM-DD date string safely in UTC. */
export function addDaysISO(dateStr: string, days: number): string {
    const parsed = parseISODate(dateStr);
    if (!parsed) {
        return dateStr;
    }
    const d = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/** Inclusive day count between two YYYY-MM-DD dates. Returns at least 1 if valid. */
export function diffDaysInclusive(startOn: string, endOn: string): number {
    const start = parseISODate(startOn);
    const end = parseISODate(endOn);
    if (!start || !end) {
        return 0;
    }
    const startMs = Date.UTC(start.year, start.month - 1, start.day);
    const endMs = Date.UTC(end.year, end.month - 1, end.day);
    if (endMs < startMs) {
        return 0;
    }
    return Math.round((endMs - startMs) / 86_400_000) + 1;
}

/** Returns current month as YYYY-MM in Asia/Jakarta (WIB). */
export function currentMonthWIB(): string {
    return todayWIB().slice(0, 7);
}

/** Shifts YYYY-MM by delta months (-1 for prev, +1 for next). */
export function shiftMonthISO(monthStr: string, delta: number): string {
    const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
    if (!match) {
        return currentMonthWIB();
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const shifted = new Date(Date.UTC(year, month - 1 + delta, 1));
    return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Formats YYYY-MM into "Desember 2026". */
export function formatMonthLabelID(monthStr: string): string {
    const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
    if (!match) {
        return monthStr;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const label = MONTH_NAMES_FULL_ID[month - 1] ?? '';
    return `${label} ${year}`;
}

export interface CalendarDay {
    iso: string;
    day: number;
    weekdayShort: string;
    weekdayIndex: number; // 0 = Min, 6 = Sab
    isWeekend: boolean;
}

/** Returns all days of a YYYY-MM month. */
export function getMonthDays(monthStr: string): CalendarDay[] {
    const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
    if (!match) {
        return [];
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const totalDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days: CalendarDay[] = [];

    for (let day = 1; day <= totalDays; day += 1) {
        const d = new Date(Date.UTC(year, month - 1, day));
        const weekday = d.getUTCDay();
        days.push({
            iso: `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
            day,
            weekdayShort: DAY_NAMES_SHORT_ID[weekday] ?? '',
            weekdayIndex: weekday,
            isWeekend: weekday === 0 || weekday === 6,
        });
    }

    return days;
}

/** Formats remaining milliseconds into MM:SS or HH:MM:SS. */
export function formatCountdown(remainingMs: number): string {
    const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    }
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Normalizes Indonesian phone numbers for wa.me links (e.g. 0812... -> 62812...). */
export function toWhatsAppNumber(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.startsWith('0')) {
        return `62${digits.slice(1)}`;
    }
    if (digits.startsWith('8')) {
        return `62${digits}`;
    }
    return digits;
}

/** Builds a WhatsApp link to contact a customer with a status-aware message. */
export function buildCustomerWhatsAppLink(
    booking: Pick<
        Booking,
        | 'code'
        | 'status'
        | 'customer_name'
        | 'customer_phone'
        | 'start_on'
        | 'end_on'
        | 'pickup_time'
        | 'total_price'
        | 'unit'
    >,
): string {
    const phone = toWhatsAppNumber(booking.customer_phone);
    const unitName = booking.unit?.name ?? 'unit sewa';
    const dateRange = formatDateRangeID(booking.start_on, booking.end_on);
    const total = formatRupiah(booking.total_price);

    let text = `Halo Kak ${booking.customer_name}, kami dari admin terkait booking *${booking.code}* (${unitName}, ${dateRange}).`;

    switch (booking.status) {
        case 'pending_payment':
            text = `Halo Kak ${booking.customer_name}, pengingat pembayaran untuk booking *${booking.code}* (${unitName}, ${dateRange}) sebesar *${total}*. Mohon segera transfer & unggah bukti bayar agar jadwal tidak kedaluwarsa.`;
            break;
        case 'waiting_verification':
            text = `Halo Kak ${booking.customer_name}, bukti pembayaran untuk booking *${booking.code}* (${unitName}) sudah kami terima dan sedang dalam proses verifikasi admin.`;
            break;
        case 'confirmed':
            text = `Halo Kak ${booking.customer_name}, pembayaran booking *${booking.code}* (${unitName}) sudah terkonfirmasi & jadwal terkunci untuk ${dateRange} pukul ${booking.pickup_time} WIB. Sampai jumpa saat pengambilan unit!`;
            break;
        case 'ongoing':
            text = `Halo Kak ${booking.customer_name}, semoga perjalanan dengan ${unitName} (booking *${booking.code}*) lancar. Pengingat jadwal pengembalian unit pada ${formatDateID(booking.end_on)}.`;
            break;
        case 'completed':
            text = `Halo Kak ${booking.customer_name}, terima kasih sudah menyewa ${unitName} (booking *${booking.code}*). Semoga berkenan dengan layanan kami!`;
            break;
        default:
            break;
    }

    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}

/** Normalizes Indonesian phone numbers to leading 0 (e.g. +62812... -> 0812...). */
export function normalizePhoneID(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.startsWith('62')) {
        return `0${digits.slice(2)}`;
    }
    return digits;
}

/** Formats YYYY-MM or YYYY-MM-DD into short month label, e.g. "Des 2026". */
export function formatMonthShortID(monthOrDateStr: string): string {
    const match = /^(\d{4})-(\d{2})/.exec(monthOrDateStr.trim());
    if (!match) {
        return monthOrDateStr;
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const label = MONTH_NAMES_SHORT_ID[month - 1] ?? '';
    return `${label} ${year}`;
}

/** Extracts YYYY-MM-DD in Asia/Jakarta (WIB) from an ISO 8601 timestamp. */
export function toWIBDateISO(isoTimestamp: string): string {
    const date = new Date(isoTimestamp);
    if (Number.isNaN(date.getTime())) {
        return isoTimestamp.slice(0, 10);
    }
    const parts = wibDatePartsFormatter.formatToParts(date);
    const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${lookup.year}-${lookup.month}-${lookup.day}`;
}

/** Formats an ISO 8601 timestamp into "09:00 WIB". */
export function formatTimeWIB(isoTimestamp: string, includeZone = true): string {
    const date = new Date(isoTimestamp);
    if (Number.isNaN(date.getTime())) {
        return isoTimestamp;
    }
    const parts = wibDateTimePartsFormatter.formatToParts(date);
    const lookup = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    const rawHour = lookup.hour ?? '00';
    const hour = rawHour === '24' ? '00' : rawHour.padStart(2, '0');
    const minute = (lookup.minute ?? '00').padStart(2, '0');
    return includeZone ? `${hour}:${minute} WIB` : `${hour}:${minute}`;
}

/** Checks if a URL likely points to a PDF file (ignoring query strings). */
export function isPdfUrl(url: string | null | undefined): boolean {
    if (!url) {
        return false;
    }
    return /\.pdf(\?|#|$)/i.test(url);
}

/** Formats raw digit input with Indonesian thousands separators, e.g. "450000" -> "450.000". */
export function formatThousandsID(raw: string | number): string {
    const digits = typeof raw === 'number' ? String(Math.max(0, Math.round(raw))) : raw.replace(/\D/g, '');
    if (!digits) {
        return '';
    }
    const normalized = digits.replace(/^0+(?=\d)/, '');
    return rupiahsFormatter.format(Number(normalized));
}

/** Extracts plain digits from a thousands-formatted input string. */
export function parseThousandsDigits(formatted: string): string {
    return formatted.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
}

/** Returns the last calendar date (YYYY-MM-DD) for a YYYY-MM month string. */
export function getLastDayOfMonthISO(monthStr: string): string {
    const match = /^(\d{4})-(\d{2})$/.exec(monthStr);
    if (!match) {
        return todayWIB();
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

/** Extracts a download filename from a Content-Disposition header. */
export function parseFilenameFromHeader(header: string | null, fallback: string): string {
    if (!header) {
        return fallback;
    }
    const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(header);
    if (utf8Match?.[1]) {
        try {
            return decodeURIComponent(utf8Match[1].trim());
        } catch {
            // Fall back to standard filename pattern if percent-decoding fails.
        }
    }
    const simpleMatch = /filename="?([^";\n]+)"?/i.exec(header);
    return simpleMatch?.[1]?.trim() || fallback;
}
