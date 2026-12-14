'use client';

import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Folder,
  FolderPlus,
  Image as ImageIcon,
  Pencil,
  Trash2,
} from 'lucide-react';
import { copyTextToClipboard, formatBytes } from '../../lib/api-client';
import type { FolderRecord, ImageRecord } from '../../types/domain';

interface FoldersViewProps {
  folders: FolderRecord[];
  images: ImageRecord[];
  driveConnected: boolean;
  onReconnectDrive: () => void;
  onCreateFolder: (name: string, parentId: string | null) => Promise<void>;
  onRenameFolder: (folder: FolderRecord, newName: string) => Promise<void>;
  onRequestDeleteFolder: (folder: FolderRecord) => void;
  onOpenFolderInImages: (folderId: string) => void;
}

export const FoldersView: React.FC<FoldersViewProps> = ({
  folders,
  images,
  driveConnected,
  onReconnectDrive,
  onCreateFolder,
  onRenameFolder,
  onRequestDeleteFolder,
  onOpenFolderInImages,
}) => {
  const [currentParentId, setCurrentParentId] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState('');
  const [creating, setCreating] = useState(false);
  const [editingFolderId, setEditingFolderId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [copiedFolderId, setCopiedFolderId] = useState<string | null>(null);

  const breadcrumbs = useMemo(() => {
    const chain: FolderRecord[] = [];
    let cursorId = currentParentId;
    const seen = new Set<string>();
    while (cursorId) {
      if (seen.has(cursorId)) break;
      seen.add(cursorId);
      const found = folders.find((f) => f.id === cursorId);
      if (!found) break;
      chain.unshift(found);
      cursorId = found.parentId;
    }
    return chain;
  }, [folders, currentParentId]);

  const childFolders = useMemo(
    () => folders.filter((f) => (f.parentId || null) === currentParentId),
    [folders, currentParentId],
  );

  const folderImages = useMemo(
    () => images.filter((img) => (img.folderId || null) === currentParentId),
    [images, currentParentId],
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setCreating(true);
    try {
      await onCreateFolder(newFolderName.trim(), currentParentId);
      setNewFolderName('');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">Folders</h1>
          <p className="mt-1 text-sm text-slate-600">
            Organize media into nested folders synchronized inside your Google Drive root folder.
          </p>
        </div>
      </div>

      {/* Breadcrumbs + Create Folder Form */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
        <nav aria-label="Folder breadcrumbs" className="flex flex-wrap items-center gap-1.5 text-sm">
          <button
            type="button"
            onClick={() => setCurrentParentId(null)}
            className={`font-medium ${
              currentParentId === null ? 'text-slate-900' : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            Root
          </button>
          {breadcrumbs.map((crumb) => (
            <React.Fragment key={crumb.id}>
              <ChevronRight className="h-4 w-4 text-slate-400" />
              <button
                type="button"
                onClick={() => setCurrentParentId(crumb.id)}
                className={`font-medium ${
                  currentParentId === crumb.id
                    ? 'text-slate-900'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {crumb.name}
              </button>
            </React.Fragment>
          ))}
        </nav>

        <form onSubmit={handleCreate} className="flex items-center gap-2">
          <input
            type="text"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="New folder name..."
            disabled={!driveConnected || creating}
            className="w-48 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none disabled:bg-slate-50"
          />
          {driveConnected ? (
            <button
              type="submit"
              disabled={creating || !newFolderName.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              {creating ? 'Creating...' : 'Create Folder'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onReconnectDrive}
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
            >
              Connect Drive
            </button>
          )}
        </form>
      </div>

      {/* Subfolders Grid */}
      {childFolders.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
            <Folder className="h-5 w-5" />
          </div>
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No subfolders here
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Create a folder above to group images by product, campaign, or website section.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {childFolders.map((folder) => {
            const count = images.filter((i) => i.folderId === folder.id).length;
            const totalSize = images
              .filter((i) => i.folderId === folder.id)
              .reduce((s, i) => s + (i.size || 0), 0);
            const subCount = folders.filter((f) => f.parentId === folder.id).length;

            return (
              <div
                key={folder.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    {editingFolderId === folder.id ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (editName.trim() && editName.trim() !== folder.name) {
                            await onRenameFolder(folder, editName.trim());
                          }
                          setEditingFolderId(null);
                        }}
                        className="flex flex-1 items-center gap-2"
                      >
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full rounded border border-slate-300 px-2 py-1 text-sm"
                          autoFocus
                        />
                        <button
                          type="submit"
                          className="rounded bg-blue-700 px-2.5 py-1 text-xs font-medium text-white"
                        >
                          Save
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCurrentParentId(folder.id)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                      >
                        <Folder className="h-5 w-5 shrink-0 text-blue-700" />
                        <span className="truncate font-display text-base font-semibold text-slate-900">
                          {folder.name}
                        </span>
                      </button>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFolderId(folder.id);
                          setEditName(folder.name);
                        }}
                        aria-label={`Rename folder ${folder.name}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteFolder(folder)}
                        aria-label={`Delete folder ${folder.name}`}
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 tabular-nums">
                    <span>
                      {count} image{count === 1 ? '' : 's'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatBytes(totalSize)}</span>
                    {subCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {subCount} subfolder{subCount === 1 ? '' : 's'}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                    <span>API folder ID</span>
                    <code className="truncate rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700">
                      {folder.id}
                    </code>
                    <button
                      type="button"
                      onClick={async () => {
                        if (await copyTextToClipboard(folder.id)) {
                          setCopiedFolderId(folder.id);
                          window.setTimeout(() => setCopiedFolderId(null), 1600);
                        }
                      }}
                      aria-label={`Copy ID of folder ${folder.name}`}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                      {copiedFolderId === folder.id ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setCurrentParentId(folder.id)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Open subfolders
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenFolderInImages(folder.id)}
                    className="text-xs font-medium text-blue-700 hover:text-blue-800"
                  >
                    View images
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Images directly in current folder level */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <ImageIcon className="h-4 w-4 text-slate-500" />
            <span>
              Images in {currentParentId ? breadcrumbs[breadcrumbs.length - 1]?.name : 'Root'}
            </span>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {folderImages.length} file{folderImages.length === 1 ? '' : 's'}
          </span>
        </div>

        {folderImages.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            No images directly inside this folder level.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
            {folderImages.slice(0, 10).map((img) => (
              <div
                key={img.id}
                className="flex items-center justify-between gap-4 py-2.5 text-xs"
              >
                <span className="truncate font-medium text-slate-800">{img.filename}</span>
                <span className="text-slate-500 tabular-nums shrink-0">
                  {img.extension.toUpperCase()} · {formatBytes(img.size)} ·{' '}
                  {img.public ? 'Public' : 'Private'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
