'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { DocumentSnapshot } from 'firebase/firestore';
import {
  createFolderRecord,
  deleteFolderRecord,
  deleteImageRecord,
  disconnectDrive,
  renameFolderRecord,
  updateImageRecord,
} from '@/lib/api-client';
import {
  disconnectStorageConnection,
  fetchOrCreateAppSettings,
  fetchUserFolders,
  fetchUserImagesPage,
  fetchUserStorageConnection,
} from '@/lib/firebase';
import type { AppSettings, FolderRecord, ImageRecord, StorageConnection } from '@/types/domain';
import { useToast } from '@/components/ui/Toast';
import { useAuth } from './AuthProvider';

export type PendingConfirm =
  | { kind: 'delete_image'; image: ImageRecord }
  | { kind: 'bulk_delete_images'; images: ImageRecord[] }
  | { kind: 'delete_folder'; folder: FolderRecord }
  | { kind: 'disconnect_drive' }
  | null;

const DEFAULT_SETTINGS: AppSettings = {
  id: 'default',
  userId: 'default',
  appName: 'ZeImage',
  appUrl: 'http://localhost:3000',
  maxUploadSizeMb: 15,
  allowedFormats: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'],
  defaultPublic: true,
  apiEnabled: true,
  updatedAt: new Date(0).toISOString(),
};

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : 'Please try again.');

interface WorkspaceContextValue {
  images: ImageRecord[];
  folders: FolderRecord[];
  storageConnection: StorageConnection | null;
  settings: AppSettings;
  loadingImages: boolean;
  hasMoreImages: boolean;
  loadingMoreImages: boolean;

  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedFolderFilter: string;
  setSelectedFolderFilter: (id: string) => void;

  previewImage: ImageRecord | null;
  setPreviewImage: (image: ImageRecord | null) => void;
  pendingConfirm: PendingConfirm;
  setPendingConfirm: (confirm: PendingConfirm) => void;
  confirmBusy: boolean;
  runConfirmedAction: () => Promise<void>;

  refresh: () => Promise<void>;
  loadMoreImages: () => Promise<void>;
  renameImage: (img: ImageRecord, name: string) => Promise<void>;
  moveImage: (img: ImageRecord, folderId: string | null) => Promise<void>;
  bulkMoveImages: (imgs: ImageRecord[], folderId: string | null) => Promise<void>;
  togglePublic: (img: ImageRecord) => Promise<void>;
  createFolder: (name: string, parentId: string | null) => Promise<void>;
  renameFolder: (folder: FolderRecord, name: string) => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function useWorkspace(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside <WorkspaceProvider>.');
  return ctx;
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const { firebaseUser, userProfile, setDriveConnected } = useAuth();

  const [images, setImages] = useState<ImageRecord[]>([]);
  const [cursor, setCursor] = useState<DocumentSnapshot | null>(null);
  const [hasMoreImages, setHasMoreImages] = useState(false);
  const [loadingImages, setLoadingImages] = useState(true);
  const [loadingMoreImages, setLoadingMoreImages] = useState(false);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [storageConnection, setStorageConnection] = useState<StorageConnection | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFolderFilter, setSelectedFolderFilter] = useState('all');
  const [previewImage, setPreviewImage] = useState<ImageRecord | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const uid = firebaseUser?.uid;
  const isAdmin = userProfile?.role === 'ADMIN';

  const refresh = useCallback(async () => {
    if (!uid) return;
    setLoadingImages(true);
    try {
      const [page, folderList, connection, appSettings] = await Promise.all([
        fetchUserImagesPage({ uid, isAdmin, pageSize: 24 }),
        fetchUserFolders(uid, isAdmin),
        fetchUserStorageConnection(uid),
        fetchOrCreateAppSettings(uid, window.location.origin),
      ]);
      setImages(page.items);
      setCursor(page.lastDoc);
      setHasMoreImages(page.hasMore);
      setFolders(folderList);
      setStorageConnection(connection);
      setSettings(appSettings);
    } catch (err) {
      toast({ title: 'Unable to load library', description: errorMessage(err), variant: 'error' });
    } finally {
      setLoadingImages(false);
    }
  }, [uid, isAdmin, toast]);

  // This provider only mounts for a signed-in user (see DashboardShell), so load on mount.
  useEffect(() => {
    // Started from a microtask: refresh() sets the loading flag, which must not happen synchronously in an effect body.
    void Promise.resolve().then(refresh);
  }, [refresh]);

  const loadMoreImages = useCallback(async () => {
    if (!uid || !hasMoreImages || loadingMoreImages) return;
    setLoadingMoreImages(true);
    try {
      const page = await fetchUserImagesPage({ uid, isAdmin, pageSize: 24, cursor });
      setImages((prev) => [...prev, ...page.items]);
      setCursor(page.lastDoc);
      setHasMoreImages(page.hasMore);
    } catch (err) {
      toast({ title: 'Unable to load more images', description: errorMessage(err), variant: 'error' });
    } finally {
      setLoadingMoreImages(false);
    }
  }, [uid, isAdmin, cursor, hasMoreImages, loadingMoreImages, toast]);

