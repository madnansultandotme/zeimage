import React from 'react';
import Image from 'next/image';

interface BrandMarkProps {
  /** Logo size in pixels. */
  size?: number;
  className?: string;
}

/**
 * The ZeImage logo and name. The logo is a small static file, so it skips the image optimizer
 * (no extra transformation usage on Vercel).
 */
export const BrandMark: React.FC<BrandMarkProps> = ({ size = 40, className = '' }) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <Image
      src="/logo.png"
      alt=""
      width={size}
      height={size}
      unoptimized
      priority
      className="shrink-0"
      style={{ width: size, height: size }}
    />
    <span className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
      ZeImage
    </span>
  </span>
);
