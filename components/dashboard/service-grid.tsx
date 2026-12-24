import { Smartphone, Wifi, Tv, Zap, GraduationCap, ShoppingBag, CreditCard } from 'lucide-react';
import Link from 'next/link';

const services = [
    { icon: Smartphone, label: 'Airtime', color: 'bg-orange-100 text-orange-600', href: '/dashboard/airtime' },
    { icon: Wifi, label: 'Data', color: 'bg-green-100 text-green-600', href: '/dashboard/data' },
    { icon: CreditCard, label: 'Recharge PIN', color: 'bg-pink-100 text-pink-600', href: '/dashboard/recharge-pin' },
    { icon: Tv, label: 'TV', color: 'bg-purple-100 text-purple-600', href: '/dashboard/cable' },
    { brand: 'capcut', label: 'CapCut Pro', color: 'bg-gray-100', href: '/dashboard/digital-products?search=CapCut' },
    { icon: Zap, label: 'Electricity', color: 'bg-yellow-100 text-yellow-600', href: '/dashboard/electricity' },
    { icon: GraduationCap, label: 'Education', color: 'bg-blue-100 text-blue-600', href: '/dashboard/education' },

    { brand: 'gemini', label: 'Gemini', color: 'bg-blue-50', href: '/dashboard/digital-products?search=Gemini' },
    { brand: 'openai', label: 'GPT Pro', color: 'bg-emerald-50', href: '/dashboard/digital-products?search=GPT' },
    { brand: 'claude', label: 'Claude Pro', color: 'bg-orange-50', href: '/dashboard/digital-products?search=Claude' },
    { brand: 'canva', label: 'Canva Pro', color: 'bg-blue-50', href: '/dashboard/digital-products?search=Canva' },
    { icon: ShoppingBag, label: 'Pro Accounts', color: 'bg-indigo-100 text-indigo-600', href: '/dashboard/digital-products?search=Pro' },
    { brand: 'microsoft', label: 'Microsoft 365', color: 'bg-indigo-50', href: '/dashboard/digital-products?search=Microsoft' },
];

function BrandMark({ brand }: { brand: string }) {
    if (brand === 'microsoft') {
        return (
            <svg viewBox="0 0 24 24" className="h-7 w-7" aria-hidden="true">
                <path fill="#F25022" d="M2 2h9.5v9.5H2z" />
                <path fill="#7FBA00" d="M12.5 2H22v9.5h-9.5z" />
                <path fill="#00A4EF" d="M2 12.5h9.5V22H2z" />
                <path fill="#FFB900" d="M12.5 12.5H22V22h-9.5z" />
            </svg>
        );
    }

    if (brand === 'capcut') {
        return (
            <svg viewBox="0 0 32 32" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 9h22L5 23h22M10 5l12 22" />
            </svg>
        );
    }

    const marks: Record<string, { text: string; className: string }> = {
        gemini: { text: '✦', className: 'text-blue-600' },
        openai: { text: '◎', className: 'text-emerald-700' },
        claude: { text: 'A', className: 'font-serif text-orange-700' },
        canva: { text: 'C', className: 'font-serif italic text-blue-600' },
    };
    const mark = marks[brand] ?? { text: brand.slice(0, 1).toUpperCase(), className: 'text-gray-700' };

    return <span className={`text-2xl font-bold leading-none ${mark.className}`} aria-hidden="true">{mark.text}</span>;
}

export default function ServiceGrid() {
    return (
        <div className="grid grid-cols-4 gap-y-5 gap-x-2 sm:gap-6 mt-2">
            {services.map((service) => (
                <Link key={service.label} href={service.href} className="flex flex-col items-center gap-2 group cursor-pointer">
                    <div className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center transition-transform transform group-hover:scale-110 ${service.color}`}>
                        {service.brand ? (
                            <BrandMark brand={service.brand} />
                        ) : service.icon ? (
                            <service.icon className="h-6 w-6 sm:h-7 sm:w-7" />
                        ) : null}
                    </div>
                    <span className="text-xs sm:text-sm font-medium text-gray-700 text-center">{service.label}</span>
                </Link>
            ))}
        </div>
    );
}
