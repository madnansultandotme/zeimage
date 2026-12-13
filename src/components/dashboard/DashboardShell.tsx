'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/components/providers/AuthProvider';
import { useWorkspace, WorkspaceProvider } from '@/components/providers/WorkspaceProvider';
import { ImagePreviewModal } from '@/components/images/ImagePreviewModal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DashboardLayout, type DashboardTab } from './DashboardLayout';

const TAB_PATHS: Record<DashboardTab, string> = {
  dashboard: '/dashboard',
  images: '/dashboard/images',
  folders: '/dashboard/folders',
  upload: '/dashboard/upload',
  settings: '/dashboard/settings',
};

function tabFromPath(pathname: string): DashboardTab {
  const segment = pathname.split('/')[2];
  return segment && segment in TAB_PATHS ? (segment as DashboardTab) : 'dashboard';
}

/** Signed-in dashboard frame: sidebar, search, the image preview modal and the confirm dialog. */
function ShellContent({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { userProfile, driveConnected, connectDrive, signOut } = useAuth();
  const ws = useWorkspace();

  const confirm = describeConfirm(ws.pendingConfirm);

  return (
    <>
      <DashboardLayout
        activeTab={tabFromPath(pathname)}
        onSelectTab={(tab) => router.push(TAB_PATHS[tab])}
        onOpenDocs={() => router.push('/docs')}
        onGoLanding={() => router.push('/')}
        userProfile={userProfile!}
        driveConnected={driveConnected}
        onReconnectDrive={() => void connectDrive()}
        onSignOut={() => void signOut()}
        searchQuery={ws.searchQuery}
        onSearchChange={ws.setSearchQuery}
      >
        {children}
      </DashboardLayout>

      <ImagePreviewModal
        image={ws.previewImage}
        folders={ws.folders}
        appUrl={ws.settings.appUrl}
        driveConnected={driveConnected}
        onClose={() => ws.setPreviewImage(null)}
        onRename={ws.renameImage}
        onMove={ws.moveImage}
        onTogglePublic={ws.togglePublic}
        onRequestDelete={(image) => ws.setPendingConfirm({ kind: 'delete_image', image })}
      />

      <ConfirmDialog
        {...confirm}
        loading={ws.confirmBusy}
        onConfirm={() => void ws.runConfirmedAction()}
        onCancel={() => ws.setPendingConfirm(null)}
      />
    </>
  );
}

function describeConfirm(pending: ReturnType<typeof useWorkspace>['pendingConfirm']) {
  if (!pending) {
    return { open: false, title: '', description: '' };
  }
  switch (pending.kind) {
    case 'delete_image':
      return {
        open: true,
        title: `Delete "${pending.image.filename}"?`,
        description:
          'This will permanently delete the image from Google Drive and immediately disable its public /img/[id] URL.',
        confirmLabel: 'Delete Image',
        destructive: true,
        affectedItems: [pending.image.filename],
      };
    case 'bulk_delete_images':
      return {
        open: true,
        title: `Delete ${pending.images.length} selected images?`,
        description: 'This will permanently remove these files from Google Drive and disable their public URLs.',
        confirmLabel: `Delete ${pending.images.length} Images`,
        destructive: true,
        affectedItems: pending.images.map((i) => i.filename),
      };
    case 'delete_folder':
      return {
        open: true,
        title: `Delete folder "${pending.folder.name}"?`,
        description:
          'This will remove the folder from Google Drive and your workspace catalog. This action cannot be undone.',
        confirmLabel: 'Delete Folder',
        destructive: true,
        affectedItems: [pending.folder.name],
      };
    case 'disconnect_drive':
      return {
        open: true,
        title: 'Disconnect Google Drive?',
        description:
          'Disconnecting revokes ZeImage\'s access to your Google Drive and deletes the saved authorization. Uploads stay disabled until you connect again. Files already in Drive are not touched.',
        confirmLabel: 'Disconnect',
        destructive: true,
      };
  }
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { authReady, firebaseUser, userProfile } = useAuth();

  // Send signed-out visitors to the landing page once we know they are signed out.
  useEffect(() => {
    if (authReady && !firebaseUser) router.replace('/');
  }, [authReady, firebaseUser, router]);

  if (!authReady || !firebaseUser || !userProfile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAFA] text-sm text-slate-500">
        Loading your workspace…
      </div>
    );
  }

  return (
    <WorkspaceProvider>
      <ShellContent>{children}</ShellContent>
    </WorkspaceProvider>
  );
}
