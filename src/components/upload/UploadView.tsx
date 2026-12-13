'use client';

import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileText,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  buildHtmlEmbed,
  buildMarkdownEmbed,
  buildPublicImageUrl,
  copyTextToClipboard,
  formatBytes,
  uploadImageFile,
} from '../../lib/api-client';
import type { AppSettings, FolderRecord } from '../../types/domain';
import { useToast } from '../ui/Toast';

interface UploadQueueItem {
  localId: string;
  file: File;
  status: 'queued' | 'uploading' | 'success' | 'error' | 'cancelled';
  progress: number;
  error?: string;
  uploadedId?: string;
  uploadedFilename?: string;
  uploadedPublic?: boolean;
  controller?: AbortController;
}

interface UploadViewProps {
  folders: FolderRecord[];
  settings: AppSettings;
  driveConnected: boolean;
  onReconnectDrive: () => void;
  onUploadComplete: () => Promise<void>;
}

const ACCEPTED_INPUT = '.jpg,.jpeg,.png,.webp,.gif,.svg,image/jpeg,image/png,image/webp,image/gif,image/svg+xml';

export const UploadView: React.FC<UploadViewProps> = ({
  folders,
  settings,
  driveConnected,
  onReconnectDrive,
  onUploadComplete,
}) => {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [targetFolderId, setTargetFolderId] = useState<string>('');
  const [isPublic, setIsPublic] = useState<boolean>(settings.defaultPublic);
  const [queue, setQueue] = useState<UploadQueueItem[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const startSingleUpload = async (item: UploadQueueItem) => {
    const controller = new AbortController();
    setQueue((prev) =>
      prev.map((q) =>
        q.localId === item.localId
          ? { ...q, status: 'uploading', progress: 5, controller, error: undefined }
          : q,
      ),
    );

    try {
      const result = await uploadImageFile(
        item.file,
        {
          folderId: targetFolderId || null,
          isPublic,
          maxUploadSizeMb: settings.maxUploadSizeMb,
          allowedFormats: settings.allowedFormats,
        },
        {
          signal: controller.signal,
          onProgress: (pct) => {
            setQueue((prev) =>
              prev.map((q) => (q.localId === item.localId ? { ...q, progress: pct } : q)),
            );
          },
        },
      );

      setQueue((prev) =>
        prev.map((q) =>
          q.localId === item.localId
            ? {
                ...q,
                status: 'success',
                progress: 100,
                uploadedId: result.id,
                uploadedFilename: result.filename,
                uploadedPublic: isPublic,
                controller: undefined,
              }
            : q,
        ),
      );
      await onUploadComplete();
      toast({
        title: 'Image uploaded',
        description: `${result.filename} stored in Google Drive`,
        variant: 'success',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to upload the image. Please try again.';
      const isCancelled = msg === 'Upload cancelled';
      setQueue((prev) =>
        prev.map((q) =>
          q.localId === item.localId
            ? {
                ...q,
                status: isCancelled ? 'cancelled' : 'error',
                error: isCancelled ? 'Upload cancelled by user.' : msg,
                controller: undefined,
              }
            : q,
        ),
      );
      if (!isCancelled) {
        toast({ title: 'Upload failed', description: msg, variant: 'error' });
      }
    }
  };

  const enqueueFiles = (files: FileList | File[]) => {
    if (!driveConnected) {
      toast({
        title: 'Google Drive not connected',
        description: 'Authorize your Google Drive session before uploading images.',
        variant: 'error',
      });
      return;
    }

    const fileArray = Array.from(files);
    if (fileArray.length === 0) return;

    const maxBytes = settings.maxUploadSizeMb * 1024 * 1024;
    const newItems: UploadQueueItem[] = fileArray.map((file) => {
      const localId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      if (file.size > maxBytes) {
        return {
          localId,
          file,
          status: 'error',
          progress: 0,
          error: `Exceeds ${settings.maxUploadSizeMb} MB limit.`,
        };
      }
      return {
        localId,
        file,
        status: 'queued',
        progress: 0,
      };
    });

    setQueue((prev) => [...newItems, ...prev]);

    for (const item of newItems) {
      if (item.status === 'queued') {
        void startSingleUpload(item);
      }
    }
  };

  const handleCopy = async (key: string, value: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedKey(key);
      toast({ title: 'Copied to clipboard', variant: 'success' });
      window.setTimeout(() => setCopiedKey(null), 1600);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Upload Images
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Files are validated server-side, stored in Google Drive, and assigned stable public
            URLs.
          </p>
        </div>
      </div>

      {/* Upload Configuration Row */}
      <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-semibold text-slate-700" htmlFor="upload-folder">
            Destination Folder
          </label>
          <select
            id="upload-folder"
            value={targetFolderId}
            onChange={(e) => setTargetFolderId(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
          >
            <option value="">Application Root Folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="block text-xs font-semibold text-slate-700">Default Visibility</span>
          <div className="mt-1.5 flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setIsPublic(true)}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                isPublic ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Public (/img/[id] active)
            </button>
            <button
              type="button"
              onClick={() => setIsPublic(false)}
              className={`flex-1 rounded-md py-1.5 text-xs font-medium transition-colors ${
                !isPublic ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Private (dashboard only)
            </button>
          </div>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files) {
            enqueueFiles(e.dataTransfer.files);
          }
        }}
        className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors ${
          isDragging
            ? 'border-blue-700 bg-blue-50/50'
            : 'border-slate-300 bg-white hover:border-slate-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPTED_INPUT}
          onChange={(e) => {
            if (e.target.files) {
              enqueueFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-blue-700">
          <UploadCloud className="h-6 w-6" />
        </div>

        <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
          Drop images here, or select files
        </h2>
        <p className="mt-1.5 text-xs text-slate-500 tabular-nums">
          Supports JPEG, PNG, WebP, GIF, and SVG up to {settings.maxUploadSizeMb} MB per file
        </p>

        <div className="mt-6 flex justify-center gap-3">
          {!driveConnected ? (
            <button
              type="button"
              onClick={onReconnectDrive}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
            >
              Connect Google Drive First
            </button>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              Choose Images
            </button>
          )}
        </div>
      </div>

      {/* Upload Queue */}
      {queue.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <span className="text-sm font-semibold text-slate-900 tabular-nums">
              Upload Queue ({queue.length})
            </span>
            <button
              type="button"
              onClick={() => setQueue((prev) => prev.filter((q) => q.status === 'uploading'))}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Clear finished
            </button>
          </div>

          <div className="divide-y divide-slate-200">
            {queue.map((item) => {
              const publicUrl = item.uploadedId
                ? buildPublicImageUrl(item.uploadedId, settings.appUrl)
                : '';
              const htmlEmbed = item.uploadedId
                ? buildHtmlEmbed(
                    item.uploadedId,
                    item.uploadedFilename || item.file.name,
                    settings.appUrl,
                  )
                : '';
              const mdEmbed = item.uploadedId
                ? buildMarkdownEmbed(
                    item.uploadedId,
                    item.uploadedFilename || item.file.name,
                    settings.appUrl,
                  )
                : '';

              return (
                <div key={item.localId} className="p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        {item.status === 'success' && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                        )}
                        {(item.status === 'error' || item.status === 'cancelled') && (
                          <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                        )}
                        <span className="truncate text-sm font-medium text-slate-900">
                          {item.uploadedFilename || item.file.name}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums shrink-0">
                          {formatBytes(item.file.size)}
                        </span>
                      </div>

                      {item.status === 'uploading' && (
                        <div className="mt-2 flex items-center gap-3">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full bg-blue-700 transition-all duration-150"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-slate-600 tabular-nums">
                            {item.progress}%
                          </span>
                        </div>
                      )}

                      {item.error && (
                        <p className="mt-1 text-xs text-red-700">{item.error}</p>
                      )}

                      {item.status === 'success' && item.uploadedId && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-slate-600">
                            {item.uploadedPublic ? publicUrl : `${item.uploadedId} (Private)`}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.status === 'uploading' && item.controller && (
                        <button
                          type="button"
                          onClick={() => item.controller?.abort()}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          Cancel
                        </button>
                      )}

                      {item.status === 'success' && item.uploadedId && item.uploadedPublic && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleCopy(`${item.localId}:url`, publicUrl)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            {copiedKey === `${item.localId}:url` ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                            Copy URL
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopy(`${item.localId}:html`, htmlEmbed)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <Code2 className="h-3.5 w-3.5" />
                            HTML
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopy(`${item.localId}:md`, mdEmbed)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            Markdown
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
