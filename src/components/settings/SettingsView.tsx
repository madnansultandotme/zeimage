'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FolderCog,
  KeyRound,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  checkDriveStatus,
  configureRootFolder,
  formatBytes,
  syncWithGoogleDrive,
} from '../../lib/api-client';
import {
  createUserApiKey,
  deleteUserApiKey,
  fetchUserApiKeys,
  saveAppSettings,
} from '../../lib/firebase';
import type {
  ApiKeyRecord,
  AppSettings,
  FolderRecord,
  ImageRecord,
  StorageConnection,
  SupportedMimeType,
  SyncSummary,
} from '../../types/domain';
import { isLegacyApiKeyPrefix } from '../../lib/api-keys';
import { useOrigin } from '../../lib/use-origin';
import { curlUpload } from '../docs/snippets';
import { useToast } from '../ui/Toast';

type SettingsTab = 'storage' | 'general' | 'security' | 'api';

interface SettingsViewProps {
  uid: string;
  userEmail: string;
  images: ImageRecord[];
  folders: FolderRecord[];
  settings: AppSettings;
  storageConnection: StorageConnection | null;
  driveConnected: boolean;
  onReconnectDrive: () => void;
  onRequestDisconnectDrive: () => void;
  onDataUpdated: () => Promise<void>;
  onOpenDocs: () => void;
}

