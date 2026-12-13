'use client';

import React, { useEffect, useState } from 'react';
import { Image as ImageIcon, Lock } from 'lucide-react';
import { fetchPrivateImageBlobUrl } from '@/lib/api-client';
import type { ImageRecord } from '@/types/domain';

interface ImageThumbnailProps {
  image: ImageRecord;
  driveConnected: boolean;
  className?: string;
}

export const ImageThumbnail: React.FC<ImageThumbnailProps> = ({
  image,
  driveConnected,
  className = 'h-full w-full object-cover',
}) => {
  const isMissing = image.status === 'missing';
  const needsPrivateFetch = !image.public && !isMissing && driveConnected;
  const fetchKey = `${image.id}:${image.updatedAt}`;

  // Public images load straight from /img/[id]; only private ones need an authenticated fetch.
  const publicSrc = image.public && !isMissing ? `/img/${image.id}?v=${encodeURIComponent(image.updatedAt)}` : null;

  const [privateResult, setPrivateResult] = useState<{ key: string; url: string | null } | null>(null);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!needsPrivateFetch) return;
    let cancelled = false;
    let objectUrl: string | null = null;

    fetchPrivateImageBlobUrl(image.id)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        objectUrl = url;
        setPrivateResult({ key: fetchKey, url });
      })
      .catch(() => {
        if (!cancelled) setPrivateResult({ key: fetchKey, url: null });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      setPrivateResult(null);
    };
  }, [needsPrivateFetch, image.id, fetchKey]);

  const privateReady = needsPrivateFetch && privateResult?.key === fetchKey ? privateResult : null;
  const loading = needsPrivateFetch && !privateReady;
  const src = publicSrc ?? privateReady?.url ?? null;
  const failed = isMissing || (privateReady !== null && privateReady.url === null) || (src !== null && brokenSrc === src);
  if (loading) {
    return <div className="h-full w-full animate-pulse bg-slate-100" />;
  }

  if (!image.public && !driveConnected && !src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-100 p-4 text-center text-slate-500">
        <Lock className="h-5 w-5 text-slate-400" />
        <span className="text-xs font-medium">Private image</span>
        <span className="text-[11px] text-slate-400">Connect Drive to preview</span>
      </div>
    );
  }

  if (failed || !src) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-slate-100 p-4 text-center text-slate-500">
        <ImageIcon className="h-5 w-5 text-slate-400" />
        <span className="truncate max-w-full text-xs font-medium">{image.filename}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={image.filename}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setBrokenSrc(src)}
      className={className}
    />
  );
};
