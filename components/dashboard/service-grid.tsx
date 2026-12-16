import { Smartphone, Wifi, Tv, Zap, GraduationCap, Ticket, ShoppingBag } from 'lucide-react';
import Link from 'next/link';

const services = [
    { icon: Smartphone, label: 'Airtime', color: 'bg-orange-100 text-orange-600', href: '/dashboard/airtime' },
    { icon: Wifi, label: 'Data', color: 'bg-green-100 text-green-600', href: '/dashboard/data' },
    { icon: Tv, label: 'TV', color: 'bg-purple-100 text-purple-600', href: '/dashboard/cable' },
    { icon: ShoppingBag, label: 'Pro Accounts', color: 'bg-indigo-100 text-indigo-600', href: '/dashboard/digital-products?search=Pro' },
    { icon: Zap, label: 'Electricity', color: 'bg-yellow-100 text-yellow-600', href: '/dashboard/electricity' },
    { icon: GraduationCap, label: 'Education', color: 'bg-blue-100 text-blue-600', href: '/dashboard/education' },
    { icon: Ticket, label: 'Pins', color: 'bg-pink-100 text-pink-600', href: '/dashboard/coming-soon?feature=Recharge+Pins' },
    { label: 'GPT Pro', logo: 'openai', color: 'bg-emerald-50', href: '/dashboard/digital-products?search=GPT' },
    { label: 'Claude Pro', logo: 'anthropic', color: 'bg-orange-50', href: '/dashboard/digital-products?search=Claude' },
    { label: 'Canva Pro', logo: 'canva', color: 'bg-blue-50', href: '/dashboard/digital-products?search=Canva' },
    { label: 'CapCut Pro', logo: 'capcut', color: 'bg-gray-100', href: '/dashboard/digital-products?search=CapCut' },
    { label: 'Microsoft 365', logo: 'microsoft365', color: 'bg-indigo-50', href: '/dashboard/digital-products?search=Microsoft' },
];

export default function ServiceGrid() {
    return (
        <div className="grid grid-cols-4 gap-y-6 gap-x-2 sm:gap-6 mt-8">
            {services.map((service) => (
                <Link key={service.label} href={service.href} className="flex flex-col items-center gap-2 group cursor-pointer">
                    <div className={`h-12 w-12 sm:h-14 sm:w-14 rounded-full flex items-center justify-center transition-transform transform group-hover:scale-110 ${service.color}`}>
                        {service.logo ? (
                            <img
                                src={`https://cdn.simpleicons.org/${service.logo}`}
                                alt=""
                                aria-hidden="true"
                                loading="lazy"
                                className="h-6 w-6 sm:h-7 sm:w-7 object-contain"
                            />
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
