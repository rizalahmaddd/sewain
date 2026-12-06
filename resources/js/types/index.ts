export type UnitCategory = 'mobil' | 'motor';

export type TransmissionType = 'manual' | 'matic';

export type BookingStatus =
    | 'pending_payment'
    | 'waiting_verification'
    | 'confirmed'
    | 'ongoing'
    | 'completed'
    | 'cancelled'
    | 'expired';

export type BookingSource = 'online' | 'manual';

export type PaymentMethod = 'transfer' | 'cash';

export type AdminRole = 'owner' | 'staff';

export type BookingEventType =
    | 'created'
    | 'proof_uploaded'
    | 'proof_rejected'
    | 'confirmed'
    | 'picked_up'
    | 'returned'
    | 'cancelled'
    | 'expired'
    | 'note';

export interface BankAccount {
    bank: string;
    account_number: string;
    account_name: string;
}

export interface SharedShop {
    name: string;
    tagline: string;
    logo_url: string | null;
    whatsapp: string;
    address: string;
}

export interface FullShop extends SharedShop {
    description: string;
    email: string;
    maps_url: string;
    open_time: string;
    close_time: string;
    payment_window_minutes: number;
    bank_accounts: BankAccount[];
    terms: string;
    pickup_instructions: string;
}

export interface Unit {
    id: number;
    name: string;
    category: UnitCategory;
    plate_number: string;
    transmission: TransmissionType;
    seats: number;
    year: number;
    description: string;
    daily_price: string;
    photo_url: string | null;
    is_active: boolean;
}

export interface AvailabilityUnit extends Unit {
    available: boolean;
    total_price: string;
}

export interface AdminUnit extends Unit {
    bookings_count: number;
}

export interface ShopResponse {
    shop: FullShop;
    units: Unit[];
}

export interface AvailabilityResponse {
    start_on: string;
    end_on: string;
    days: number;
    units: AvailabilityUnit[];
}

export interface UnitCalendarRange {
    start_on: string;
    end_on: string;
}

export interface UnitCalendarResponse {
    unavailable: UnitCalendarRange[];
}

export interface BookingEvent {
    type: BookingEventType;
    label: string;
    note: string | null;
    created_at: string;
    user?: string | null;
}

export interface Booking {
    code: string;
    status: BookingStatus;
    source: BookingSource;
    start_on: string;
    end_on: string;
    days: number;
    pickup_time: string;
    return_time: string;
    daily_price: string;
    total_price: string;
    customer_name: string;
    customer_phone: string;
    customer_email: string | null;
    notes: string | null;
    expires_at: string | null;
    payment_proof_uploaded_at: string | null;
    paid_at: string | null;
    payment_method: PaymentMethod | null;
    picked_up_at: string | null;
    returned_at: string | null;
    cancelled_at: string | null;
    cancel_reason: string | null;
    refund_amount?: string | null;
    rejection_reason: string | null;
    created_at: string;
    unit: Unit;
    events: BookingEvent[];
}

export interface AdminBookingDetail extends Booking {
    id_number: string | null;
    identity_photo_url: string | null;
    payment_proof_url: string | null;
    payment_sender_name: string | null;
    payment_sender_bank: string | null;
    admin_note: string | null;
    refund_amount: string | null;
    customer_blacklisted?: boolean;
    customer_blacklist_reason?: string | null;
}

export interface AdminBookingListItem {
    code: string;
    unit_id?: number;
    start_on: string;
    end_on: string;
    days?: number;
    pickup_time: string;
    return_time: string;
    status: BookingStatus;
    source: BookingSource;
    customer_name: string;
    customer_phone: string;
    total_price: string;
    expires_at: string | null;
    created_at?: string;
    unit?: Partial<Unit> & { name: string };
    unit_name?: string;
}

export interface BookingCounts {
    all: number;
    pending_payment: number;
    waiting_verification: number;
    confirmed: number;
    ongoing: number;
    completed: number;
    cancelled: number;
    expired: number;
}

export interface PaginationLink {
    url: string | null;
    label: string;
    active: boolean;
}

export interface PaginatedResponse<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
    links?: PaginationLink[];
}

export interface AdminUser {
    id: number;
    name: string;
    email: string;
    role: AdminRole;
    created_at?: string;
}

export interface DashboardStats {
    revenue_month: string;
    bookings_month: number;
    waiting_verification: number;
    pending_payment: number;
    ongoing: number;
    units_total: number;
    units_rented_today: number;
}

export interface RevenueChartPoint {
    date: string;
    revenue: string;
}

export interface DashboardResponse {
    today: string;
    stats: DashboardStats;
    revenue_chart: RevenueChartPoint[];
    needs_verification: Booking[];
    pickups_today: Booking[];
    returns_today: Booking[];
    upcoming: Booking[];
}

export interface CalendarBooking {
    code: string;
    unit_id: number;
    start_on: string;
    end_on: string;
    pickup_time: string;
    return_time: string;
    status: Extract<BookingStatus, 'pending_payment' | 'waiting_verification' | 'confirmed' | 'ongoing' | 'completed'>;
    customer_name: string;
    customer_phone: string;
    total_price: string;
    expires_at: string | null;
    source: BookingSource;
}

