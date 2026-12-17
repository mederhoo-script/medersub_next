'use client';

import { useEffect } from 'react';

const MIGRATION_KEY = 'medersub-pwa-migration-v2';

export default function PwaRegistration() {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    let cancelled = false;

    const registerAppWorker = async () => {
      if (cancelled || !navigator.onLine) return;

      try {
        let shouldMigrate = false;
        try {
          shouldMigrate = window.localStorage.getItem(MIGRATION_KEY) !== 'complete';
        } catch {
          // If storage is unavailable, avoid repeatedly deleting registrations.
        }

        if (shouldMigrate) {
          // Remove legacy registrations (including the old externally-imported
          // worker) and their caches before installing the app's generated worker.
          const registrations = await navigator.serviceWorker.getRegistrations();
          await Promise.all(registrations.map((registration) => registration.unregister()));

          if ('caches' in window) {
            const cacheNames = await window.caches.keys();
            await Promise.all(cacheNames.map((cacheName) => window.caches.delete(cacheName)));
          }
        }

        if (cancelled) return;

        const registration = await navigator.serviceWorker.register('/sw.js', {
          scope: '/',
          updateViaCache: 'none',
        });
        await registration.update().catch(() => undefined);

        if (shouldMigrate) {
          try {
            window.localStorage.setItem(MIGRATION_KEY, 'complete');
          } catch {
            // Registration still works when browser storage is restricted.
          }
        }
      } catch (error) {
        // PWA support is optional; never block authentication or page rendering.
        console.warn('[PWA] Service worker registration failed:', error);
      }
    };

    void registerAppWorker();
    window.addEventListener('online', registerAppWorker);

    return () => {
      cancelled = true;
      window.removeEventListener('online', registerAppWorker);
    };
  }, []);

  return null;
}
