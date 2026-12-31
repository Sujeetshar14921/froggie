import { Link } from 'react-router-dom';
import { PublicInfoShell } from '@/features/legal/components/PublicInfoShell';

export function PrivacyPolicyPage() {
  return (
    <PublicInfoShell
      badge="Legal & Privacy"
      title="Privacy Policy"
      subtitle="How Froggie AI Smart Studio collects, uses, protects, and lets you control your account data, LaTeX documents, and advertising cookies."
      lastUpdated="December 31, 2026"
    >
      <section className="space-y-3">
        <h2 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
          1. Information We Collect
        </h2>
        <p>
          When you create an account or use Froggie AI Smart Studio (<strong>froggie.site</strong>), we collect information you provide directly:
        </p>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            <strong>Account Profile:</strong> Your name, email address, and profile avatar when registering via email or Google Sign-In.
          </li>
          <li>
            <strong>Workspace Content:</strong> LaTeX source files, resumes, cover letters, research/document templates, ATS job descriptions, and job application tracker entries you choose to save.
          </li>
          <li>
            <strong>AI &amp; Voice Features:</strong> Text or audio inputs you explicitly submit to AI ATS checks, LaTeX error fixing, Froggie Assistant, or AI Mock Interview sessions.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
          2. Google AdSense, Cookies &amp; Third-Party Advertising
        </h2>
        <p>
          Froggie AI Smart Studio displays advertisements powered by <strong>Google AdSense</strong> to help keep core tools free and accessible.
        </p>
        <ul className="list-disc pl-6 space-y-1.5">
          <li>
            Third-party vendors, including <strong>Google</strong>, use cookies to serve ads based on a visitor&apos;s prior visits to this website or other websites on the internet.
          </li>
          <li>
            Google&apos;s use of advertising cookies enables Google and its partners to serve personalized ads to visitors based on their visits to Froggie and other sites.
          </li>
          <li>
            Users may opt out of personalized advertising at any time by visiting{' '}
            <a
              href="https://adssettings.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-light-primary dark:text-dark-primary underline underline-offset-2"
            >
              Google Ads Settings
            </a>{' '}
            or by visiting{' '}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-light-primary dark:text-dark-primary underline underline-offset-2"
            >
              www.aboutads.info
            </a>
            .
          </li>
          <li>
            We never inject advertisements into private sign-in, password recovery, or error screens, and we never read or sell your private resume contents for ad targeting.
          </li>
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
          3. Essential Storage &amp; Authentication
        </h2>
        <p>
          We use browser storage (<code className="font-mono text-[13px]">localStorage</code> /{' '}
          <code className="font-mono text-[13px]">sessionStorage</code>) strictly to preserve your signed-in session, light/dark UI theme, editor layout state, and compiled preview performance.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
          4. Data Retention &amp; Account Deletion
        </h2>
        <p>
          You control your projects and account at all times. You can delete individual resumes, remove job records, or permanently delete your entire account directly from{' '}
          <Link to="/settings" className="text-light-primary dark:text-dark-primary underline underline-offset-2">
            Account Settings
          </Link>{' '}
          after login.
        </p>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
          5. Privacy Feedback
        </h2>
        <p>
          If you have any questions regarding privacy, data handling, or advertising disclosures, please share a note using the feedback form on the{' '}
          <Link to="/#feedback" className="text-light-primary dark:text-dark-primary underline underline-offset-2">
            Home page
          </Link>
          .
        </p>
      </section>
    </PublicInfoShell>
  );
}
