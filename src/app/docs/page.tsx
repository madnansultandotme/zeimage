import type { Metadata } from 'next';
import { DocsRoute } from '@/components/docs/DocsRoute';

export const metadata: Metadata = { title: 'Developer Documentation — ZeImage' };

export default function DocsRoutePage() {
  return <DocsRoute />;
}
