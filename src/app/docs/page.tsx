import type { Metadata } from 'next';
import { DocsRoute } from '@/components/docs/DocsRoute';

export const metadata: Metadata = { title: 'Developer Documentation — ImageVault' };

export default function DocsRoutePage() {
  return <DocsRoute />;
}
