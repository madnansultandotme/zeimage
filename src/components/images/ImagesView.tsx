'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  FolderInput,
  Globe,
  Image as ImageIcon,
  Lock,
  MoreVertical,
  Pencil,
  Trash2,
  Upload,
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
import { useToast } from '../ui/Toast';
import { ImageThumbnail } from './ImageThumbnail';

interface ImagesViewProps {
  images: ImageRecord[];
  folders: FolderRecord[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedFolderFilter: string;
  onFolderFilterChange: (folderId: string) => void;
  driveConnected: boolean;
  loading: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  appUrl: string;
  onNavigateUpload: () => void;
  onPreview: (image: ImageRecord) => void;
  onRename: (image: ImageRecord, newName: string) => Promise<void>;
  onMove: (image: ImageRecord, folderId: string | null) => Promise<void>;
  onBulkMove: (images: ImageRecord[], folderId: string | null) => Promise<void>;
  onTogglePublic: (image: ImageRecord) => Promise<void>;
  onRequestDelete: (image: ImageRecord) => void;
  onRequestBulkDelete: (images: ImageRecord[]) => void;
}

export const ImagesView: React.FC<ImagesViewProps> = ({
  images,
  folders,
  searchQuery,
  onSearchChange,
  selectedFolderFilter,
  onFolderFilterChange,
  driveConnected,
  loading,
  hasMore,
  loadingMore,
  onLoadMore,
  appUrl,
  onNavigateUpload,
  onPreview,
  onRename,
  onMove,
  onBulkMove,
  onTogglePublic,
  onRequestDelete,
  onRequestBulkDelete,
}) => {
  const { toast } = useToast();
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [visibilityFilter, setVisibilityFilter] = useState<'all' | 'public' | 'private'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'largest' | 'name'>('newest');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [bulkMoveTarget, setBulkMoveTarget] = useState<string>('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const folderMap = useMemo(() => {
    const map = new Map<string, FolderRecord>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const filteredImages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = images.filter((img) => {
      if (selectedFolderFilter === 'root' && img.folderId !== null) return false;
      if (selectedFolderFilter !== 'all' && selectedFolderFilter !== 'root' && img.folderId !== selectedFolderFilter) {
        return false;
      }
      if (formatFilter !== 'all' && img.mimeType !== formatFilter) return false;
      if (visibilityFilter === 'public' && !img.public) return false;
      if (visibilityFilter === 'private' && img.public) return false;

      if (q) {
        const folderName = img.folderId ? folderMap.get(img.folderId)?.name.toLowerCase() || '' : 'root';
        const match =
          img.filename.toLowerCase().includes(q) ||
          img.originalFilename.toLowerCase().includes(q) ||
          img.extension.toLowerCase().includes(q) ||
          img.mimeType.toLowerCase().includes(q) ||
          img.id.toLowerCase().includes(q) ||
          folderName.includes(q);
        if (!match) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'oldest') return a.createdAt.localeCompare(b.createdAt);
      if (sortBy === 'largest') return b.size - a.size;
      if (sortBy === 'name') return a.filename.localeCompare(b.filename);
      return b.createdAt.localeCompare(a.createdAt);
    });

    return list;
  }, [images, searchQuery, selectedFolderFilter, formatFilter, visibilityFilter, sortBy, folderMap]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedImages = filteredImages.filter((i) => selectedIds.has(i.id));

  const copyAction = async (img: ImageRecord, kind: 'url' | 'html' | 'md') => {
    setOpenMenuId(null);
    if (!img.public) {
      toast({
        title: 'Image is private',
        description: 'Switch the image to Public to use its external embed URL.',
        variant: 'info',
      });
      return;
    }
    const text =
      kind === 'url'
        ? buildPublicImageUrl(img.id, appUrl)
        : kind === 'html'
          ? buildHtmlEmbed(img.id, img.filename, appUrl)
          : buildMarkdownEmbed(img.id, img.filename, appUrl);
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedId(`${img.id}:${kind}`);
      toast({
        title:
          kind === 'url'
            ? 'Public URL copied'
            : kind === 'html'
              ? 'HTML embed copied'
              : 'Markdown embed copied',
        variant: 'success',
      });
      window.setTimeout(() => setCopiedId(null), 1600);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">Images</h1>
          <p className="mt-1 text-sm text-slate-600 tabular-nums">
            {filteredImages.length} image{filteredImages.length === 1 ? '' : 's'} shown
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateUpload}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
        >
          <Upload className="h-4 w-4" />
          Upload Images
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by format"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="all">All formats</option>
            <option value="image/jpeg">JPEG</option>
            <option value="image/png">PNG</option>
            <option value="image/webp">WebP</option>
            <option value="image/gif">GIF</option>
            <option value="image/svg+xml">SVG</option>
          </select>

          <select
            aria-label="Filter by folder"
            value={selectedFolderFilter}
            onChange={(e) => onFolderFilterChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="all">All folders</option>
            <option value="root">Root folder only</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          {/* Segmented Interactive Visibility Filter */}
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
            {(['all', 'public', 'private'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setVisibilityFilter(v)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                  visibilityFilter === v
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Sort images"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-700 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="largest">Largest size</option>
            <option value="name">Filename A–Z</option>
          </select>
        </div>
      </div>

      {/* Bulk Selection Bar */}
      {selectedImages.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
          <div className="flex items-center gap-3 text-xs font-medium text-blue-950 tabular-nums">
            <span>{selectedImages.length} selected</span>
            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              className="text-blue-700 underline hover:text-blue-900"
            >
              Clear selection
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk move target folder"
              value={bulkMoveTarget}
              onChange={(e) => setBulkMoveTarget(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800"
            >
              <option value="">Root folder</option>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={async () => {
                await onBulkMove(selectedImages, bulkMoveTarget || null);
                setSelectedIds(new Set());
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <FolderInput className="h-3.5 w-3.5" />
              Move Selected
            </button>
            <button
              type="button"
              onClick={() => {
                onRequestBulkDelete(selectedImages);
                setSelectedIds(new Set());
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete Selected
            </button>
          </div>
        </div>
      )}

      {/* Grid */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="aspect-[4/3] animate-pulse bg-slate-100" />
              <div className="space-y-2 p-4">
                <div className="h-4 w-3/4 animate-pulse rounded bg-slate-100" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredImages.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
            <ImageIcon className="h-6 w-6" />
          </div>
          <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
            {images.length === 0 ? 'No images yet' : 'No matching images'}
          </h3>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">
            {images.length === 0
              ? 'Upload your first image to start building your media library.'
              : 'Try adjusting your search query or active filters.'}
          </p>
          {images.length === 0 ? (
            <button
              type="button"
              onClick={onNavigateUpload}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              <Upload className="h-4 w-4" />
              Upload Images
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                setFormatFilter('all');
                onFolderFilterChange('all');
                setVisibilityFilter('all');
              }}
              className="mt-5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {filteredImages.map((img) => {
            const isSelected = selectedIds.has(img.id);
            const isMenuOpen = openMenuId === img.id;
            const folderName = img.folderId ? folderMap.get(img.folderId)?.name : null;

            return (
              <div
                key={img.id}
                className={`relative flex flex-col rounded-xl border bg-white transition-colors ${
                  isSelected ? 'border-blue-700 ring-1 ring-blue-700' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-t-xl border-b border-slate-200 bg-slate-100">
                  <button
                    type="button"
                    onClick={() => onPreview(img)}
                    className="block h-full w-full text-left"
                  >
                    <ImageThumbnail image={img} driveConnected={driveConnected} />
                  </button>

                  <label className="absolute top-2.5 left-2.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white/95 shadow-sm">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => toggleSelect(img.id)}
                      aria-label={`Select ${img.filename}`}
                      className="h-3.5 w-3.5 accent-blue-700"
                    />
                  </label>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      {renamingId === img.id ? (
                        <form
                          onSubmit={async (e) => {
                            e.preventDefault();
                            if (renameText.trim() && renameText.trim() !== img.filename) {
                              await onRename(img, renameText.trim());
                            }
                            setRenamingId(null);
                          }}
                          className="flex flex-1 items-center gap-1.5"
                        >
                          <input
                            type="text"
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            className="w-full rounded border border-slate-300 px-2 py-1 text-xs"
                            autoFocus
                            onBlur={() => setRenamingId(null)}
                          />
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onPreview(img)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="truncate text-sm font-medium text-slate-900">
                            {img.filename}
                          </div>
                        </button>
                      )}

                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setOpenMenuId(isMenuOpen ? null : img.id)}
                          aria-label={`Actions for ${img.filename}`}
                          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>

                        {isMenuOpen && (
                          <div className="absolute right-0 z-30 mt-1 w-48 rounded-xl border border-slate-200 bg-white py-1.5 shadow-lg">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onPreview(img);
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              Preview
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyAction(img, 'url')}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <Copy className="h-3.5 w-3.5" />
                              Copy URL
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyAction(img, 'html')}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <Code2 className="h-3.5 w-3.5" />
                              Copy HTML
                            </button>
                            <button
                              type="button"
                              onClick={() => void copyAction(img, 'md')}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Copy Markdown
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setRenameText(img.filename);
                                setRenamingId(img.id);
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Rename
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                void onTogglePublic(img);
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                            >
                              {img.public ? <Lock className="h-3.5 w-3.5" /> : <Globe className="h-3.5 w-3.5" />}
                              {img.public ? 'Make Private' : 'Make Public'}
                            </button>
                            <a
                              href={getGoogleDriveViewUrl(img.driveFileId)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => setOpenMenuId(null)}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              Open in Google Drive
                            </a>
                            <div className="my-1 border-t border-slate-100" />
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onRequestDelete(img);
                              }}
                              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 tabular-nums">
                      <span>{img.extension.toUpperCase()}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(img.size)}</span>
                      {img.width > 0 && img.height > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {img.width}×{img.height}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[11px] text-slate-400 tabular-nums">
                      <span>{new Date(img.createdAt).toLocaleDateString()}</span>
                      <span aria-hidden="true">·</span>
                      <span className={img.public ? 'text-emerald-700' : 'text-slate-500'}>
                        {img.public ? 'Public' : 'Private'}
                      </span>
                      {folderName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-[100px]">{folderName}</span>
                        </>
                      )}
                      {img.status === 'missing' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-red-600">Missing in Drive</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => void copyAction(img, 'url')}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-700 hover:text-blue-800"
                    >
                      {copiedId === `${img.id}:url` ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied URL
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy URL
                        </>
                      )}
                    </button>

                    <select
                      aria-label={`Move ${img.filename} to folder`}
                      value={img.folderId || ''}
                      onChange={(e) => void onMove(img, e.target.value || null)}
                      className="max-w-[110px] truncate rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] text-slate-600"
                    >
                      <option value="">Root</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center pt-4">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="rounded-lg border border-slate-200 bg-white px-5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            {loadingMore ? 'Loading more...' : 'Load More Images'}
          </button>
        </div>
      )}
    </div>
  );
};
