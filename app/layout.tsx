import type { Metadata, Viewport } from "next";
import "./globals.css";
import { MessageCircle } from 'lucide-react';
import PwaRegistration from '@/components/pwa-registration';

// Removed Google Fonts and global third-party scripts to keep initial page
// parsing and authentication hydration independent of external networks.

export const viewport: Viewport = {
  themeColor: "#F20B70",
};

export const metadata: Metadata = {
  title: "MEDERSUB",
  description: "Secure Instant Top-up Platform",
  icons: { icon: "/assets/medersub-icon.svg", apple: "/assets/medersub-icon.svg" },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "MEDERSUB VTU",
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      style={{
        ['--tg-viewport-height' as any]: '100vh',
        ['--tg-viewport-stable-height' as any]: '100vh',
      } as React.CSSProperties}
    >
      <body className="antialiased font-sans">
        <PwaRegistration />
        {children}
        <a
          href="https://wa.me/2348034295030"
          target="_blank"
          rel="noopener noreferrer"
          className="fixed bottom-18 right-0 bg-green-500 hover:bg-green-600 text-white p-3 rounded-full shadow-2xl hover:shadow-green-500/50 transition-all duration-300 hover:scale-110 z-[9999] flex items-center gap-2 animate-pulse hover:animate-none"
          aria-label="Contact us on WhatsApp"
          style={{
            boxShadow: '0 10px 40px rgba(34, 197, 94, 0.4), 0 0 0 0 rgba(34, 197, 94, 0.7)',
          }}
        >
          <MessageCircle className="h-6 w-6" />
        </a>
      </body>
    </html>
  );
}
