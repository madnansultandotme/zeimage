'use client';

import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  FileText,
  FolderInput,
  Globe,
  Lock,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildHtmlEmbed,
  buildMarkdownEmbed,
  buildPublicImageUrl,
  copyTextToClipboard,
  formatBytes,
  getGoogleDriveViewUrl,
} from '../../lib/api-client';
import type { FolderRecord, ImageRecord } from '../../types/domain';
import { ImageThumbnail } from './ImageThumbnail';

interface ImagePreviewModalProps {
  image: ImageRecord | null;
  folders: FolderRecord[];
  appUrl: string;
  driveConnected: boolean;
  onClose: () => void;
  onRename: (image: ImageRecord, newName: string) => Promise<void>;
  onMove: (image: ImageRecord, folderId: string | null) => Promise<void>;
  onTogglePublic: (image: ImageRecord) => Promise<void>;
  onRequestDelete: (image: ImageRecord) => void;
}

export const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({
  image,
  folders,
  appUrl,
  driveConnected,
  onClose,
  onRename,
  onMove,
  onTogglePublic,
  onRequestDelete,
}) => {
  const [copiedAction, setCopiedAction] = useState<string | null>(null);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [busy, setBusy] = useState(false);

  // Reset the rename field whenever a different (or updated) image is shown.
  const [syncedImage, setSyncedImage] = useState<ImageRecord | null>(null);
  if (image !== syncedImage) {
    setSyncedImage(image);
    if (image) {
      setNameInput(image.filename);
      setEditingName(false);
    }
  }

  if (!image) return null;

  const publicUrl = buildPublicImageUrl(image.id, appUrl);
  const htmlEmbed = buildHtmlEmbed(image.id, image.filename, appUrl);
  const mdEmbed = buildMarkdownEmbed(image.id, image.filename, appUrl);
  const folderName = folders.find((f) => f.id === image.folderId)?.name || 'Root';

  const handleCopy = async (key: string, text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedAction(key);
      window.setTimeout(() => setCopiedAction(null), 1800);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || nameInput.trim() === image.filename) {
      setEditingName(false);
      return;
    }
    setBusy(true);
    try {
      await onRename(image, nameInput.trim());
      setEditingName(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Preview ${image.filename}`}
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:flex-row">
        {/* Left: Large Preview Canvas */}
        <div className="flex flex-1 items-center justify-center bg-slate-100 p-6 min-h-[280px] lg:min-h-[520px]">
          <div className="max-h-[65vh] max-w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
            <ImageThumbnail
              image={image}
              driveConnected={driveConnected}
              className="max-h-[65vh] w-auto object-contain"
            />
          </div>
        </div>

        {/* Right: Metadata & Actions */}
        <div className="flex w-full flex-col justify-between overflow-y-auto border-t border-slate-200 p-6 lg:w-96 lg:border-t-0 lg:border-l">
          <div>
            <div className="flex items-start justify-between gap-3">
              {editingName ? (
                <form onSubmit={handleRenameSubmit} className="flex flex-1 items-center gap-2">
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    disabled={busy}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h2 className="truncate font-display text-base font-semibold text-slate-900">
                      {image.filename}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setEditingName(true)}
                      aria-label="Rename image"
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-0.5 font-mono text-xs text-slate-500">
                    {image.id}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close preview"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Public URL + Quick Copy Actions */}
            <div className="mt-6 space-y-2.5">
              <div className="text-xs font-semibold text-slate-700">Public Image URL</div>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-700">
                  {image.public ? publicUrl : 'Private image (enable public access to serve)'}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  disabled={!image.public}
                  onClick={() => void handleCopy('url', publicUrl)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  {copiedAction === 'url' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedAction === 'url' ? 'Copied' : 'Copy URL'}
                </button>
                <button
                  type="button"
                  disabled={!image.public}
                  onClick={() => void handleCopy('html', htmlEmbed)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  {copiedAction === 'html' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Code2 className="h-3.5 w-3.5" />
                  )}
                  {copiedAction === 'html' ? 'Copied' : 'HTML'}
                </button>
                <button
                  type="button"
                  disabled={!image.public}
                  onClick={() => void handleCopy('md', mdEmbed)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  {copiedAction === 'md' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <FileText className="h-3.5 w-3.5" />
                  )}
                  {copiedAction === 'md' ? 'Copied' : 'Markdown'}
                </button>
              </div>
            </div>

            {/* Metadata Specification Table */}
            <div className="mt-6 border-t border-slate-200 pt-5">
              <div className="text-xs font-semibold text-slate-700">Details</div>
              <dl className="mt-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Dimensions</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">
                    {image.width && image.height ? `${image.width} × ${image.height} px` : 'Auto'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">File size</dt>
                  <dd className="font-mono text-slate-900 tabular-nums">{formatBytes(image.size)}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">MIME type</dt>
                  <dd className="font-mono text-slate-900">{image.mimeType}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Original name</dt>
                  <dd className="truncate max-w-[180px] text-slate-900">{image.originalFilename}</dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Created</dt>
                  <dd className="text-slate-900 tabular-nums">
                    {new Date(image.createdAt).toLocaleDateString()}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Folder</dt>
                  <dd className="flex items-center gap-1.5 text-slate-900">
                    <FolderInput className="h-3.5 w-3.5 text-slate-400" />
                    <select
                      aria-label="Move image to folder"
                      value={image.folderId || ''}
                      disabled={busy}
                      onChange={async (e) => {
                        setBusy(true);
                        try {
                          await onMove(image, e.target.value || null);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-blue-700 focus:outline-none"
                    >
                      <option value="">Root ({folderName === 'Root' ? 'Default' : 'Move to Root'})</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-slate-500">Visibility</dt>
                  <dd>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onTogglePublic(image);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100"
                    >
                      {image.public ? (
                        <>
                          <Globe className="h-3.5 w-3.5 text-emerald-600" />
                          Public
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5 text-slate-500" />
                          Private
                        </>
                      )}
                    </button>
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="mt-6 flex items-center justify-between gap-3 border-t border-slate-200 pt-5">
            <a
              href={getGoogleDriveViewUrl(image.driveFileId)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Open in Google Drive
            </a>
            <button
              type="button"
              onClick={() => onRequestDelete(image)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100 whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
