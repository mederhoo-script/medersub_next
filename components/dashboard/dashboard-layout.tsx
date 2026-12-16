'use client';
import { ReactNode } from 'react';
import Sidebar from '@/components/dashboard/sidebar';
import MobileNav from '@/components/dashboard/mobile-nav';
import PushNotificationBootstrap from '@/components/dashboard/push-notification-bootstrap';
import PhoneNumberPrompt from '@/components/dashboard/phone-number-prompt';
import DashboardBackButton from '@/components/dashboard/dashboard-back-button';
import AnnouncementPopup from '@/components/dashboard/announcement-popup';
import FundingStatusChecker from '@/components/dashboard/funding-status-checker';
import BillStackAutoProvisioner from '@/components/dashboard/billstack-auto-provisioner';

export default function DashboardLayoutWrapper({ children }: { children: ReactNode }) {
    return (
        <div className="min-h-screen bg-gray-50 flex">
            {/* Sidebar for Desktop */}
            <Sidebar />

            {/* Main Content Area */}
            <main className="flex-1 pb-20 md:pb-0 overflow-x-hidden">
                <div className="max-w-4xl mx-auto px-4 pt-0 pb-4 md:px-8 md:pt-0 md:pb-8">
                    <DashboardBackButton />
                    {children}
                </div>
            </main>

            {/* Mobile Navigation */}
            <MobileNav />
            <PushNotificationBootstrap />
            <PhoneNumberPrompt />
            <AnnouncementPopup />
            <FundingStatusChecker />
            <BillStackAutoProvisioner />
        </div>
    );
}
