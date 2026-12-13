export type UserRole = 'ADMIN' | 'USER';

export type SupportedMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif'
  | 'image/svg+xml';

export type SupportedExtension = 'jpg' | 'jpeg' | 'png' | 'webp' | 'gif' | 'svg';

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  photoUrl?: string;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export interface ImageRecord {
  id: string;
  userId: string;
  folderId: string | null;
  driveFileId: string;
  filename: string;
  originalFilename: string;
  mimeType: SupportedMimeType;
  size: number;
  width: number;
  height: number;
  extension: SupportedExtension;
  public: boolean;
  status: 'active' | 'missing';
  createdAt: string;
  updatedAt: string;
}

export interface FolderRecord {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  driveFolderId: string;
  createdAt: string;
  updatedAt: string;
}

export interface StorageConnection {
  id: string;
  userId: string;
  provider: 'google_drive';
  status: 'connected' | 'disconnected';
  accountEmail: string;
  rootFolderId: string;
  rootFolderName: string;
  lastSyncedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  id: string;
  userId: string;
  appName: string;
  appUrl: string;
  maxUploadSizeMb: number;
  allowedFormats: SupportedMimeType[];
  defaultPublic: boolean;
  apiEnabled: boolean;
  updatedAt: string;
}

export interface ApiKeyRecord {
  id: string;
  userId: string;
  label: string;
  prefix: string;
  keyHash: string;
  createdAt: string;
}

export interface SyncSummary {
  checkedCount: number;
  activeCount: number;
  missingCount: number;
  updatedCount: number;
  importedCount: number;
  missingIds: string[];
  updatedRecords: Array<{ id: string; filename: string; size: number }>;
  importedFiles: Array<{
    driveFileId: string;
    filename: string;
    mimeType: SupportedMimeType;
    size: number;
    width: number;
    height: number;
    extension: SupportedExtension;
    folderDriveId: string | null;
  }>;
}
