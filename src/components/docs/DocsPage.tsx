'use client';

import React, { useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { useOrigin } from '@/lib/use-origin';
import {
  curlDelete,
  curlList,
  curlUpload,
  envFile,
  fetchUpload,
  htmlEmbed,
  nextImageConfig,
  nextRouteHandler,
  sdkUsage,
  uploadResponse,
} from './snippets';

interface DocsPageProps {
  isSignedIn: boolean;
  isSigningIn?: boolean;
  onBack: () => void;
  onOpenDashboard: () => void;
  onSignIn: () => void;
}

const ERROR_CODES: Array<{ status: string; code: string; meaning: string }> = [
  { status: '400', code: 'FILE_REQUIRED', meaning: 'The request has no "file" field.' },
  { status: '400', code: 'UNSUPPORTED_IMAGE', meaning: 'The file is not a JPEG, PNG, WebP, GIF or SVG, judged by its contents.' },
  { status: '400', code: 'FORMAT_DISABLED', meaning: 'That format is turned off in your Settings.' },
  { status: '400', code: 'UNSAFE_SVG', meaning: 'The SVG contains scripts or event handlers.' },
  { status: '400', code: 'EMPTY_FILE', meaning: 'The file has no content.' },
  { status: '400', code: 'INVALID_FOLDER_ID / INVALID_LIMIT / INVALID_PAGE_TOKEN', meaning: 'A query or form value is malformed.' },
  { status: '401', code: 'API_KEY_REQUIRED', meaning: 'No "Authorization: Bearer <key>" header.' },
  { status: '401', code: 'INVALID_API_KEY', meaning: 'The key does not exist, was revoked, or has a wrong secret.' },
  { status: '401', code: 'LEGACY_API_KEY', meaning: 'The key uses the old "iv_live_" format. Create a new one.' },
  { status: '403', code: 'API_DISABLED', meaning: 'API access is switched off in Settings.' },
  { status: '404', code: '(none)', meaning: 'The image or folder does not exist, or belongs to someone else.' },
  { status: '409', code: 'DRIVE_NOT_CONNECTED', meaning: 'Google Drive is not connected, or access was revoked. Reconnect it in the dashboard.' },
  { status: '413', code: 'FILE_TOO_LARGE', meaning: 'The file is larger than the limit in your Settings.' },
  { status: '429', code: 'RATE_LIMITED', meaning: 'Too many requests. Wait for the number of seconds in Retry-After.' },
  { status: '503', code: 'API_NOT_CONFIGURED', meaning: 'This server has no service account configured for the API.' },
];

function CodeBlock({ title, code }: { title: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard access can be blocked; the snippet stays selectable.
    }
  };

  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
        <span className="font-mono">{title}</span>
        <button
          type="button"
          onClick={() => void copy()}
          className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">{code}</pre>
    </div>
  );
}
export const DocsPage: React.FC<DocsPageProps> = ({
  isSignedIn,
  isSigningIn = false,
  onBack,
  onOpenDashboard,
  onSignIn,
}) => {
  const origin = useOrigin('https://zeimage.vercel.app');

  const heading = 'font-display text-xl font-semibold text-slate-900';
  const body = 'mt-2 text-sm leading-relaxed text-slate-600';
  const inlineCode = 'rounded bg-slate-100 px-1 py-0.5 font-mono text-xs text-slate-800';

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to ZeImage"
            className="inline-flex items-center gap-3 text-slate-600 hover:text-slate-900 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            <BrandMark size={40} />
          </button>

          <span className="font-display text-base font-bold text-slate-900 whitespace-nowrap shrink-0">
            Developer Documentation
          </span>

          <button
            type="button"
            onClick={isSignedIn ? onOpenDashboard : onSignIn}
            disabled={!isSignedIn && isSigningIn}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isSignedIn ? 'Open Dashboard' : isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12">
        <div className="border-b border-slate-200 pb-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">ZeImage API</h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            Upload images from your code to your own Google Drive, and serve them from stable URLs
            like <code className={inlineCode}>{origin}/img/img_k9x4m2p8q1ab</code>. Storage is your
            Drive, so there is no per-image or bandwidth bill from ZeImage.
          </p>
          <p className="mt-3 text-sm text-slate-600">
            Machine-readable spec:{' '}
            <a href="/openapi.json" className="font-medium text-blue-700 hover:text-blue-800">
              /openapi.json
            </a>{' '}
            (OpenAPI 3).
          </p>
        </div>

        <div className="mt-10 space-y-12">
          <section id="quickstart">
            <h2 className="font-display text-xl font-semibold text-slate-900">Quick start</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-600">
              <li>
                {isSignedIn ? 'You are signed in.' : 'Sign in with Google using the button above.'} Signing in
                creates your account.
              </li>
              <li>
                Open <strong>Settings &rarr; Storage</strong> and connect Google Drive. You do this once.
                ZeImage only gets access to files and folders it creates (the <code className={inlineCode}>drive.file</code>{' '}
                scope), never your whole Drive.
              </li>
              <li>
                Open <strong>Settings &rarr; API</strong>, create a key, and copy it. It is shown once.
              </li>
              <li>Send your first upload with the command below.</li>
            </ol>
            <CodeBlock title="POST /api/v1/images" code={curlUpload(origin)} />
            <CodeBlock title="201 Created" code={uploadResponse(origin)} />
            <p className={body}>
              Use <code className={inlineCode}>url</code> anywhere you would use an image address.
            </p>
          </section>

          <section id="authentication">
            <h2 className={heading}>Authentication</h2>
            <p className={body}>
              Send your key in the <code className={inlineCode}>Authorization</code> header as{' '}
              <code className={inlineCode}>Bearer ze_live_...</code>. Only a SHA-256 hash of the key is
              stored, so a lost key cannot be recovered. Create a new one and delete the old one.
            </p>
            <p className={body}>
              Keep the key on your server, in an environment variable. Anyone who has it can upload to and
              delete from your Drive folder, so never put it in browser code or a public repository.
            </p>
            <CodeBlock title=".env" code={envFile()} />
          </section>

          <section id="examples">
            <h2 className={heading}>Examples</h2>
            <p className={body}>
              Node.js 20 or newer, with no packages:
            </p>
            <CodeBlock title="fetch" code={fetchUpload(origin)} />
            <p className={body}>
              With the TypeScript client on npm. It has no dependencies, supports Node.js 18 or newer, and
              ships ESM, CommonJS and types. Install it with <code className={inlineCode}>npm install zeimage</code>:
            </p>
            <CodeBlock title="TypeScript" code={sdkUsage(origin)} />
            <p className={body}>A Next.js route handler that accepts a file from your own form:</p>
            <CodeBlock title="Next.js route handler" code={nextRouteHandler(origin)} />
            <p className={body}>
              To show images with <code className={inlineCode}>next/image</code>, allow the host:
            </p>
            <CodeBlock title="next.config.ts" code={nextImageConfig(origin)} />
          </section>

          <section id="reference">
            <h2 className={heading}>Endpoints</h2>
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Method &amp; path</th>
                    <th className="px-4 py-3">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">POST /api/v1/images</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      Upload one image. Form fields: <code className={inlineCode}>file</code>,{' '}
                      <code className={inlineCode}>folderId</code>, <code className={inlineCode}>public</code>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">GET /api/v1/images</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      List your images, newest first. Query: <code className={inlineCode}>limit</code> (1 to 100),{' '}
                      <code className={inlineCode}>pageToken</code>, <code className={inlineCode}>folderId</code>.
                    </td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">GET /api/v1/images/:id</td>
                    <td className="px-4 py-2.5 text-slate-600">Get one image.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">DELETE /api/v1/images/:id</td>
                    <td className="px-4 py-2.5 text-slate-600">Delete the image from your Drive and from ZeImage.</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">GET /img/:id</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      Public delivery. No key needed. Private or deleted images return 404.
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <CodeBlock title="List images" code={curlList(origin)} />
            <p className={body}>
              The response has <code className={inlineCode}>data</code> and{' '}
              <code className={inlineCode}>nextPageToken</code>. Pass the token back as{' '}
              <code className={inlineCode}>pageToken</code> until it is <code className={inlineCode}>null</code>.
            </p>
            <CodeBlock title="Delete an image" code={curlDelete(origin)} />
          </section>

          <section id="embedding">
            <h2 className={heading}>Embedding images</h2>
            <p className={body}>
              Public images need no authentication. The response carries the right{' '}
              <code className={inlineCode}>Content-Type</code> and cache headers, so browsers and CDNs
              cache it. Set <code className={inlineCode}>public=false</code> on upload, or change it in the
              dashboard, to stop serving an image.
            </p>
            <CodeBlock title="HTML" code={htmlEmbed(origin)} />
          </section>

          <section id="limits">
            <h2 className={heading}>Limits</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-600">
              <li>
                Per key, per minute: <strong>60</strong> uploads and deletes, <strong>600</strong> reads.
                Responses include <code className={inlineCode}>X-RateLimit-Limit</code>,{' '}
                <code className={inlineCode}>X-RateLimit-Remaining</code> and{' '}
                <code className={inlineCode}>X-RateLimit-Reset</code>. A rejected request returns 429 with{' '}
                <code className={inlineCode}>Retry-After</code>. Self-hosted instances can change these.
              </li>
              <li>
                File size and allowed formats come from your Settings, up to a server-wide maximum of{' '}
                50 MB. The format is detected from the file&apos;s bytes, not its name.
              </li>
              <li>
                On Vercel, a request body above about 4.5 MB is rejected by the platform before it reaches
                ZeImage. Self-hosted instances do not have this limit.
              </li>
              <li>
                Files live in your Google Drive, so your Drive quota applies (15 GB on a free Google account).
              </li>
            </ul>
          </section>

          <section id="errors">
            <h2 className={heading}>Errors</h2>
            <p className={body}>
              Errors are JSON: <code className={inlineCode}>{'{ "error": "message", "code": "CODE" }'}</code>.
              Branch on <code className={inlineCode}>code</code>, not on the message.
            </p>
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Meaning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {ERROR_CODES.map((row) => (
                    <tr key={`${row.status}-${row.code}`}>
                      <td className="px-4 py-2.5 font-mono text-slate-900">{row.status}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-900">{row.code}</td>
                      <td className="px-4 py-2.5 text-slate-600">{row.meaning}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section id="self-hosting">
            <h2 className={heading}>Run your own</h2>
            <p className={body}>
              ZeImage is open source (Apache-2.0). You can deploy your own copy with your own Firebase
              project and Google OAuth client, on Vercel or in Docker. Point the examples above at your own
              address. See{' '}
              <a
                href="https://github.com/madnansultandotme/zeimage"
                className="font-medium text-blue-700 hover:text-blue-800"
              >
                github.com/madnansultandotme/zeimage
              </a>
              .
            </p>
          </section>
        </div>
      </main>
    </div>
  );
};
