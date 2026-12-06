import { Head, Link, usePage } from '@inertiajs/react';
import { ArrowLeftIcon, SearchIcon } from '@/components/Icons';
import { PublicLayout } from '@/layouts/PublicLayout';
import type { SharedPageProps } from '@/types';

interface Props {
    error: {
        status: number;
        message?: string;
    };
}

function getIndonesianErrorCopy(status: number, rawMessage?: string): { title: string; description: string } {
    switch (status) {
        case 404:
            return {
                title: 'Halaman tidak ditemukan',
                description: 'Link yang Anda buka mungkin sudah berubah atau tidak tersedia.',
            };
        case 403:
            return {
                title: 'Akses ditolak',
                description: 'Anda tidak memiliki izin untuk membuka halaman ini.',
            };
        case 429:
            return {
                title: 'Terlalu banyak permintaan',
                description: 'Silakan tunggu sebentar sebelum mencoba kembali.',
            };
        default:
            if (status >= 500) {
                return {
                    title: 'Terjadi gangguan pada server',
                    description: 'Kami sedang mengalami kendala teknis sementara. Coba lagi sebentar lagi.',
                };
            }
            return {
                title: 'Terjadi kesalahan',
                description: rawMessage?.trim() || 'Permintaan tidak dapat diproses saat ini.',
            };
    }
}

export default function Error({ error }: Props) {
    const { props } = usePage<SharedPageProps>();
    const shopName = props.shop?.name || props.name || 'Jogja Trans Rental';
    const copy = getIndonesianErrorCopy(error.status, error.message);

    return (
        <PublicLayout maxWidth="max-w-3xl">
            <Head title={`${error.status}: ${copy.title} | ${shopName}`} />

            <div className="mx-auto my-8 max-w-lg overflow-hidden rounded-3xl border border-[#DDD8CE] bg-white text-center sm:my-14">
                <div className="bg-[#143D2D] px-6 py-5 text-white">
                    <p className="font-mono text-xs font-bold text-[#F3C86A]">Error {error.status}</p>
                    <h1 className="font-display mt-1 text-2xl font-extrabold tracking-tight text-white">
                        {copy.title}
                    </h1>
                </div>

                <div className="p-6 sm:p-8">
                    <p className="text-sm leading-relaxed text-[#525E57]">{copy.description}</p>

                    <div className="mt-6 flex flex-col justify-center gap-2.5 sm:flex-row">
                        <Link
                            href="/"
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#1B543E] px-5 text-sm font-bold text-white transition hover:bg-[#236B4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                        >
                            <ArrowLeftIcon className="size-4" />
                            Beranda
                        </Link>
                        <Link
                            href="/cek-booking"
                            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#948D7E] bg-[#F7F5F0] px-5 text-sm font-bold text-[#1C2420] transition hover:bg-[#EAE6DC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B543E]"
                        >
                            <SearchIcon className="size-4 text-[#1B543E]" />
                            Cek Booking
                        </Link>
                    </div>
                </div>
            </div>
        </PublicLayout>
    );
}
