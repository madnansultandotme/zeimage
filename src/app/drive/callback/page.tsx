import type { Metadata } from 'next';
import { Suspense } from 'react';
import { DriveCallbackView } from '@/components/drive/DriveCallbackView';

export const metadata: Metadata = { title: 'Connecting Google Drive — ZeImage', robots: { index: false } };

export default function DriveCallbackPage() {
  return (
    <Suspense fallback={null}>
      <DriveCallbackView />
    </Suspense>
  );
}
