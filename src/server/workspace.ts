import 'server-only';
import { nanoid } from 'nanoid';
import type { SupportedMimeType } from '@/types/domain';
import type { Session } from './auth';
import { getDefaultMaxUploadMb, getDefaultRootFolderId } from './config';
import * as drive from './drive';
import { commit, getDoc, type DocData } from './firestore';
import { SUPPORTED_MIME_TYPES, uniqueFilename } from './image-validation';
import { assertOwnedBy } from './ownership';

/**
 * Resolves the Drive folder an operation targets: a user folder when `folderId` is given,
 * otherwise the user's configured root folder (created on first use).
 */
export async function resolveDriveFolder(
  session: Session & { driveToken: string },
  folderId: string | null | undefined,
): Promise<string> {
  if (folderId) {
    const folder = assertOwnedBy(
      await getDoc('folders', folderId, session.idToken),
      session.uid,
      'Target folder not found.',
    );
    return String(folder.driveFolderId);
  }
  const connection = await getDoc('storageConnections', session.uid, session.idToken);
  if (connection?.rootFolderId) return String(connection.rootFolderId);
  const root = await drive.ensureRootFolder(session.driveToken, 'ZeImage', getDefaultRootFolderId());
  return root.id;
}

/** Picks a filename that does not collide with what is already in the Drive folder. */
export async function availableFilename(
  session: Session & { driveToken: string },
  driveFolderId: string,
  desired: string,
): Promise<string> {
  const siblings = await drive.listFiles(session.driveToken, driveFolderId);
  return uniqueFilename(desired, siblings.map((f) => f.name));
}

export interface OwnerSettings {
  apiEnabled: boolean;
  /** Effective per-upload cap in MB: the owner's setting, never above the server-wide cap. */
  maxUploadSizeMb: number;
  allowedFormats: SupportedMimeType[];
  defaultPublic: boolean;
}

/**
 * Reads a user's saved workspace settings for API requests, which must not trust request fields.
 * A user who has never opened Settings has no document yet, so defaults apply.
 */
export async function loadOwnerSettings(uid: string, token: string): Promise<OwnerSettings> {
  const doc = await getDoc('appSettings', uid, token);
  const serverCap = getDefaultMaxUploadMb();
  const requested = Number(doc?.maxUploadSizeMb);
  return {
    apiEnabled: doc?.apiEnabled !== false,
    maxUploadSizeMb: Number.isFinite(requested) && requested >= 1 ? Math.min(requested, serverCap) : serverCap,
    allowedFormats: parseAllowedFormats(doc?.allowedFormats),
    defaultPublic: doc?.defaultPublic !== false,
  };
}

export function newImageId(): string {
  return `img_${nanoid(12)}`;
}

export function newFolderId(): string {
  return `fld_${nanoid(10)}`;
}

export function parseAllowedFormats(value: unknown): SupportedMimeType[] {
  if (!Array.isArray(value)) return SUPPORTED_MIME_TYPES;
  const valid = value.filter((m): m is SupportedMimeType => SUPPORTED_MIME_TYPES.includes(m as SupportedMimeType));
  return valid.length ? valid : SUPPORTED_MIME_TYPES;
}

/** Firestore writes for a new image: its catalog record, plus a public lookup entry when public. */
export function imageCreateWrites(input: {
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
  extension: string;
  isPublic: boolean;
}) {
  const writes: Array<Parameters<typeof commit>[0][number]> = [
    {
      op: 'create',
      collection: 'images',
      id: input.id,
      data: {
        id: input.id,
        userId: input.userId,
        folderId: input.folderId,
        driveFileId: input.driveFileId,
        filename: input.filename,
        originalFilename: input.originalFilename.slice(0, 255),
        mimeType: input.mimeType,
        size: input.size,
        width: input.width,
        height: input.height,
        extension: input.extension,
        public: input.isPublic,
        status: 'active',
      },
      timestamps: ['createdAt', 'updatedAt'],
    },
  ];
  if (input.isPublic) {
    writes.push({
      op: 'create',
      collection: 'publicImages',
      id: input.id,
      data: {
        id: input.id,
        userId: input.userId,
        driveFileId: input.driveFileId,
        mimeType: input.mimeType,
        filename: input.filename,
        size: input.size,
      },
      timestamps: ['createdAt'],
    });
  }
  return writes;
}

export function publicImageData(image: DocData, filename = String(image.filename)): DocData {
  return {
    id: String(image.id),
    userId: String(image.userId),
    driveFileId: String(image.driveFileId),
    mimeType: String(image.mimeType),
    filename,
    size: Number(image.size),
  };
}
