import 'server-only';
import type { SupportedExtension, SupportedMimeType } from '@/types/domain';
import { ApiError } from './http';

export const SUPPORTED_MIME_TYPES: SupportedMimeType[] = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/svg+xml',
];

export const MIME_TO_EXTENSION: Record<SupportedMimeType, SupportedExtension> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/svg+xml': 'svg',
};

/** How many leading bytes are enough to identify a format and read its dimensions. */
export const HEAD_BYTES = 64 * 1024;
/** SVGs are scanned in full for scripts, so they are capped. */
export const MAX_SVG_BYTES = 2 * 1024 * 1024;

const ascii = (b: Uint8Array, start: number, end: number) =>
  String.fromCharCode(...b.subarray(start, end));

export function isSupportedMime(value: string): value is SupportedMimeType {
  return (SUPPORTED_MIME_TYPES as string[]).includes(value);
}

/**
 * Identifies the real format from file signatures, ignoring any client-supplied type.
 * Returns null when the bytes are not a supported image.
 */
export function detectMime(bytes: Uint8Array): SupportedMimeType | null {
  if (bytes.length < 4) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (
    bytes.length >= 8 &&
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => bytes[i] === v)
  ) {
    return 'image/png';
  }
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(ascii(bytes, 0, 6))) return 'image/gif';
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  const text = new TextDecoder().decode(bytes.subarray(0, 4096)).trimStart();
  if (/^(<\?xml[\s\S]*?\?>\s*)?(<!DOCTYPE\s+svg[\s\S]*?>\s*)?<svg[\s>]/i.test(text)) {
    return 'image/svg+xml';
  }
  return null;
}

/** Rejects SVGs that can run script. Pass the whole file. */
export function assertSafeSvg(bytes: Uint8Array): void {
  const text = new TextDecoder().decode(bytes);
  if (/<script[\s>]/i.test(text) || /\son[a-z]+\s*=/i.test(text) || /javascript:/i.test(text)) {
    throw new ApiError('SVG files containing scripts or event handlers are not allowed.', 400, 'UNSAFE_SVG');
  }
}

export function readDimensions(bytes: Uint8Array, mime: SupportedMimeType): { width: number; height: number } {
  const none = { width: 0, height: 0 };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    switch (mime) {
      case 'image/png':
        return bytes.length >= 24 ? { width: view.getUint32(16), height: view.getUint32(20) } : none;
      case 'image/gif':
        return bytes.length >= 10 ? { width: view.getUint16(6, true), height: view.getUint16(8, true) } : none;
      case 'image/jpeg': {
        let offset = 2;
        while (offset + 9 < bytes.length) {
          if (bytes[offset] !== 0xff) {
            offset++;
            continue;
          }
          const marker = bytes[offset + 1];
          if (marker === 0xd8 || marker === 0xd9) {
            offset += 2;
            continue;
          }
          const length = view.getUint16(offset + 2);
          // Start-of-frame markers carry the dimensions.
          if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            return { height: view.getUint16(offset + 5), width: view.getUint16(offset + 7) };
          }
          if (length < 2) break;
          offset += 2 + length;
        }
        return none;
      }
      case 'image/webp': {
        const chunk = ascii(bytes, 12, 16);
        if (chunk === 'VP8 ' && bytes.length >= 30) {
          return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
        }
        if (chunk === 'VP8L' && bytes.length >= 25) {
          const [b0, b1, b2, b3] = [bytes[21], bytes[22], bytes[23], bytes[24]];
          return {
            width: 1 + (((b1 & 0x3f) << 8) | b0),
            height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
          };
        }
        if (chunk === 'VP8X' && bytes.length >= 30) {
          return {
            width: 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)),
            height: 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)),
          };
        }
        return none;
      }
      case 'image/svg+xml': {
        const tag = new TextDecoder().decode(bytes.subarray(0, 4096)).match(/<svg\b[^>]*>/i)?.[0] ?? '';
        const w = tag.match(/\bwidth\s*=\s*["'](\d+(?:\.\d+)?)(?:px)?["']/i);
        const h = tag.match(/\bheight\s*=\s*["'](\d+(?:\.\d+)?)(?:px)?["']/i);
        if (w && h) return { width: Math.round(Number(w[1])), height: Math.round(Number(h[1])) };
        const vb = tag.match(/\bviewBox\s*=\s*["'][\d.-]+[\s,]+[\d.-]+[\s,]+([\d.]+)[\s,]+([\d.]+)["']/i);
        return vb ? { width: Math.round(Number(vb[1])), height: Math.round(Number(vb[2])) } : none;
      }
    }
  } catch {
    return none;
  }
}

export interface InspectedImage {
  mimeType: SupportedMimeType;
  extension: SupportedExtension;
  width: number;
  height: number;
}

/**
 * Validates leading bytes: the format must be recognised and allowed by the workspace.
 * Throws a 400 ApiError otherwise.
 */
export function inspectImage(head: Uint8Array, allowed: SupportedMimeType[] = SUPPORTED_MIME_TYPES): InspectedImage {
  if (head.length === 0) throw new ApiError('The uploaded file is empty.', 400, 'EMPTY_FILE');
  const mimeType = detectMime(head);
  if (!mimeType) {
    throw new ApiError('Unsupported or invalid image. Allowed formats: JPEG, PNG, WebP, GIF, SVG.', 400, 'UNSUPPORTED_IMAGE');
  }
  if (!allowed.includes(mimeType)) {
    throw new ApiError(`${mimeType} uploads are disabled in your workspace settings.`, 400, 'FORMAT_DISABLED');
  }
  return { mimeType, extension: MIME_TO_EXTENSION[mimeType], ...readDimensions(head, mimeType) };
}

export function maxBytesFromMb(mb: number): number {
  return Math.min(Math.max(mb, 1), 50) * 1024 * 1024;
}

export function sanitizeFilename(raw: string, extension: SupportedExtension): string {
  const base = raw.replace(/\\/g, '/').split('/').pop() ?? '';
  const dot = base.lastIndexOf('.');
  const stem = (dot > 0 ? base.slice(0, dot) : base)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    .slice(0, 120);
  return `${stem || 'image'}.${extension}`;
}

/** Appends -2, -3, ... until the name does not collide (case-insensitive). */
export function uniqueFilename(desired: string, existing: Iterable<string>): string {
  const taken = new Set(Array.from(existing, (n) => n.toLowerCase()));
  if (!taken.has(desired.toLowerCase())) return desired;
  const dot = desired.lastIndexOf('.');
  const stem = dot > 0 ? desired.slice(0, dot) : desired;
  const ext = dot > 0 ? desired.slice(dot) : '';
  for (let n = 2; n < 10_000; n++) {
    const candidate = `${stem}-${n}${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${stem}-${Date.now()}${ext}`;
}
