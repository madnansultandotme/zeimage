import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  initializeFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase/firestore';
import type {
  ApiKeyRecord,
  AppSettings,
  FolderRecord,
  ImageRecord,
  StorageConnection,
  SupportedMimeType,
  UserProfile,
} from '@/types/domain';

// NEXT_PUBLIC_* values must be referenced literally so Next.js can inline them into the client bundle.
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  firestoreDatabaseId: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_ID,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';

function createFirestoreDb(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalForceLongPolling: true,
      },
      databaseId,
    );
  } catch {
    return getFirestore(app, databaseId);
  }
}

export const db = createFirestoreDb();
export const auth = getAuth(app);

const driveProvider = new GoogleAuthProvider();
driveProvider.addScope('https://www.googleapis.com/auth/drive.file');
driveProvider.setCustomParameters({ prompt: 'consent' });

// Strict in-memory token cache (never persisted to localStorage or sessionStorage)
let cachedDriveAccessToken: string | null = null;
let isSigningIn = false;
let activeSignInPromise: Promise<{ user: User; accessToken: string }> | null = null;

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{ providerId?: string | null; email?: string | null }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function initAuth(
  onAuthChange: (user: User | null, driveToken: string | null) => void,
): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedDriveAccessToken = null;
      onAuthChange(null, null);
      return;
    }
    if (!isSigningIn) {
      onAuthChange(user, cachedDriveAccessToken);
    }
  });
}

function formatAuthError(error: unknown): Error {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const message = error instanceof Error ? error.message : String(error);

  if (code === 'auth/popup-blocked') {
    return new Error('Pop-up was blocked by your browser. Please allow pop-ups and try again.');
  }
  if (code === 'auth/popup-closed-by-user') {
    return new Error('Sign-in pop-up was closed before completing Google authorization.');
  }
  if (code === 'auth/cancelled-popup-request') {
    return new Error('Sign-in request was cancelled because another sign-in was already open.');
  }
  if (code === 'auth/web-storage-unsupported') {
    return new Error(
      'Browser storage for third-party sign-in is restricted. Please allow cookies/site data or open in a new tab.',
    );
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error('This domain is not authorized for Google Sign-In.');
  }
  if (message.includes('Pending promise was never set')) {
    return new Error('Sign-in popup state was interrupted. Please try signing in again.');
  }
  return error instanceof Error ? error : new Error(message || 'Sign-in failed.');
}

export function googleSignIn(): Promise<{ user: User; accessToken: string }> {
  if (activeSignInPromise) {
    return activeSignInPromise;
  }

  activeSignInPromise = (async () => {
    try {
      isSigningIn = true;
      const result = await signInWithPopup(auth, driveProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Failed to obtain Google Drive authorization token.');
      }
      cachedDriveAccessToken = credential.accessToken;
      return { user: result.user, accessToken: credential.accessToken };
    } catch (error) {
      throw formatAuthError(error);
    } finally {
      isSigningIn = false;
      activeSignInPromise = null;
    }
  })();

  return activeSignInPromise;
}

export function getDriveAccessToken(): string | null {
  return cachedDriveAccessToken;
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
}

export async function logout(): Promise<void> {
  cachedDriveAccessToken = null;
  await signOut(auth);
}

export async function getFreshIdToken(): Promise<string> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must sign in to continue.');
  }
  return user.getIdToken();
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

const ADMIN_BOOTSTRAPPED_EMAIL = 'ats7531331@gmail.com';