  const patchImage = useCallback(
    (id: string, patch: Partial<ImageRecord>) => {
      setImages((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));
      setPreviewImage((current) => (current?.id === id ? { ...current, ...patch } : current));
    },
    [],
  );

  const renameImage = useCallback(
    async (img: ImageRecord, name: string) => {
      try {
        const res = await updateImageRecord(img.id, { filename: name });
        patchImage(img.id, { filename: res.filename });
        toast({ title: 'Image renamed', variant: 'success' });
      } catch (err) {
        toast({ title: 'Rename failed', description: errorMessage(err), variant: 'error' });
      }
    },
    [patchImage, toast],
  );

  const moveImage = useCallback(
    async (img: ImageRecord, folderId: string | null) => {
      try {
        await updateImageRecord(img.id, { folderId });
        patchImage(img.id, { folderId });
        toast({ title: 'Image moved', variant: 'success' });
      } catch (err) {
        toast({ title: 'Move failed', description: errorMessage(err), variant: 'error' });
      }
    },
    [patchImage, toast],
  );

  const bulkMoveImages = useCallback(
    async (selected: ImageRecord[], folderId: string | null) => {
      try {
        for (const img of selected) await updateImageRecord(img.id, { folderId });
        await refresh();
        toast({ title: `Moved ${selected.length} image(s)`, variant: 'success' });
      } catch (err) {
        toast({ title: 'Bulk move failed', description: errorMessage(err), variant: 'error' });
      }
    },
    [refresh, toast],
  );

  const togglePublic = useCallback(
    async (img: ImageRecord) => {
      try {
        const res = await updateImageRecord(img.id, { public: !img.public });
        patchImage(img.id, { public: res.public });
        toast({ title: res.public ? 'Image is now public' : 'Image is now private', variant: 'success' });
      } catch (err) {
        toast({ title: 'Visibility update failed', description: errorMessage(err), variant: 'error' });
      }
    },
    [patchImage, toast],
  );

  const createFolder = useCallback(
    async (name: string, parentId: string | null) => {
      try {
        await createFolderRecord(name, parentId);
        await refresh();
        toast({ title: `Folder "${name}" created`, variant: 'success' });
      } catch (err) {
        toast({ title: 'Unable to create folder', description: errorMessage(err), variant: 'error' });
      }
    },
    [refresh, toast],
  );

  const renameFolder = useCallback(
    async (folder: FolderRecord, name: string) => {
      try {
        await renameFolderRecord(folder.id, name);
        await refresh();
        toast({ title: 'Folder renamed', variant: 'success' });
      } catch (err) {
        toast({ title: 'Unable to rename folder', description: errorMessage(err), variant: 'error' });
      }
    },
    [refresh, toast],
  );

  const runConfirmedAction = useCallback(async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      switch (pendingConfirm.kind) {
        case 'delete_image': {
          const { image } = pendingConfirm;
          await deleteImageRecord(image.id);
          setImages((prev) => prev.filter((i) => i.id !== image.id));
          setPreviewImage((current) => (current?.id === image.id ? null : current));
          toast({ title: 'Image deleted from Google Drive and library', variant: 'success' });
          break;
        }
        case 'bulk_delete_images':
          for (const img of pendingConfirm.images) await deleteImageRecord(img.id);
          await refresh();
          toast({ title: `Deleted ${pendingConfirm.images.length} image(s)`, variant: 'success' });
          break;
        case 'delete_folder':
          await deleteFolderRecord(pendingConfirm.folder.id);
          await refresh();
          toast({ title: 'Folder deleted', variant: 'success' });
          break;
        case 'disconnect_drive':
          await disconnectDrive();
          if (uid) await disconnectStorageConnection(uid);
          setDriveConnected(false);
          await refresh();
          toast({ title: 'Google Drive disconnected', variant: 'info' });
          break;
      }
      setPendingConfirm(null);
    } catch (err) {
      toast({ title: 'Action failed', description: errorMessage(err), variant: 'error' });
    } finally {
      setConfirmBusy(false);
    }
  }, [pendingConfirm, uid, refresh, setDriveConnected, toast]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      images,
      folders,
      storageConnection,
      settings,
      loadingImages,
      hasMoreImages,
      loadingMoreImages,
      searchQuery,
      setSearchQuery,
      selectedFolderFilter,
      setSelectedFolderFilter,
      previewImage,
      setPreviewImage,
      pendingConfirm,
      setPendingConfirm,
      confirmBusy,
      runConfirmedAction,
      refresh,
      loadMoreImages,
      renameImage,
      moveImage,
      bulkMoveImages,
      togglePublic,
      createFolder,
      renameFolder,
    }),
    [
      images, folders, storageConnection, settings, loadingImages, hasMoreImages, loadingMoreImages,
      searchQuery, selectedFolderFilter, previewImage, pendingConfirm, confirmBusy,
      runConfirmedAction, refresh, loadMoreImages, renameImage, moveImage, bulkMoveImages,
      togglePublic, createFolder, renameFolder,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}
