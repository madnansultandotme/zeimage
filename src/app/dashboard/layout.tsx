import type { Metadata } from 'next';
import { DashboardShell } from '@/components/dashboard/DashboardShell';

export const metadata: Metadata = { title: 'Dashboard — ImageVault', robots: { index: false } };

export default function DashboardLayoutRoute({ children }: LayoutProps<'/dashboard'>) {
  return <DashboardShell>{children}</DashboardShell>;
}
