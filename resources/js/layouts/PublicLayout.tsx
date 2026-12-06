import { Link, usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { MapPinIcon, SearchIcon, WhatsAppIcon } from '@/components/Icons';
import { ToastViewport } from '@/components/Toast';
import { ShopLogo } from '@/components/Ui';
import { toWhatsAppNumber } from '@/lib/format';
import type { SharedPageProps, SharedShop } from '@/types';

interface PublicLayoutProps {
    children: ReactNode;
    maxWidth?: string;
    shopOverride?: Partial<SharedShop> | null;
    rightAction?: ReactNode;
    showFloatingWhatsApp?: boolean;
}

export function PublicLayout({
    children,
    maxWidth = 'max-w-6xl',
    shopOverride,
    rightAction,
    showFloatingWhatsApp = false,
}: PublicLayoutProps) {
    const { props } = usePage<SharedPageProps>();
    const sharedShop = props.shop;
    const appName = typeof props.name === 'string' && props.name.trim() !== '' ? props.name : 'Jogja Trans Rental';

    const shopName = shopOverride?.name || sharedShop?.name || appName;
    const shopTagline = shopOverride?.tagline || sharedShop?.tagline || 'Sewa mobil & motor, jadwal langsung terkunci';
    const logoUrl = shopOverride?.logo_url !== undefined ? shopOverride.logo_url : (sharedShop?.logo_url ?? null);
    const whatsapp = shopOverride?.whatsapp || sharedShop?.whatsapp || '';
    const address = shopOverride?.address || sharedShop?.address || '';

    const waHref = whatsapp
        ? `https://wa.me/${toWhatsAppNumber(whatsapp)}?text=${encodeURIComponent(`Halo ${shopName}, saya mau tanya ketersediaan sewa kendaraan.`)}`
        : null;

    return (
        <div className="flex min-h-screen flex-col bg-[#F7F5F0] text-[#1C2420] selection:bg-[#F3C86A]/50 selection:text-[#143D2D]">
            <a
                href="#main-content"
                className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[70] focus:rounded-xl focus:bg-[#1B543E] focus:px-4 focus:py-2.5 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
            >
                Langsung ke konten utama
            </a>
            <ToastViewport />
            {props.demo && (
                <p className="bg-[#143D2D] px-4 py-2 text-center text-xs font-semibold text-white sm:text-sm">
                    Ini situs demo. Data direset tiap jam, jangan unggah KTP atau data asli.
                </p>
            )}

            <header className="sticky top-0 z-30 border-b border-[#DDD8CE] bg-[#F7F5F0]/95 backdrop-blur-sm">
                <div
                    className={`mx-auto flex h-15 w-full ${maxWidth} items-center justify-between gap-2 px-3.5 sm:h-16 sm:gap-3 sm:px-6`}
                >
                    <Link
                        href="/"
                        className="group flex min-h-11 min-w-0 items-center gap-2 rounded-xl pr-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] sm:gap-2.5 sm:pr-2"
                    >
                        <ShopLogo name={shopName} logoUrl={logoUrl} size="sm" />
                        <span className="font-display truncate text-[15px] font-bold tracking-tight text-[#1C2420] transition-colors group-hover:text-[#1B543E] sm:text-lg">
                            {shopName}
                        </span>
                    </Link>

                    {rightAction ?? (
                        <nav aria-label="Navigasi utama" className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                            <Link
                                href="/#armada"
                                className="hidden min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#525E57] transition hover:bg-[#EAE6DC] hover:text-[#1C2420] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] md:inline-flex"
                            >
                                Armada
                            </Link>
                            <Link
                                href="/#cara-booking"
                                className="hidden min-h-11 items-center rounded-xl px-3 text-sm font-semibold text-[#525E57] transition hover:bg-[#EAE6DC] hover:text-[#1C2420] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] md:inline-flex"
                            >
                                Cara Sewa
                            </Link>
                            <Link
                                href="/cek-booking"
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#948D7E] bg-white px-2.5 text-xs font-bold text-[#1C2420] transition hover:border-[#1B543E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] sm:px-3.5 sm:text-sm"
                            >
                                <SearchIcon className="size-4 text-[#1B543E]" />
                                <span>Cek Booking</span>
                            </Link>
                            {waHref && (
                                <>
                                    <a
                                        href={waHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        aria-label="Chat WhatsApp admin"
                                        className="inline-flex size-11 items-center justify-center rounded-xl bg-[#1B543E] text-[#D7E8DF] transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] sm:hidden"
                                    >
                                        <WhatsAppIcon className="size-5" />
                                    </a>
                                    <a
                                        href={waHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="hidden min-h-11 items-center gap-2 rounded-xl bg-[#1B543E] px-4 text-sm font-semibold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E] sm:inline-flex"
                                    >
                                        <WhatsAppIcon className="size-4 text-[#D7E8DF]" />
                                        <span>WhatsApp</span>
                                    </a>
                                </>
                            )}
                        </nav>
                    )}
                </div>
            </header>

            <main id="main-content" className={`mx-auto w-full flex-1 ${maxWidth} px-4 py-6 sm:px-6 sm:py-8`}>
                {children}
            </main>

            <footer className="mt-10 border-t border-[#215943] bg-[#143D2D] py-8 pb-[max(2rem,env(safe-area-inset-bottom))] text-[#D7E8DF]">
                <div className={`mx-auto ${maxWidth} px-4 sm:px-6`}>
                    <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
                        <div className="max-w-md space-y-2">
                            <div className="flex items-center gap-2.5">
                                <ShopLogo name={shopName} logoUrl={logoUrl} size="sm" />
                                <p className="font-display text-base font-bold text-white">{shopName}</p>
                            </div>
                            {address ? (
                                <p className="inline-flex items-start gap-2 text-xs leading-relaxed text-[#D7E8DF]">
                                    <MapPinIcon className="mt-0.5 size-3.5 shrink-0 text-[#F3C86A]" />
                                    <span>{address}</span>
                                </p>
                            ) : (
                                <p className="text-xs text-[#D7E8DF]">{shopTagline}</p>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                            <Link
                                href="/#armada"
                                className="inline-flex min-h-11 items-center rounded-lg font-medium text-[#D7E8DF] transition hover:text-[#F3C86A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A] lg:min-h-0"
                            >
                                Armada
                            </Link>
                            <Link
                                href="/cek-booking"
                                className="inline-flex min-h-11 items-center rounded-lg font-medium text-[#D7E8DF] transition hover:text-[#F3C86A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A] lg:min-h-0"
                            >
                                Cek Booking
                            </Link>
                            {waHref && (
                                <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg font-semibold text-[#F3C86A] transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A] lg:min-h-0"
                                >
                                    <WhatsAppIcon className="size-3.5" />
                                    WhatsApp
                                </a>
                            )}
                            <Link
                                href="/admin/login"
                                className="inline-flex min-h-11 items-center rounded-lg text-[#D7E8DF]/85 underline decoration-[#D7E8DF]/35 underline-offset-4 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A] lg:min-h-0"
                            >
                                Portal Admin
                            </Link>
                        </div>
                    </div>
                </div>
            </footer>

            {showFloatingWhatsApp && waHref && (
                <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Chat WhatsApp admin"
                    className="no-print fixed right-6 bottom-6 z-30 hidden min-h-12 items-center gap-2 rounded-full border border-[#F3C86A]/50 bg-[#143D2D] px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:bg-[#1B543E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3C86A] active:scale-[0.98] sm:inline-flex"
                >
                    <WhatsAppIcon className="size-5 text-[#F3C86A]" />
                    <span>Tanya Admin</span>
                </a>
            )}
        </div>
    );
}