export interface CalendarBlock {
    id: number;
    unit_id: number;
    start_on: string;
    end_on: string;
    reason: string;
}

export interface CalendarResponse {
    month: string;
    units: Unit[];
    bookings: CalendarBooking[];
    blocks: CalendarBlock[];
}

export interface SharedPageProps {
    name?: string;
    shop?: SharedShop;
    demo?: boolean;
    [key: string]: unknown;
}

export interface ReportSummary {
    revenue: string;
    previous_revenue: string;
    paid_bookings: number;
    average_order_value: string;
    bookings_created: number;
    conversion_rate: number;
    cancelled: number;
    expired: number;
    rental_days: number;
    utilization_rate: number;
    active_units: number;
    average_days: number;
    new_customers: number;
    repeat_customers: number;
}

export interface ReportRevenueSeriesPoint {
    period: string;
    revenue: string;
    bookings: number;
}

export interface ReportUnitPerformance {
    unit_id: number;
    name: string;
    category: UnitCategory;
    plate_number: string;
    bookings: number;
    rental_days: number;
    revenue: string;
    utilization_rate: number;
}

export interface ReportCategoryBreakdown {
    category: UnitCategory;
    bookings: number;
    revenue: string;
}

export interface ReportSourceBreakdown {
    source: BookingSource;
    bookings: number;
    revenue: string;
}

export type ReportPaymentMethod = PaymentMethod | 'other';

export interface ReportPaymentMethodBreakdown {
    method: ReportPaymentMethod;
    bookings: number;
    revenue: string;
}

export interface ReportStatusBreakdown {
    status: BookingStatus;
    count: number;
}

export interface ReportTopCustomer {
    phone: string;
    name: string;
    bookings: number;
    revenue: string;
}

export interface ReportResponse {
    from: string;
    to: string;
    group: 'day' | 'month';
    summary: ReportSummary;
    revenue_series: ReportRevenueSeriesPoint[];
    by_unit: ReportUnitPerformance[];
    by_category: ReportCategoryBreakdown[];
    by_source: ReportSourceBreakdown[];
    by_payment_method: ReportPaymentMethodBreakdown[];
    status_breakdown: ReportStatusBreakdown[];
    top_customers: ReportTopCustomer[];
}

export type CustomerFilter = 'all' | 'repeat' | 'blacklisted';

export type CustomerSort = 'recent' | 'spent' | 'bookings';

export interface Customer {
    phone: string;
    name: string;
    email: string | null;
    bookings: number;
    completed: number;
    cancelled: number;
    total_spent: string;
    first_booking_at: string;
    last_booking_at: string;
    blacklisted: boolean;
    blacklist_reason: string | null;
}

export interface CustomerDetail extends Customer {
    id_number_masked: string | null;
    blacklisted_at: string | null;
    blacklisted_by: string | null;
}

export interface CustomerDetailResponse {
    customer: CustomerDetail;
    bookings: Booking[];
}

export interface ActivityItem {
    id: number;
    type: BookingEventType;
    label: string;
    note: string | null;
    created_at: string;
    user: { id: number; name: string } | null;
    booking: {
        code: string;
        customer_name: string;
        status: BookingStatus;
    };
    unit: {
        id: number;
        name: string;
    };
}

export type ExpenseCategory =
    | 'servis'
    | 'bbm'
    | 'cuci'
    | 'pajak'
    | 'asuransi'
    | 'gaji'
    | 'sewa_tempat'
    | 'marketing'
    | 'cicilan'
    | 'lainnya';

export interface Expense {
    id: number;
    spent_on: string;
    category: ExpenseCategory;
    unit_id: number | null;
    amount: string;
    description: string;
    receipt_url: string | null;
    created_at: string;
    unit?: Unit | null;
}

export interface ExpensesResponse {
    expenses: PaginatedResponse<Expense>;
    total_amount: string;
    categories: ExpenseCategory[];
}

export interface FinanceSummary {
    gross_income: string;
    refunds: string;
    net_income: string;
    expenses: string;
    net_profit: string;
    profit_margin: number;
    previous_net_profit: string;
    paid_bookings: number;
    expense_count: number;
}

export interface FinanceCashflowPoint {
    period: string;
    income: string;
    refunds: string;
    expenses: string;
    net: string;
}

export interface FinanceExpenseByCategory {
    category: ExpenseCategory;
    total: string;
    count: number;
}

export interface FinanceUnitProfitability {
    unit_id: number;
    name: string;
    plate_number: string;
    income: string;
    expenses: string;
    profit: string;
}

export interface FinanceIncomeByMethod {
    method: ReportPaymentMethod;
    total: string;
    bookings: number;
}

export interface FinanceResponse {
    from: string;
    to: string;
    group: 'day' | 'month';
    summary: FinanceSummary;
    cashflow: FinanceCashflowPoint[];
    expenses_by_category: FinanceExpenseByCategory[];
    by_unit: FinanceUnitProfitability[];
    general_expenses: string;
    income_by_method: FinanceIncomeByMethod[];
}
