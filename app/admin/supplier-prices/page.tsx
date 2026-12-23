import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-auth';
import SupplierPriceIntelligence from '@/components/admin/supplier-price-intelligence';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function SupplierPricesPage() {
  if (!await requireAdmin()) redirect('/login');
  return <SupplierPriceIntelligence />;
}