export async function syncUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const name = (user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120);
    const email = (user.email || '').slice(0, 254);

    if (!snap.exists()) {
      const role = email.toLowerCase() === ADMIN_BOOTSTRAPPED_EMAIL ? 'ADMIN' : 'USER';
      const payload: Record<string, unknown> = {
        uid: user.uid,
        name,
        email,
        role,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.photoURL) {
        payload.photoUrl = user.photoURL.slice(0, 1000);
      }
      await setDoc(ref, payload);
      return {
        uid: user.uid,
        name,
        email,
        photoUrl: user.photoURL || undefined,
        role,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
    }

    const data = snap.data();
    const updatePayload: Record<string, unknown> = {
      name,
      updatedAt: serverTimestamp(),
    };
    if (user.photoURL) {
      updatePayload.photoUrl = user.photoURL.slice(0, 1000);
    }
    await updateDoc(ref, updatePayload);

    return {
      uid: String(data.uid),
      name,
      email: String(data.email || email),
      photoUrl: user.photoURL || (data.photoUrl ? String(data.photoUrl) : undefined),
      role: (data.role === 'ADMIN' ? 'ADMIN' : 'USER'),
      createdAt: toIsoString(data.createdAt),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserStorageConnection(uid: string): Promise<StorageConnection | null> {
  const path = `storageConnections/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'storageConnections', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: String(d.id),
      userId: String(d.userId),
      provider: 'google_drive',
      status: d.status === 'connected' ? 'connected' : 'disconnected',
      accountEmail: String(d.accountEmail || ''),
      rootFolderId: String(d.rootFolderId || ''),
      rootFolderName: String(d.rootFolderName || 'ImageVault'),
      lastSyncedAt: d.lastSyncedAt ? toIsoString(d.lastSyncedAt) : undefined,
      createdAt: toIsoString(d.createdAt),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function disconnectStorageConnection(uid: string): Promise<void> {
  const path = `storageConnections/${uid}`;
  try {
    const ref = doc(db, 'storageConnections', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        status: 'disconnected',
        updatedAt: serverTimestamp(),
      });
    }
    cachedDriveAccessToken = null;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchOrCreateAppSettings(uid: string, defaultOrigin: string): Promise<AppSettings> {
  const path = `appSettings/${uid}`;
  try {
    const ref = doc(db, 'appSettings', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const defaults: Omit<AppSettings, 'updatedAt'> = {
        id: uid,
        userId: uid,
        appName: 'ImageVault',
        appUrl: defaultOrigin.slice(0, 300),
        maxUploadSizeMb: 15,
        allowedFormats: ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'],
        defaultPublic: true,
        apiEnabled: true,
      };
      await setDoc(ref, {
        ...defaults,
        updatedAt: serverTimestamp(),
      });
      return { ...defaults, updatedAt: new Date().toISOString() };
    }
    const d = snap.data();
    return {
      id: String(d.id),
      userId: String(d.userId),
      appName: String(d.appName || 'ImageVault'),
      appUrl: String(d.appUrl || defaultOrigin),
      maxUploadSizeMb: Number(d.maxUploadSizeMb || 15),
      allowedFormats: Array.isArray(d.allowedFormats)
        ? (d.allowedFormats as SupportedMimeType[])
        : ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'],
      defaultPublic: Boolean(d.defaultPublic ?? true),
      apiEnabled: Boolean(d.apiEnabled ?? true),
      updatedAt: toIsoString(d.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAppSettings(
  uid: string,
  updates: Pick<AppSettings, 'appName' | 'appUrl' | 'maxUploadSizeMb' | 'allowedFormats' | 'defaultPublic' | 'apiEnabled'>,
): Promise<void> {
  const path = `appSettings/${uid}`;
  try {
    await updateDoc(doc(db, 'appSettings', uid), {
      appName: updates.appName.trim().slice(0, 80) || 'ImageVault',
      appUrl: updates.appUrl.trim().slice(0, 300),
      maxUploadSizeMb: Math.min(Math.max(Number(updates.maxUploadSizeMb) || 15, 1), 50),
      allowedFormats: updates.allowedFormats.slice(0, 10),
      defaultPublic: Boolean(updates.defaultPublic),
      apiEnabled: Boolean(updates.apiEnabled),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserImagesPage(options: {
  uid: string;
  isAdmin?: boolean;
  pageSize?: number;
  cursor?: DocumentSnapshot | null;
}): Promise<{
  items: ImageRecord[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}> {
  const path = 'images';
  const pageSize = Math.min(options.pageSize || 24, 100);
  try {
    const constraints = [];
    if (!options.isAdmin) {
      constraints.push(where('userId', '==', options.uid));
    }
    constraints.push(orderBy('createdAt', 'desc'));
    if (options.cursor) {
      constraints.push(startAfter(options.cursor));
    }
    constraints.push(limit(pageSize + 1));

    const q = query(collection(db, 'images'), ...constraints);
    const snap = await getDocs(q);
    const docs = snap.docs;
    const hasMore = docs.length > pageSize;
    const pageDocs = hasMore ? docs.slice(0, pageSize) : docs;

    const items: ImageRecord[] = pageDocs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        userId: String(data.userId),
        folderId: data.folderId ? String(data.folderId) : null,
        driveFileId: String(data.driveFileId),
        filename: String(data.filename),
        originalFilename: String(data.originalFilename || data.filename),
        mimeType: data.mimeType as SupportedMimeType,
        size: Number(data.size || 0),
        width: Number(data.width || 0),
        height: Number(data.height || 0),
        extension: data.extension,
        public: Boolean(data.public),
        status: data.status === 'missing' ? 'missing' : 'active',
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });

    return {
      items,
      lastDoc: pageDocs.length > 0 ? pageDocs[pageDocs.length - 1] : null,
      hasMore,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserFolders(uid: string, isAdmin?: boolean): Promise<FolderRecord[]> {
  const path = 'folders';
  try {
    const constraints = [];
    if (!isAdmin) {
      constraints.push(where('userId', '==', uid));
    }
    constraints.push(orderBy('name', 'asc'));
    constraints.push(limit(200));

    const snap = await getDocs(query(collection(db, 'folders'), ...constraints));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        userId: String(data.userId),
        name: String(data.name),
        parentId: data.parentId ? String(data.parentId) : null,
        driveFolderId: String(data.driveFolderId),
        createdAt: toIsoString(data.createdAt),
        updatedAt: toIsoString(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserApiKeys(uid: string): Promise<ApiKeyRecord[]> {
  const path = 'apiKeys';
  try {
    const q = query(
      collection(db, 'apiKeys'),
      where('userId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(20),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id),
        userId: String(data.userId),
        label: String(data.label),
        prefix: String(data.prefix),
        keyHash: String(data.keyHash),
        createdAt: toIsoString(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserApiKey(uid: string, label: string): Promise<{ record: ApiKeyRecord; rawKey: string }> {
  const path = 'apiKeys';
  try {
    const id = `key_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const randomSecret = crypto.randomUUID().replace(/-/g, '') + crypto.randomUUID().replace(/-/g, '').slice(0, 8);
    const rawKey = `iv_live_${randomSecret}`;
    const prefix = rawKey.slice(0, 14);

    // Hash the key with SHA-256 before storing so plaintext is never saved
    const encoded = new TextEncoder().encode(rawKey);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    const keyHash = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    await setDoc(doc(db, 'apiKeys', id), {
      id,
      userId: uid,
      label: label.trim().slice(0, 80) || 'Default Key',
      prefix,
      keyHash,
      createdAt: serverTimestamp(),
    });

    return {
      record: {
        id,
        userId: uid,
        label: label.trim().slice(0, 80) || 'Default Key',
        prefix,
        keyHash,
        createdAt: new Date().toISOString(),
      },
      rawKey,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserApiKey(keyId: string): Promise<void> {
  const path = `apiKeys/${keyId}`;
  try {
    await deleteDoc(doc(db, 'apiKeys', keyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
