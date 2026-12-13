import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactLine, LEGAL_UPDATED, LegalLayout, LegalList, LegalSection } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Terms of Service — ZeImage',
  description: 'The terms that apply when you use ZeImage to store and deliver images from your Google Drive.',
};

export default function TermsPage() {
  return (
    <LegalLayout title="Terms of Service" updated={LEGAL_UPDATED}>
      <LegalSection title="Agreement">
        <p>
          These terms apply to your use of ZeImage, a service that stores images in your Google Drive and serves them
          through application URLs and an API. By signing in or using the service you agree to these terms and to our{' '}
          <Link href="/privacy" className="font-medium text-slate-900 underline underline-offset-2">
            Privacy Policy
          </Link>
          . If you do not agree, do not use ZeImage.
        </p>
      </LegalSection>

      <LegalSection title="Your account and Google Drive">
        <LegalList
          items={[
            'You sign in with a Google account and are responsible for activity under it.',
            'ZeImage works with your own Google Drive. You must have the right to use that Drive and to store the files you upload in it.',
            'Use of Google services remains subject to Google’s own terms and storage limits. ZeImage does not provide storage, and files count against your Google Drive quota.',
            'You can disconnect Google Drive or revoke access in your Google account at any time.',
          ]}
        />
      </LegalSection>

      <LegalSection title="Your content">
        <p>
          You keep ownership of everything you upload. You give ZeImage only the permission needed to operate the
          service for you: to store your files in your Drive, to process them (for example to read their type and
          dimensions), and to deliver them to the people you choose. You are responsible for your content and for having
          the rights to it.
        </p>
        <p>
          Images you mark as public can be viewed by anyone with the link, and may be copied or embedded by others.
          Choose visibility carefully.
        </p>
      </LegalSection>

      <LegalSection title="Acceptable use">
        <p>You agree not to use ZeImage to:</p>
        <LegalList
          items={[
            'upload or share unlawful content, content that infringes others’ rights, or content that exploits or endangers children;',
            'distribute malware, or upload files designed to run scripts or attack other people (for example malicious SVG files);',
            'overload, probe or disrupt the service, or work around rate limits and other protections;',
            'use public image URLs to serve content in ways that burden the service, such as automated large-scale hotlinking;',
            'access another person’s account, data or files, or share your API keys with others;',
            'break the law or Google’s terms and policies.',
          ]}
        />
        <p>We may remove content, limit access or suspend an account that breaks these rules or puts the service at risk.</p>
      </LegalSection>

      <LegalSection title="API keys">
        <p>
          API keys act as you. Keep them secret and delete any key you think has been exposed. You are responsible for
          requests made with your keys.
        </p>
      </LegalSection>

      <LegalSection title="Availability and changes">
        <p>
          We work to keep ZeImage available but do not promise uninterrupted service. The service depends on Google
          Drive and other third parties, and may be affected by their outages or changes. We may change, limit or
          discontinue features. Keep your own backups of files that matter to you; your originals remain in your Drive.
        </p>
      </LegalSection>

      <LegalSection title="Ending your use">
        <p>
          You may stop using ZeImage at any time by disconnecting Google Drive and asking us to delete your data. We may
          suspend or end your access if you break these terms or if we need to protect the service or other users.
        </p>
      </LegalSection>

      <LegalSection title="Disclaimer">
        <p>
          ZeImage is provided &quot;as is&quot; and &quot;as available&quot;, without warranties of any kind, to the
          extent the law allows. We do not warrant that the service will be error-free, secure at all times, or that
          content will never be lost.
        </p>
      </LegalSection>

      <LegalSection title="Limitation of liability">
        <p>
          To the extent the law allows, ZeImage and its operator are not liable for indirect, incidental, special or
          consequential damages, or for loss of data, profits or business, arising from your use of the service. Our
          total liability for any claim is limited to the amount you paid us for the service in the 12 months before the
          claim, which for a free service is zero.
        </p>
      </LegalSection>

      <LegalSection title="Changes to these terms">
        <p>
          We may update these terms. The date at the top shows when they last changed. Continuing to use ZeImage after
          a change means you accept the updated terms.
        </p>
      </LegalSection>

      <LegalSection title="Governing law">
        <p>
          These terms are governed by the laws of the place where the operator of this site is established, without
          regard to conflict-of-law rules.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>For questions about these terms, contact the operator of this ZeImage site.</p>
        <ContactLine />
      </LegalSection>
    </LegalLayout>
  );
}
