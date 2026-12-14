'use client';

import React from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Eye,
  FolderKanban,
  HardDrive,
  Image as ImageIcon,
  Upload,
} from 'lucide-react';
import {
  buildPublicImageUrl,
  copyTextToClipboard,
  formatBytes,
} from '../../lib/api-client';
import type { FolderRecord, ImageRecord, StorageConnection } from '../../types/domain';
import { ImageThumbnail } from '../images/ImageThumbnail';
import { useToast } from '../ui/Toast';

interface OverviewViewProps {
  images: ImageRecord[];
  folders: FolderRecord[];
  storageConnection: StorageConnection | null;
  driveConnected: boolean;
  /** Whether the user has a working API key. null while it is still loading. */
  hasApiKey: boolean | null;
  loading: boolean;
  appUrl: string;
  onNavigateUpload: () => void;
  onNavigateImages: () => void;
  onNavigateSettings: () => void;
  onReconnectDrive: () => void;
  onPreviewImage: (image: ImageRecord) => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  images,
  folders,
  storageConnection,
  driveConnected,
  hasApiKey,
  loading,
  appUrl,
  onNavigateUpload,
  onNavigateImages,
  onNavigateSettings,
  onReconnectDrive,
  onPreviewImage,
}) => {
  const { toast } = useToast();
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const totalImages = images.length;
  const totalBytes = images.reduce((sum, img) => sum + (img.size || 0), 0);
  const now = new Date();
  const imagesThisMonth = images.filter((img) => {
    const d = new Date(img.createdAt);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }).length;

  const recentImages = images.slice(0, 8);

  const handleCopyUrl = async (img: ImageRecord) => {
    if (!img.public) {
      toast({
        title: 'Image is private',
        description: 'Make this image public before sharing its external URL.',
        variant: 'info',
      });
      return;
    }
    const url = buildPublicImageUrl(img.id, appUrl);
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedId(img.id);
      toast({ title: 'Public URL copied', description: url, variant: 'success' });
      window.setTimeout(() => setCopiedId(null), 1600);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Overview of your Google Drive-backed image storage and delivery activity.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {!driveConnected && (
            <button
              type="button"
              onClick={onReconnectDrive}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Connect Google Drive
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateUpload}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
          >
            <Upload className="h-4 w-4" />
            Upload Images
          </button>
        </div>
      </div>

      {/* Getting started checklist: shown until the API is set up and used once */}
      {!loading && !(driveConnected && hasApiKey === true && totalImages > 0) && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="font-display text-base font-semibold text-slate-900">Set up the API</h2>
          <p className="mt-1 text-sm text-slate-600">
            Upload images from your own code and get stable URLs. Three steps.
          </p>
          <ol className="mt-4 divide-y divide-slate-200 border-t border-slate-200">
            {[
              {
                done: driveConnected,
                title: 'Connect Google Drive',
                detail: 'Uploads are stored in your Drive. ZeImage only sees files it creates.',
                action: driveConnected ? null : { label: 'Connect', onClick: onReconnectDrive },
              },
              {
                done: hasApiKey === true,
                title: 'Create an API key',
                detail: 'In Settings, open the API tab and generate a key. It is shown once.',
                action: hasApiKey === true ? null : { label: 'Open Settings', onClick: onNavigateSettings },
              },
              {
                done: totalImages > 0,
                title: 'Upload your first image',
                detail: 'From the dashboard, or with the curl command in Settings > API.',
                action: totalImages > 0 ? null : { label: 'Upload', onClick: onNavigateUpload },
              },
            ].map((step, index) => (
              <li key={step.title} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex items-start gap-3">
                  {step.done ? (
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                  ) : (
                    <Circle className="mt-0.5 h-5 w-5 shrink-0 text-slate-300" />
                  )}
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      {index + 1}. {step.title}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">{step.detail}</div>
                  </div>
                </div>
                {step.action && (
                  <button
                    type="button"
                    onClick={step.action.onClick}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {step.action.label}
                  </button>
                )}
              </li>
            ))}
          </ol>
          <a
            href="/docs"
            className="mt-4 inline-block text-xs font-medium text-blue-700 hover:text-blue-800"
          >
            Read the API documentation
          </a>
        </section>
      )}

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Total Images</div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : totalImages}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            Across {folders.length} folder{folders.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Storage Used</div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : formatBytes(totalBytes)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Stored in Google Drive</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs font-medium text-slate-500">Images This Month</div>
          <div className="mt-2 font-display text-2xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : imagesThisMonth}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {now.toLocaleString('default', { month: 'long', year: 'numeric' })}
          </div>
        </div>

        <button
          type="button"
          onClick={onNavigateSettings}
          className="rounded-xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-slate-300"
        >
          <div className="text-xs font-medium text-slate-500">Google Drive Status</div>
          <div className="mt-2 flex items-center gap-2 font-display text-lg font-bold text-slate-900">
            {driveConnected && storageConnection?.status === 'connected' ? (
              <>
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                <span>Connected</span>
              </>
            ) : (
              <>
                <AlertCircle className="h-5 w-5 text-amber-600 shrink-0" />
                <span>{driveConnected ? 'Setup Root' : 'Not Connected'}</span>
              </>
            )}
          </div>
          <div className="mt-1 truncate text-xs text-slate-500">
            {storageConnection?.rootFolderName
              ? `Root: ${storageConnection.rootFolderName}`
              : 'Configure root folder'}
          </div>
        </button>
      </div>

      {/* Recent Images */}
      <section>
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-semibold text-slate-900">Recent Images</h2>
          {images.length > 0 && (
            <button
              type="button"
              onClick={onNavigateImages}
              className="text-sm font-medium text-blue-700 hover:text-blue-800"
            >
              View all images
            </button>
          )}
        </div>

        {loading ? (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div className="aspect-[4/3] animate-pulse bg-slate-100" />
                <div className="space-y-2 p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                  <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : recentImages.length === 0 ? (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-12 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
              <ImageIcon className="h-6 w-6" />
            </div>
            <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
              No images yet
            </h3>
            <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">
              Upload your first image to start building your media library and generating stable
              public URLs.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onNavigateUpload}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                <Upload className="h-4 w-4" />
                Upload First Image
              </button>
              <button
                type="button"
                onClick={onNavigateSettings}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <HardDrive className="h-4 w-4" />
                Storage Settings
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {recentImages.map((img) => (
              <div
                key={img.id}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors hover:border-slate-300"
              >
                <button
                  type="button"
                  onClick={() => onPreviewImage(img)}
                  className="block aspect-[4/3] w-full overflow-hidden border-b border-slate-200 bg-slate-100 text-left"
                >
                  <ImageThumbnail
                    image={img}
                    driveConnected={driveConnected}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>
                <div className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onPreviewImage(img)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="truncate text-sm font-medium text-slate-900">
                        {img.filename}
                      </div>
                    </button>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                    <span>{img.extension.toUpperCase()}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(img.size)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{img.public ? 'Public' : 'Private'}</span>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => onPreviewImage(img)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(img)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800"
                    >
                      {copiedId === img.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy URL
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick Folder Summary */}
      {folders.length > 0 && (
        <section className="border-t border-slate-200 pt-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold text-slate-900">Folders</h2>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {folders.slice(0, 5).map((folder) => {
              const count = images.filter((i) => i.folderId === folder.id).length;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={onNavigateImages}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-slate-300"
                >
                  <FolderKanban className="h-4 w-4 shrink-0 text-slate-500" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-slate-900">{folder.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {count} image{count === 1 ? '' : 's'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
