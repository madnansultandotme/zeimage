import type { Metadata } from 'next';
import { ContactLine, LEGAL_UPDATED, LegalLayout, LegalList, LegalSection } from '@/components/legal/LegalLayout';

export const metadata: Metadata = {
  title: 'Privacy Policy — ZeImage',
  description: 'How ZeImage handles your Google account information and the files in your Google Drive.',
};

const link = 'font-medium text-slate-900 underline underline-offset-2';

export default function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy" updated={LEGAL_UPDATED}>
      <LegalSection title="Overview">
        <p>
          ZeImage is a service that stores your images in your own Google Drive and delivers them through stable
          application URLs. This policy explains what information ZeImage collects, how it is used, and the choices
          you have. We keep the data we hold to what is needed to run the service.
        </p>
      </LegalSection>

      <LegalSection title="Information we collect">
        <LegalList
          items={[
            <>
              <strong className="text-slate-900">Google account profile.</strong> When you sign in with Google we
              receive your name, email address, profile photo and a unique account ID through Firebase Authentication.
            </>,
            <>
              <strong className="text-slate-900">Google Drive authorization.</strong> When you connect Google Drive we
              store an encrypted refresh token so the connection persists. We never see your Google password.
            </>,
            <>
              <strong className="text-slate-900">Library data.</strong> For the images and folders you manage we store
              records such as file names, sizes, dimensions, file types, the Google Drive file or folder ID,
              visibility (public or private), the folder you chose as your library root, and your workspace settings.
            </>,
            <>
              <strong className="text-slate-900">API keys.</strong> We store a prefix and a one-way hash of each API
              key you create. The full key is shown to you only once.
            </>,
            <>
              <strong className="text-slate-900">Technical data.</strong> Request information such as IP address is
              processed to apply rate limits and protect the service from abuse, and appears in standard server logs.
            </>,
          ]}
        />
        <p>The image files themselves are stored in your Google Drive, not in a ZeImage database.</p>
      </LegalSection>

      <LegalSection title="How we use Google user data">
        <p>
          ZeImage requests one Google Drive permission:{' '}
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">
            https://www.googleapis.com/auth/drive.file
          </code>
          . It lets the app see and manage only the files and folders that ZeImage itself creates in your Drive. It
          does not give ZeImage access to your other Drive files.
        </p>
        <p>We use that permission only to provide the features you ask for:</p>
        <LegalList
          items={[
            'create, upload, rename, move and delete the images and folders you manage in ZeImage;',
            'read those files to show previews, check their type and size, and keep your library in sync with Drive;',
            'make a file viewable by anyone with its link when you mark an image as public, and remove that access when you make it private.',
          ]}
        />
        <p>
          ZeImage&apos;s use and transfer to any other app of information received from Google APIs will adhere to the{' '}
          <a
            className={link}
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
        <p>In line with that policy:</p>
        <LegalList
          items={[
            'we do not sell Google user data or use it for advertising;',
            'we do not transfer it to third parties except as needed to provide the service, to comply with law, or with your consent;',
            'no person reads your Drive content, except with your permission, to investigate abuse or security issues, or where the law requires it.',
          ]}
        />
      </LegalSection>

      <LegalSection title="Public images">
        <p>
          Images you mark as public can be opened by anyone who has their ZeImage URL (
          <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">/img/&lt;id&gt;</code>). The URL does
          not contain your Google Drive file ID. Do not mark an image public unless you are willing for it to be seen
          by anyone with the link. Private images are available only to you.
        </p>
      </LegalSection>

      <LegalSection title="How data is stored and protected">
        <LegalList
          items={[
            'Account and library records are stored in Google Firestore. Security rules limit each record to its owner.',
            'The Google Drive refresh token is encrypted with AES-256-GCM before storage. The encryption key exists only in the server environment, so the stored value is unreadable without it.',
            'Short-lived Drive access tokens are created on the server when needed and are not sent to your browser.',
            'Connections use HTTPS.',
          ]}
        />
        <p>No system is perfectly secure, so we cannot guarantee absolute security.</p>
      </LegalSection>

      <LegalSection title="Service providers">
        <p>We rely on these providers to run ZeImage. They process data on our behalf:</p>
        <LegalList
          items={[
            'Google (Firebase Authentication, Firestore and the Google Drive API);',
            'our hosting provider, which serves the application and runs the API;',
            'an optional rate-limiting service (Upstash Redis), when enabled, which receives request identifiers such as IP addresses for a short time.',
          ]}
        />
      </LegalSection>

      <LegalSection title="Browser storage">
        <p>
          Firebase Authentication keeps your sign-in state in your browser&apos;s storage so you stay signed in. We do not
          use advertising or cross-site tracking cookies.
        </p>
      </LegalSection>

      <LegalSection title="Retention, deletion and your choices">
        <LegalList
          items={[
            <>
              <strong className="text-slate-900">Disconnect Google Drive.</strong> In Settings, choose Disconnect. We
              revoke ZeImage&apos;s access at Google and delete the stored token. Files already in your Drive are not
              deleted.
            </>,
            <>
              <strong className="text-slate-900">Revoke access at Google.</strong> You can remove ZeImage at any time at{' '}
              <a
                className={link}
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noopener noreferrer"
              >
                myaccount.google.com/permissions
              </a>
              . ZeImage will then ask you to reconnect.
            </>,
            <>
              <strong className="text-slate-900">Delete images and folders.</strong> Deleting an image or folder in
              ZeImage removes it from Google Drive and from your library, and turns off its public URL.
            </>,
            <>
              <strong className="text-slate-900">Delete your account data.</strong> To have your ZeImage profile and
              library records erased, contact us using the details below. We will delete them within a reasonable
              time.
            </>,
          ]}
        />
      </LegalSection>

      <LegalSection title="Children">
        <p>ZeImage is not directed to children under 13, and we do not knowingly collect their information.</p>
      </LegalSection>

      <LegalSection title="Changes to this policy">
        <p>
          We may update this policy. The date at the top shows when it last changed. If a change materially affects how
          we use your Google user data, we will tell you in the app before it takes effect.
        </p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>For questions about this policy or to make a data request, contact the operator of this ZeImage site.</p>
        <ContactLine />
      </LegalSection>
    </LegalLayout>
  );
}
