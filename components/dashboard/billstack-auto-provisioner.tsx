'use client';

import { useEffect } from 'react';

export default function BillStackAutoProvisioner() {
  useEffect(() => {
    let cancelled = false;
    fetch('/api/payments/billstack/accounts', { method: 'GET', cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok && response.status !== 503 && !cancelled) {
          const result = await response.json().catch(() => ({}));
          console.warn('[billstack] Automatic Providus provisioning unavailable:', result.error || response.status);
        }
      })
      .catch((error) => {
        if (!cancelled) console.warn('[billstack] Automatic account provisioning request failed:', error);
      });
    return () => { cancelled = true; };
  }, []);

  return null;
}
