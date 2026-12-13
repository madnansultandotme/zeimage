'use client';

import React, { useState } from 'react';
import { ArrowLeft, Check, Copy } from 'lucide-react';
import { useOrigin } from '@/lib/use-origin';

interface DocsPageProps {
  isSignedIn: boolean;
  isSigningIn?: boolean;
  onBack: () => void;
  onOpenDashboard: () => void;
  onSignIn: () => void;
}

export const DocsPage: React.FC<DocsPageProps> = ({
  isSignedIn,
  isSigningIn = false,
  onBack,
  onOpenDashboard,
  onSignIn,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const origin = useOrigin('https://your-domain.com');

  const copySnippet = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore
    }
  };

  const uploadCurl = `curl -X POST ${origin}/api/images/upload \\
  -H "Authorization: Bearer <FIREBASE_ID_TOKEN>" \\
  -H "X-Drive-Token: <GOOGLE_DRIVE_ACCESS_TOKEN>" \\
  -F "file=@product-shirt.jpg" \\
  -F "public=true"`;

  const v1Curl = `curl -X POST ${origin}/api/v1/images \\
  -H "Authorization: Bearer iv_live_xxxxxxxxxxxx" \\
  -F "file=@product-shirt.jpg"`;

  const uploadResponse = `{
  "id": "img_k9x4m2p8q1ab",
  "filename": "product-shirt.jpg",
  "mimeType": "image/jpeg",
  "size": 148290,
  "width": 1200,
  "height": 900,
  "public": true,
  "url": "/img/img_k9x4m2p8q1ab",
  "publicUrl": "${origin}/img/img_k9x4m2p8q1ab"
}`;

  const htmlSnippet = `<img src="${origin}/img/img_k9x4m2p8q1ab" alt="product-shirt.jpg" />`;
  const markdownSnippet = `![product-shirt.jpg](${origin}/img/img_k9x4m2p8q1ab)`;

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-8 px-6 py-4">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to ImageVault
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
            {isSignedIn ? 'Open Dashboard' : isSigningIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-12">
        <div className="border-b border-slate-200 pb-8">
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Media Delivery &amp; Storage API
          </h1>
          <p className="mt-3 text-base leading-relaxed text-slate-600">
            ImageVault provides a stable application URL layer over Google Drive. Consuming websites
            only interact with <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-sm">/img/[id]</code>{' '}
            and never need to know which storage provider hosts the file.
          </p>
        </div>

        <div className="mt-10 space-y-12">
          {/* 1. Upload Image */}
          <section>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              1. Upload an image
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Send a multipart form upload to <code className="font-mono text-xs">/api/images/upload</code>.
              The server validates magic bytes, extracts dimensions, resolves filename collisions, and
              uploads the binary to your configured Google Drive folder.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100">
              <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs text-slate-400">
                <span className="font-mono">POST /api/images/upload</span>
                <button
                  type="button"
                  onClick={() => void copySnippet('curl', uploadCurl)}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white"
                >
                  {copiedKey === 'curl' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedKey === 'curl' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">{uploadCurl}</pre>
            </div>
          </section>

          {/* 2. Response Payload */}
          <section>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              2. Receive stable image ID &amp; URL
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              The API returns your application image ID and stable public delivery URL. Upstream
              storage identifiers are kept internal.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100">
              <div className="border-b border-slate-800 px-4 py-2 font-mono text-xs text-slate-400">
                201 Created
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">{uploadResponse}</pre>
            </div>
          </section>

          {/* 3. Public Image Delivery */}
          <section>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              3. Embed anywhere via GET /img/[id]
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Public images require no authentication and return raw image bytes with{' '}
              <code className="font-mono text-xs">Content-Type</code> and CDN-friendly{' '}
              <code className="font-mono text-xs">Cache-Control</code> headers. Private images return{' '}
              <code className="font-mono text-xs">404 Not Found</code> on this endpoint.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">HTML Embed</span>
                  <button
                    type="button"
                    onClick={() => void copySnippet('html', htmlSnippet)}
                    className="inline-flex items-center gap-1 text-xs text-blue-700 hover:text-blue-800"
                  >
                    {copiedKey === 'html' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === 'html' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-800">
                  {htmlSnippet}
                </pre>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Markdown Embed</span>
                  <button
                    type="button"
                    onClick={() => void copySnippet('md', markdownSnippet)}
                    className="inline-flex items-center gap-1 text-xs text-blue-700 hover:text-blue-800"
                  >
                    {copiedKey === 'md' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedKey === 'md' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="mt-3 overflow-x-auto rounded-lg bg-slate-50 p-3 font-mono text-xs text-slate-800">
                  {markdownSnippet}
                </pre>
              </div>
            </div>
          </section>

          {/* 4. Programmatic API Key Foundation */}
          <section>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              4. Programmatic API v1 Foundation
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              External applications can generate API keys in Settings &rarr; API. Keys are hashed
              with SHA-256 before persistence and follow standard Bearer token authorization for the{' '}
              <code className="font-mono text-xs">/api/v1/images</code> foundation endpoint.
            </p>
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-950 text-slate-100">
              <div className="border-b border-slate-800 px-4 py-2 font-mono text-xs text-slate-400">
                POST /api/v1/images (Bearer API Key Foundation)
              </div>
              <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">{v1Curl}</pre>
            </div>
          </section>

          {/* 5. API Endpoint Reference Table */}
          <section>
            <h2 className="font-display text-xl font-semibold text-slate-900">
              5. Internal Endpoint Reference
            </h2>
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Method &amp; Path</th>
                    <th className="px-4 py-3">Auth</th>
                    <th className="px-4 py-3">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">GET /img/:id</td>
                    <td className="px-4 py-2.5 text-slate-600">Public</td>
                    <td className="px-4 py-2.5 text-slate-600">Stream public image bytes with Cache-Control</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">POST /api/images/upload</td>
                    <td className="px-4 py-2.5 text-slate-600">Bearer + Drive</td>
                    <td className="px-4 py-2.5 text-slate-600">Validate and upload image to Google Drive</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">PATCH /api/images/:id</td>
                    <td className="px-4 py-2.5 text-slate-600">Bearer + Drive</td>
                    <td className="px-4 py-2.5 text-slate-600">Rename, move folder, or toggle public/private</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">DELETE /api/images/:id</td>
                    <td className="px-4 py-2.5 text-slate-600">Bearer + Drive</td>
                    <td className="px-4 py-2.5 text-slate-600">Delete from Drive and remove metadata</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">POST /api/folders</td>
                    <td className="px-4 py-2.5 text-slate-600">Bearer + Drive</td>
                    <td className="px-4 py-2.5 text-slate-600">Create nested folder synced with Drive</td>
                  </tr>
                  <tr>
                    <td className="px-4 py-2.5 font-mono text-slate-900">POST /api/drive/sync</td>
                    <td className="px-4 py-2.5 text-slate-600">Bearer + Drive</td>
                    <td className="px-4 py-2.5 text-slate-600">Reconcile root folder and detect missing files</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};
