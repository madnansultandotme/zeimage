import 'server-only';
import { z } from 'zod';

const id = (what: string, max = 64) => z.string().regex(new RegExp(`^[a-zA-Z0-9_-]{1,${max}}$`), `Invalid ${what} ID`);
const name = (what: string) =>
  z.string().trim().min(1, `${what} is required`).max(120, `${what} must be 120 characters or fewer`);

const mimeType = z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']);

export const updateImageSchema = z.object({
  filename: z.string().trim().min(1, 'Filename is required').max(200, 'Filename is too long').optional(),
  folderId: id('folder').nullable().optional(),
  public: z.boolean().optional(),
});

export const createFolderSchema = z.object({
  name: name('Folder name'),
  parentId: id('parent folder').nullable().optional(),
});

export const updateFolderSchema = z.object({ name: name('Folder name') });

export const configureRootFolderSchema = z.object({
  mode: z.enum(['ensure_default', 'create_new', 'select_existing']),
  folderName: name('Folder name').optional(),
  folderId: id('Drive folder', 256).optional(),
});

export const driveCallbackSchema = z.object({
  code: z.string().min(1, 'Authorization code is missing').max(2048),
  state: z.string().min(1, 'State is missing').max(4096),
});
export const syncDriveSchema = z.object({
  rootFolderId: id('root folder', 256),
  knownImages: z
    .array(
      z.object({
        id: z.string(),
        driveFileId: z.string(),
        filename: z.string(),
        size: z.number(),
        folderId: z.string().nullable(),
        status: z.enum(['active', 'missing']).optional(),
      }),
    )
    .max(500)
    .default([]),
  knownFolders: z
    .array(z.object({ id: z.string(), driveFolderId: z.string(), name: z.string() }))
    .max(200)
    .default([]),
});

/** Step 1 of a direct-to-Drive upload: the client describes the file it wants to send. */
export const uploadSessionSchema = z.object({
  filename: z.string().trim().min(1).max(255),
  mimeType,
  size: z.number().int().positive(),
  folderId: id('folder').nullable().optional(),
  maxUploadSizeMb: z.number().min(1).max(50).optional(),
  allowedFormats: z.array(mimeType).min(1).optional(),
});

/** Step 3: the client reports the finished upload so the server can verify and record it. */
export const finalizeUploadSchema = z.object({
  driveFileId: id('Drive file', 256),
  originalFilename: z.string().trim().min(1).max(255),
  folderId: id('folder').nullable().optional(),
  public: z.boolean().default(true),
  maxUploadSizeMb: z.number().min(1).max(50).optional(),
  allowedFormats: z.array(mimeType).min(1).optional(),
});
