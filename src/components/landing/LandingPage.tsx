'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  FolderKanban,
  HardDrive,
  Lock,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from 'lucide-react';
import { useOrigin } from '@/lib/use-origin';
import { BrandMark } from '../ui/BrandMark';
import { GoogleSignInButton } from '../ui/GoogleSignInButton';

interface LandingPageProps {
  isSignedIn: boolean;
  isSigningIn: boolean;
  onSignIn: () => void;
  onOpenDashboard: () => void;
  onOpenDocs: () => void;
}

const FAQS = [
  {
    q: 'Are external websites aware that Google Drive is used?',
    a: 'No. External sites embed your stable application URL (/img/img_xxxxx). ZeImage resolves the ID server-side and streams the image bytes directly with the proper Content-Type and HTTP caching headers.',
  },
  {
    q: 'Does ZeImage access my entire Google Drive?',
    a: 'No. ZeImage uses scoped application-managed access and operates exclusively inside your configured ZeImage root folder and its subfolders.',
  },
  {
    q: 'Can I keep some images private and others public?',
    a: 'Yes. Each image has a visibility flag. Public images are served through /img/[id] without authentication, while private images return 404 externally and can only be viewed inside your authenticated dashboard.',
  },
  {
    q: 'Can I migrate from Google Drive to R2 or S3 later?',
    a: 'Yes. The backend uses a StorageProvider abstraction so the storage adapter can be swapped to Cloudflare R2, Amazon S3, or another object store without changing any public image URLs.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  isSignedIn,
  isSigningIn,
  onSignIn,
  onOpenDashboard,
  onOpenDocs,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const origin = useOrigin('https://media.example.com');

  const handleCopy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <a
            href="#top"
            aria-label="ZeImage home"
            className="shrink-0"
          >
            <BrandMark size={40} />
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#how-it-works"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#features"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <button
              type="button"
              onClick={onOpenDocs}
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Documentation
            </button>
            <a
              href="#security"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <a
              href="#faq"
              className="transition-colors hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            {isSignedIn ? (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                Open Dashboard
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                disabled={isSigningIn}
                className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {isSigningIn ? 'Connecting...' : 'Get Started'}
              </button>
            )}
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section */}
        <section className="mx-auto max-w-6xl px-6 pt-16 pb-20 lg:pt-24 lg:pb-24">
          <div className="grid items-stretch gap-12 lg:grid-cols-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-medium tracking-wide text-slate-500">
                Google Drive Storage · Stable Media URLs · Developer API
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-slate-900"
                style={{
                  fontSize: 'clamp(2.25rem, 4vw, 3.5rem)',
                  lineHeight: 1.08,
                  textWrap: 'balance',
                }}
              >
                Your Images. Your API. Powered by Google Drive.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600">
                Store, manage, and serve images from your own Google Drive through a simple media
                API. Upload once, organize into folders, and embed stable application URLs across
                any website without exposing Drive file IDs.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {isSignedIn ? (
                  <button
                    type="button"
                    onClick={onOpenDashboard}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
                  >
                    Open Media Dashboard
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <GoogleSignInButton
                    onClick={onSignIn}
                    disabled={isSigningIn}
                    label={isSigningIn ? 'Signing in...' : 'Get Started with Google'}
                  />
                )}
                <button
                  type="button"
                  onClick={onOpenDocs}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  View Documentation
                </button>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
                <span>JPEG, PNG, WebP, GIF, SVG</span>
                <span aria-hidden="true">·</span>
                <span>Magic-byte validation</span>
                <span aria-hidden="true">·</span>
                <span>HTTP Cache-Control delivery</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full overflow-hidden rounded-xl border border-slate-200 bg-white">
                <img
                  src="/images/hero_media_vault_1797067429491.jpg"
                  alt="Curated photography prints and studio archive desk"
                  referrerPolicy="no-referrer"
                  className="h-72 w-full object-cover lg:h-full"
                />
              </div>
            </div>
          </div>

          {/* 4-column Architectural Metrics Strip below Hero */}
          <div className="mt-14 grid grid-cols-2 gap-4 border-t border-slate-200 pt-10 md:grid-cols-4">
            <div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                /img/[id]
              </div>
              <div className="mt-1 text-xs text-slate-500">Provider-agnostic public URLs</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                5 Formats
              </div>
              <div className="mt-1 text-xs text-slate-500">JPEG, PNG, WebP, GIF, and SVG</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                Scoped Root
              </div>
              <div className="mt-1 text-xs text-slate-500">Dedicated ZeImage folder only</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                1-Click
              </div>
              <div className="mt-1 text-xs text-slate-500">Copy URL, HTML, and Markdown</div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="border-t border-slate-200 bg-white py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                How the delivery pipeline works
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Google Drive stores your raw image binary inside a dedicated folder, while
                ZeImage acts as your management layer and public delivery endpoint.
              </p>
            </div>

            <div className="mt-12 grid gap-8 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-6">
                <div className="font-mono text-xs font-medium text-blue-700">01. Upload &amp; Validate</div>
                <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
                  Verify image bytes server-side
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Drag and drop multiple images. The server inspects file signatures, extracts
                  dimensions, prevents filename collisions, and streams files to your Drive folder.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-6">
                <div className="font-mono text-xs font-medium text-blue-700">02. Index Metadata</div>
                <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
                  Store references, never blobs
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Only file metadata, dimensions, folder hierarchy, and visibility state live in the
                  database—mapped cleanly to an application image ID like img_k9x4m2p8.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#FAFAFA] p-6">
                <div className="font-mono text-xs font-medium text-blue-700">03. Serve Anywhere</div>
                <h3 className="mt-3 font-display text-lg font-semibold text-slate-900">
                  Embed stable public URLs
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  External websites load GET /img/img_k9x4m2p8 directly with standard Content-Type
                  and Cache-Control headers—completely decoupled from Google Drive.
                </p>
              </div>
            </div>

            {/* Live Embed Showcase */}
            <div className="mt-14 grid gap-6 lg:grid-cols-2">
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#FAFAFA]">
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  <img
                    src="/images/showcase_product_watch_1797067429178.jpg"
                    alt="Minimalist matte slate wristwatch on travertine stone"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="font-mono text-sm font-medium text-slate-900">
                        chronograph-slate.jpg
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        1600 × 1200 · 384 KB · Products / Watches
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy('watch', `<img src="${origin}/img/img_watch01" alt="chronograph-slate.jpg" />`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'watch' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied HTML
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy HTML
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs text-slate-700">
                    {`<img src="${origin}/img/img_watch01" alt="chronograph-slate.jpg" />`}
                  </pre>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-slate-200 bg-[#FAFAFA]">
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-slate-200 bg-slate-100">
                  <img
                    src="/images/showcase_ceramic_vessel_1797067428201.jpg"
                    alt="Sculpted matte porcelain vessel on concrete pedestal"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="font-mono text-sm font-medium text-slate-900">
                        porcelain-vessel.jpg
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        1600 × 1200 · 312 KB · Lookbook / Ceramics
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy('vessel', `![porcelain-vessel.jpg](${origin}/img/img_vessel02)`)
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      {copiedId === 'vessel' ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied Markdown
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Markdown
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="mt-4 overflow-x-auto rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-xs text-slate-700">
                    {`![porcelain-vessel.jpg](${origin}/img/img_vessel02)`}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento Grid */}
        <section id="features" className="border-t border-slate-200 bg-[#FAFAFA] py-20">
          <div className="mx-auto max-w-6xl px-6">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Built as a storage management layer, not a Drive clone
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Every workflow is tailored for hosting production images, generating embeds, and
                keeping storage providers replaceable.
              </p>
            </div>

            <div className="mt-12 grid gap-6 md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-white p-6 md:col-span-2">
                <div className="flex items-center gap-2.5 text-slate-900">
                  <HardDrive className="h-5 w-5 text-blue-700" />
                  <h3 className="font-display text-lg font-semibold">
                    StorageProvider Abstraction
                  </h3>
                </div>
                <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-600">
                  GoogleDriveStorageProvider implements upload, delete, getMetadata, getFileStream,
                  createFolder, listFiles, and makePublic behind a unified interface. Swap in
                  Cloudflare R2, Amazon S3, or Backblaze B2 later without breaking any existing URL.
                </p>
                <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-700">
                  interface StorageProvider &#123; upload(), delete(), getMetadata(), getFileStream(),
                  createFolder(), makePublic() &#125;
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2.5 text-slate-900">
                  <Lock className="h-5 w-5 text-blue-700" />
                  <h3 className="font-display text-lg font-semibold">Public &amp; Private Modes</h3>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Toggle visibility per image. Private images immediately revoke public Drive
                  permissions and return 404 on /img/[id].
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2.5 text-slate-900">
                  <FolderKanban className="h-5 w-5 text-blue-700" />
                  <h3 className="font-display text-lg font-semibold">Synchronized Folders</h3>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Create nested folders inside your ZeImage root directory. Moving or renaming
                  folders updates both Google Drive and the media catalog.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2.5 text-slate-900">
                  <RefreshCw className="h-5 w-5 text-blue-700" />
                  <h3 className="font-display text-lg font-semibold">Scoped Drive Sync</h3>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Run manual reconciliation at any time to detect files deleted in Drive, update
                  sizes, and import new images placed in your app root folder.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2.5 text-slate-900">
                  <UploadCloud className="h-5 w-5 text-blue-700" />
                  <h3 className="font-display text-lg font-semibold">Multi-File Queue</h3>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                  Drag-and-drop batches with real-time progress bars, cancel support, collision-safe
                  naming, and instant copy-ready snippets.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Security Section */}
        <section id="security" className="border-t border-slate-200 bg-white py-20">
          <div className="mx-auto grid max-w-6xl gap-12 px-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-2 text-blue-700">
                <ShieldCheck className="h-5 w-5" />
                <span className="text-xs font-semibold uppercase tracking-wider">Security Model</span>
              </div>
              <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Strict boundary isolation by default
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">
                Public endpoints never accept arbitrary Google Drive file IDs. Every request
                resolves an application image ID through validated database records.
              </p>
            </div>
            <div className="grid gap-6 sm:grid-cols-2 lg:col-span-7">
              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Magic-Byte Validation</h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Uploaded buffers are inspected for JPEG, PNG, WebP, GIF, and safe SVG headers on
                  the server—never trusting browser MIME headers alone.
                </p>
              </div>
              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Encrypted Drive Authorization</h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  You authorize Google Drive once. The long-lived token is stored AES-256-encrypted
                  with a server-only key, and Drive access tokens never reach the browser or public
                  callers.
                </p>
              </div>
              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Role-Based Access Control</h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  Users manage only their own media and folders, enforced at both the API layer and
                  Firestore security rules.
                </p>
              </div>
              <div className="border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Opaque Public Delivery</h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  GET /img/[id] strips upstream storage identifiers and enforces nosniff and
                  cross-origin resource headers.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="border-t border-slate-200 bg-[#FAFAFA] py-20">
          <div className="mx-auto max-w-3xl px-6">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Frequently asked questions
            </h2>
            <div className="mt-8 divide-y divide-slate-200 border-y border-slate-200 bg-white">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-slate-900 hover:bg-slate-50"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-5 text-sm leading-relaxed text-slate-600">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-6 sm:flex-row sm:items-center">
          <div className="text-sm text-slate-500">
            ZeImage · Google Drive-backed media storage platform
          </div>
          <div className="flex items-center gap-6 text-sm text-slate-600">
            <button type="button" onClick={onOpenDocs} className="hover:text-slate-900">
              API Documentation
            </button>
            <Link href="/privacy" className="hover:text-slate-900">
              Privacy Policy
            </Link>
            <Link href="/terms" className="hover:text-slate-900">
              Terms of Service
            </Link>
            <button
              type="button"
              onClick={isSignedIn ? onOpenDashboard : onSignIn}
              disabled={!isSignedIn && isSigningIn}
              className="hover:text-slate-900 disabled:opacity-50"
            >
              {isSignedIn ? 'Dashboard' : isSigningIn ? 'Signing in...' : 'Sign in'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
