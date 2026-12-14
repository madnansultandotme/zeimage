'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { FoldersView } from '@/components/folders/FoldersView';
import { ImagesView } from '@/components/images/ImagesView';
import { useAuth } from '@/components/providers/AuthProvider';
import { useWorkspace } from '@/components/providers/WorkspaceProvider';
import { SettingsView } from '@/components/settings/SettingsView';
import { UploadView } from '@/components/upload/UploadView';
import { isLegacyApiKeyPrefix } from '@/lib/api-keys';
import { fetchUserApiKeys } from '@/lib/firebase';
import { OverviewView } from './OverviewView';

/** Adapters that connect the dashboard views to the auth and workspace providers. */

export function OverviewRoute() {
  const router = useRouter();
  const { firebaseUser, driveConnected, connectDrive } = useAuth();
  const ws = useWorkspace();
  const uid = firebaseUser?.uid;
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);

  useEffect(() => {
    if (!uid) return;
    let current = true;
    fetchUserApiKeys(uid)
      .then((keys) => {
        if (current) setHasApiKey(keys.some((key) => !isLegacyApiKeyPrefix(key.prefix)));
      })
      .catch(() => {
        // Leave the checklist state unknown if the keys cannot be read.
      });
    return () => {
      current = false;
    };
  }, [uid]);

  return (
    <OverviewView
      images={ws.images}
      folders={ws.folders}
      storageConnection={ws.storageConnection}
      driveConnected={driveConnected}
      hasApiKey={hasApiKey}
      loading={ws.loadingImages}
      appUrl={ws.settings.appUrl}
      onNavigateUpload={() => router.push('/dashboard/upload')}
      onNavigateImages={() => router.push('/dashboard/images')}
      onNavigateSettings={() => router.push('/dashboard/settings')}
      onReconnectDrive={() => void connectDrive()}
      onPreviewImage={ws.setPreviewImage}
    />
  );
}

export function ImagesRoute() {
  const router = useRouter();
  const { driveConnected } = useAuth();
  const ws = useWorkspace();
  return (
    <ImagesView
      images={ws.images}
      folders={ws.folders}
      searchQuery={ws.searchQuery}
      onSearchChange={ws.setSearchQuery}
      selectedFolderFilter={ws.selectedFolderFilter}
      onFolderFilterChange={ws.setSelectedFolderFilter}
      driveConnected={driveConnected}
      loading={ws.loadingImages}
      hasMore={ws.hasMoreImages}
      loadingMore={ws.loadingMoreImages}
      onLoadMore={() => void ws.loadMoreImages()}
      appUrl={ws.settings.appUrl}
      onNavigateUpload={() => router.push('/dashboard/upload')}
      onPreview={ws.setPreviewImage}
      onRename={ws.renameImage}
      onMove={ws.moveImage}
      onBulkMove={ws.bulkMoveImages}
      onTogglePublic={ws.togglePublic}
      onRequestDelete={(image) => ws.setPendingConfirm({ kind: 'delete_image', image })}
      onRequestBulkDelete={(images) => ws.setPendingConfirm({ kind: 'bulk_delete_images', images })}
    />
  );
}

export function FoldersRoute() {
  const router = useRouter();
  const { driveConnected, connectDrive } = useAuth();
  const ws = useWorkspace();
  return (
    <FoldersView
      folders={ws.folders}
      images={ws.images}
      driveConnected={driveConnected}
      onReconnectDrive={() => void connectDrive()}
      onCreateFolder={ws.createFolder}
      onRenameFolder={ws.renameFolder}
      onRequestDeleteFolder={(folder) => ws.setPendingConfirm({ kind: 'delete_folder', folder })}
      onOpenFolderInImages={(folderId) => {
        ws.setSelectedFolderFilter(folderId);
        router.push('/dashboard/images');
      }}
    />
  );
}

export function UploadRoute() {
  const { driveConnected, connectDrive } = useAuth();
  const ws = useWorkspace();
  return (
    <UploadView
      folders={ws.folders}
      settings={ws.settings}
      driveConnected={driveConnected}
      onReconnectDrive={() => void connectDrive()}
      onUploadComplete={ws.refresh}
    />
  );
}

export function SettingsRoute() {
  const router = useRouter();
  const { firebaseUser, userProfile, driveConnected, connectDrive } = useAuth();
  const ws = useWorkspace();
  if (!firebaseUser || !userProfile) return null;
  return (
    <SettingsView
      uid={firebaseUser.uid}
      userEmail={userProfile.email}
      images={ws.images}
      folders={ws.folders}
      settings={ws.settings}
      storageConnection={ws.storageConnection}
      driveConnected={driveConnected}
      onReconnectDrive={() => void connectDrive()}
      onRequestDisconnectDrive={() => ws.setPendingConfirm({ kind: 'disconnect_drive' })}
      onDataUpdated={ws.refresh}
      onOpenDocs={() => router.push('/docs')}
    />
  );
}
