import 'server-only';
import type { Session } from './auth';
import * as drive from './drive';
import { commit, getDoc, type DocData } from './firestore';
import { assertOwnedBy } from './ownership';
import { publicImageData } from './workspace';

type DriveSession = Session & { driveToken: string };

export async function requireImage(session: Session, id: string): Promise<DocData> {
  return assertOwnedBy(await getDoc('images', id, session.idToken), session.uid, 'Image not found.');
}

/** Deletes the file from Drive and removes the catalog and public-lookup records. */
export async function deleteImage(
  session: DriveSession,
  id: string,
): Promise<{ driveAlreadyMissing: boolean }> {
  const image = await requireImage(session, id);
  const result = await drive.deleteFile(session.driveToken, String(image.driveFileId));
  await commit(
    [
      { op: 'delete', collection: 'images', id },
      { op: 'delete', collection: 'publicImages', id },
    ],
    session.idToken,
  );
  return { driveAlreadyMissing: result.alreadyMissing };
}

/** Makes an image public or private in Drive and keeps the /publicImages lookup in sync. */
export async function setImageVisibility(
  session: DriveSession,
  id: string,
  makePublic: boolean,
): Promise<void> {
  const image = await requireImage(session, id);
  const driveFileId = String(image.driveFileId);

  if (makePublic) await drive.makePublic(session.driveToken, driveFileId);
  else await drive.makePrivate(session.driveToken, driveFileId);

  await commit(
    [
      {
        op: 'update',
        collection: 'images',
        id,
        data: { ...image, public: makePublic },
        mask: ['public', 'updatedAt'],
        timestamps: ['updatedAt'],
      },
      makePublic
        ? {
            op: 'update',
            collection: 'publicImages',
            id,
            data: publicImageData(image),
            timestamps: ['createdAt'],
          }
        : { op: 'delete', collection: 'publicImages', id },
    ],
    session.idToken,
  );
}