const FORMAT_OPTIONS: Array<{ mime: SupportedMimeType; label: string }> = [
  { mime: 'image/jpeg', label: 'JPEG' },
  { mime: 'image/png', label: 'PNG' },
  { mime: 'image/webp', label: 'WebP' },
  { mime: 'image/gif', label: 'GIF' },
  { mime: 'image/svg+xml', label: 'SVG' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  uid,
  userEmail,
  images,
  folders,
  settings,
  storageConnection,
  driveConnected,
  onReconnectDrive,
  onRequestDisconnectDrive,
  onDataUpdated,
  onOpenDocs,
}) => {
  const { toast } = useToast();
  const [tab, setTab] = useState<SettingsTab>('storage');

  // General + Security state
  const [appName, setAppName] = useState(settings.appName);
  const [appUrl, setAppUrl] = useState(settings.appUrl);
  const [maxUploadMb, setMaxUploadMb] = useState(settings.maxUploadSizeMb);
  const [allowedFormats, setAllowedFormats] = useState<SupportedMimeType[]>(settings.allowedFormats);
  const [defaultPublic, setDefaultPublic] = useState(settings.defaultPublic);
  const [apiEnabled, setApiEnabled] = useState(settings.apiEnabled);
  const [savingSettings, setSavingSettings] = useState(false);

  // Drive Storage state
  const [testingConn, setTestingConn] = useState(false);
  const [availableFolders, setAvailableFolders] = useState<Array<{ id: string; name: string }>>([]);
  const [newRootName, setNewRootName] = useState('ZeImage');
  const [selectedExistingRoot, setSelectedExistingRoot] = useState('');
  const [configuringRoot, setConfiguringRoot] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncSummary | null>(null);

  // API Keys state
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);
  const origin = useOrigin('https://zeimage.vercel.app');

  // Refill the form when new settings arrive from the server.
  const [syncedSettings, setSyncedSettings] = useState(settings);
  if (settings !== syncedSettings) {
    setSyncedSettings(settings);
    setAppName(settings.appName);
    setAppUrl(settings.appUrl);
    setMaxUploadMb(settings.maxUploadSizeMb);
    setAllowedFormats(settings.allowedFormats);
    setDefaultPublic(settings.defaultPublic);
    setApiEnabled(settings.apiEnabled);
  }

  useEffect(() => {
    if (tab === 'api') {
      void fetchUserApiKeys(uid).then(setApiKeys).catch(() => {});
    }
  }, [tab, uid]);

  const totalStorageBytes = images.reduce((sum, img) => sum + (img.size || 0), 0);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (allowedFormats.length === 0) {
      toast({
        title: 'Select at least one image format',
        variant: 'error',
      });
      return;
    }
    setSavingSettings(true);
    try {
      await saveAppSettings(uid, {
        appName,
        appUrl,
        maxUploadSizeMb: maxUploadMb,
        allowedFormats,
        defaultPublic,
        apiEnabled,
      });
      await onDataUpdated();
      toast({ title: 'Settings saved', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Failed to save settings',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestConnection = async () => {
    setTestingConn(true);
    try {
      const status = await checkDriveStatus();
      setAvailableFolders(status.availableFolders || []);
      if (status.connected) {
        toast({
          title: 'Google Drive connection verified',
          description: `${status.availableFolders.length} Drive folder(s) accessible.`,
          variant: 'success',
        });
      } else {
        toast({
          title: 'Google Drive not connected',
          description: status.reason || 'Authorize Google Drive to continue.',
          variant: 'error',
        });
      }
    } catch (err) {
      toast({
        title: 'Connection test failed',
        description: err instanceof Error ? err.message : 'Unable to reach Google Drive.',
        variant: 'error',
      });
    } finally {
      setTestingConn(false);
    }
  };

  const handleConfigureRoot = async (
    mode: 'ensure_default' | 'create_new' | 'select_existing',
  ) => {
    setConfiguringRoot(true);
    try {
      const res = await configureRootFolder({
        mode,
        folderName: mode === 'create_new' ? newRootName.trim() || 'ZeImage' : 'ZeImage',
        folderId: mode === 'select_existing' ? selectedExistingRoot : undefined,
      });
      await onDataUpdated();
      toast({
        title: 'Root folder configured',
        description: `Using "${res.rootFolderName}" (${res.rootFolderId})`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Failed to configure root folder',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    } finally {
      setConfiguringRoot(false);
    }
  };

  const handleSync = async () => {
    if (!storageConnection?.rootFolderId) {
      toast({
        title: 'Root folder required',
        description: 'Configure your Google Drive root folder before synchronizing.',
        variant: 'error',
      });
      return;
    }

    setSyncing(true);
    try {
      const summary = await syncWithGoogleDrive({
        rootFolderId: storageConnection.rootFolderId,
        knownImages: images.map((img) => ({
          id: img.id,
          driveFileId: img.driveFileId,
          filename: img.filename,
          size: img.size,
          folderId: img.folderId,
          status: img.status,
        })),
        knownFolders: folders.map((f) => ({
          id: f.id,
          driveFolderId: f.driveFolderId,
          name: f.name,
        })),
      });
      setLastSyncSummary(summary);
      await onDataUpdated();
      toast({
        title: 'Google Drive synchronization complete',
        description: `Checked ${summary.checkedCount}, imported ${summary.importedCount}, missing ${summary.missingCount}.`,
        variant: 'success',
      });
    } catch (err) {
      toast({
        title: 'Synchronization failed',
        description: err instanceof Error ? err.message : 'Unable to sync with Google Drive.',
        variant: 'error',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyLabel.trim()) return;
    try {
      const res = await createUserApiKey(uid, newKeyLabel.trim());
      setApiKeys((prev) => [res.record, ...prev]);
      setNewlyCreatedKey(res.rawKey);
      setNewKeyLabel('');
      toast({ title: 'API key generated', variant: 'success' });
    } catch (err) {
      toast({
        title: 'Unable to create API key',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'error',
      });
    }
  };

  const toggleFormat = (mime: SupportedMimeType) => {
    setAllowedFormats((prev) =>
      prev.includes(mime) ? prev.filter((m) => m !== mime) : [...prev, mime],
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage Google Drive storage, upload limits, public access defaults, and API configuration.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {([
          { id: 'storage', label: 'Storage' },
          { id: 'general', label: 'General' },
          { id: 'security', label: 'Security' },
          { id: 'api', label: 'API' },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              tab === item.id
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* STORAGE TAB */}
      {tab === 'storage' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Google Drive Storage Provider
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Files are stored exclusively inside your configured root folder.
                </p>
              </div>
              <div className="flex items-center gap-2 text-sm font-medium">
                {driveConnected && storageConnection?.status === 'connected' ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Connected
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-amber-700">
                    <AlertCircle className="h-4 w-4" />
                    {driveConnected ? 'Root folder not configured' : 'Not Connected'}
                  </span>
                )}
              </div>
            </div>

            <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <dt className="text-xs text-slate-500">Google account</dt>
                <dd className="mt-1 truncate text-sm font-medium text-slate-900">
                  {storageConnection?.accountEmail || userEmail}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Root folder</dt>
                <dd className="mt-1 truncate text-sm font-medium text-slate-900">
                  {storageConnection?.rootFolderName || 'Not set'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Managed images</dt>
                <dd className="mt-1 font-mono text-sm font-medium text-slate-900 tabular-nums">
                  {images.length}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500">Storage usage</dt>
                <dd className="mt-1 font-mono text-sm font-medium text-slate-900 tabular-nums">
                  {formatBytes(totalStorageBytes)}
                </dd>
              </div>
            </dl>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
              <button
                type="button"
                onClick={onReconnectDrive}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                {driveConnected ? 'Reconnect Google Drive' : 'Connect Google Drive'}
              </button>
              <button
                type="button"
                disabled={!driveConnected || testingConn}
                onClick={() => void handleTestConnection()}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                {testingConn ? 'Testing...' : 'Test Connection'}
              </button>
              <button
                type="button"
                disabled={!driveConnected || syncing || !storageConnection?.rootFolderId}
                onClick={() => void handleSync()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Synchronizing...' : 'Synchronize'}
              </button>
              {storageConnection?.status === 'connected' && (
                <button
                  type="button"
                  onClick={onRequestDisconnectDrive}
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Root Folder Configuration */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center gap-2">
              <FolderCog className="h-5 w-5 text-blue-700" />
              <h3 className="font-display text-base font-semibold text-slate-900">
                Root Folder Configuration
              </h3>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Create a dedicated ZeImage folder or select an app-managed Google Drive folder as
              your storage root.
            </p>

            {storageConnection?.rootFolderId && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                Active root folder:{' '}
                <span className="font-semibold text-slate-900">
                  {storageConnection.rootFolderName}
                </span>{' '}
                <span className="font-mono text-slate-500">({storageConnection.rootFolderId})</span>
              </div>
            )}

            <div className="mt-5 grid gap-5 md:grid-cols-2">
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Create new root folder in Google Drive
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newRootName}
                    onChange={(e) => setNewRootName(e.target.value)}
                    placeholder="ZeImage"
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!driveConnected || configuringRoot}
                    onClick={() => void handleConfigureRoot('create_new')}
                    className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                  >
                    Create &amp; Use
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Or select existing accessible Drive folder
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={selectedExistingRoot}
                    onChange={(e) => setSelectedExistingRoot(e.target.value)}
                    disabled={!driveConnected}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
                  >
                    <option value="">
                      {availableFolders.length > 0
                        ? 'Select a Drive folder...'
                        : 'Click "Test Connection" to load folders'}
                    </option>
                    {availableFolders.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!driveConnected || configuringRoot || !selectedExistingRoot}
                    onClick={() => void handleConfigureRoot('select_existing')}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                  >
                    Set Root
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Sync Report */}
          {lastSyncSummary && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Last Synchronization Report
              </h3>
              <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-5">
                <div>
                  <dt className="text-xs text-slate-500">Checked</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {lastSyncSummary.checkedCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Active</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                    {lastSyncSummary.activeCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Updated</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-blue-700 tabular-nums">
                    {lastSyncSummary.updatedCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Imported</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums">
                    {lastSyncSummary.importedCount}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">Missing</dt>
                  <dd className="mt-1 font-mono text-lg font-semibold text-red-700 tabular-nums">
                    {lastSyncSummary.missingCount}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      )}

      {/* GENERAL TAB */}
      {tab === 'general' && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700" htmlFor="app-name">
                Application Name
              </label>
              <input
                id="app-name"
                type="text"
                value={appName}
                onChange={(e) => setAppName(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700" htmlFor="app-url">
                Public Delivery Base URL
              </label>
              <input
                id="app-url"
                type="url"
                value={appUrl}
                onChange={(e) => setAppUrl(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700" htmlFor="max-upload">
              Maximum Upload Size (MB)
            </label>
            <input
              id="max-upload"
              type="number"
              min={1}
              max={50}
              value={maxUploadMb}
              onChange={(e) => setMaxUploadMb(Number(e.target.value))}
              className="mt-1.5 w-36 rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Allowed Image Formats
            </span>
            <div className="mt-2 flex flex-wrap gap-3">
              {FORMAT_OPTIONS.map((fmt) => {
                const checked = allowedFormats.includes(fmt.mime);
                return (
                  <label
                    key={fmt.mime}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFormat(fmt.mime)}
                      className="h-3.5 w-3.5 accent-blue-700"
                    />
                    {fmt.label}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="border-t border-slate-200 pt-4">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {savingSettings ? 'Saving...' : 'Save General Settings'}
            </button>
          </div>
        </form>
      )}

      {/* SECURITY TAB */}
      {tab === 'security' && (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-6"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Authentication &amp; Delivery Policies
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Dashboard access requires Google authentication. Public image endpoints only serve
              images explicitly marked as public.
            </p>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Make newly uploaded images public by default
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                When enabled, new uploads are immediately reachable at /img/[id]. Disable to default
                uploads to private dashboard-only access.
              </p>
            </div>
            <input
              type="checkbox"
              checked={defaultPublic}
              onChange={(e) => setDefaultPublic(e.target.checked)}
              aria-label="Default uploaded images to public"
              className="mt-1 h-4 w-4 accent-blue-700"
            />
          </div>

          <div className="flex items-start justify-between gap-4 rounded-lg border border-slate-200 p-4">
            <div>
              <div className="text-sm font-medium text-slate-900">Allow API access</div>
              <p className="mt-0.5 text-xs text-slate-500">
                When disabled, every API key on this account is rejected with 403 until you turn this
                back on. Keys are not deleted.
              </p>
            </div>
            <input
              type="checkbox"
              checked={apiEnabled}
              onChange={(e) => setApiEnabled(e.target.checked)}
              aria-label="Allow API access with API keys"
              className="mt-1 h-4 w-4 accent-blue-700"
            />
          </div>

          <div className="border-t border-slate-200 pt-4">
            <button
              type="submit"
              disabled={savingSettings}
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-50"
            >
              {savingSettings ? 'Saving...' : 'Save Security Settings'}
            </button>
          </div>
        </form>
      )}

      {/* API TAB */}
      {tab === 'api' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">Developer API</h2>
                <p className="mt-1 text-sm text-slate-600">
                  Create API keys to upload and manage images from your own apps. Uploads go to your
                  connected Google Drive.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenDocs}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Open API Docs
              </button>
            </div>

            <div
              className={`mt-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs ${
                driveConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
              }`}
            >
              <span className="flex items-center gap-2">
                {driveConnected ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                {driveConnected
                  ? 'Google Drive is connected. API uploads are stored in your Drive.'
                  : 'Connect Google Drive first. API uploads need it, and they fail until you do.'}
              </span>
              {!driveConnected && (
                <button
                  type="button"
                  onClick={onReconnectDrive}
                  className="rounded-lg bg-amber-600 px-3 py-1.5 font-medium text-white hover:bg-amber-700"
                >
                  Connect Google Drive
                </button>
              )}
            </div>

            <form onSubmit={handleCreateApiKey} className="mt-6 flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={newKeyLabel}
                onChange={(e) => setNewKeyLabel(e.target.value)}
                placeholder="Key label (e.g. Storefront CMS)"
                className="w-64 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newKeyLabel.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                Generate API Key
              </button>
            </form>

            {newlyCreatedKey && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
                <div className="text-xs font-semibold text-emerald-900">
                  Copy your new API key now — it will not be shown again:
                </div>
                <div className="mt-2 flex items-center justify-between gap-3 rounded border border-emerald-200 bg-white px-3 py-2">
                  <code className="truncate font-mono text-xs text-slate-900">{newlyCreatedKey}</code>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(newlyCreatedKey);
                      setCopiedKey(true);
                      window.setTimeout(() => setCopiedKey(false), 1800);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800"
                  >
                    {copiedKey ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
            )}

            <div className="mt-6 divide-y divide-slate-200 border-t border-slate-200">
              {apiKeys.length === 0 ? (
                <p className="pt-4 text-xs text-slate-500">No API keys generated yet.</p>
              ) : (
                apiKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between gap-4 py-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2 font-medium text-slate-900">
                        {k.label}
                        {isLegacyApiKeyPrefix(k.prefix) && (
                          <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-800">
                            Legacy: no longer works, create a new key
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-slate-500">
                        {k.prefix}... · Created {new Date(k.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await deleteUserApiKey(k.id);
                        setApiKeys((prev) => prev.filter((item) => item.id !== k.id));
                        toast({ title: 'API key revoked', variant: 'info' });
                      }}
                      className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">Try it</h2>
            <p className="mt-1 text-sm text-slate-600">
              Replace <code className="font-mono text-xs">$ZEIMAGE_API_KEY</code> with your key, or export it as
              an environment variable. Keep keys on your server.
            </p>
            <div className="mt-4 overflow-hidden rounded-lg border border-slate-200 bg-slate-950 text-slate-100">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
                <span className="font-mono">POST /api/v1/images</span>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(curlUpload(origin));
                    setCopiedCurl(true);
                    window.setTimeout(() => setCopiedCurl(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                >
                  {copiedCurl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedCurl ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">{curlUpload(origin)}</pre>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Upload size and allowed formats are set under General. Default visibility and API access are
              under Security. Keys are limited to 60 uploads and 600 reads per minute.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
