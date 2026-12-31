import { Link } from 'react-router-dom';
import { PublicInfoShell } from '@/features/legal/components/PublicInfoShell';

export function AboutPage() {
  return (
    <PublicInfoShell
      badge="About Froggie"
      title="Engineered for Print-Grade Resumes & Calm Career Prep"
      subtitle="Froggie AI Smart Studio unites a real multi-file LaTeX workspace, ATS job-description audits, voice AI mock interviews, and round-by-round application tracking."
    >
      <section className="space-y-3">
        <h2 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
          Why Froggie Exists
        </h2>
        <p>
          Most online resume builders force candidates into rigid HTML templates whose spacing breaks when exported to PDF or parsed by Applicant Tracking Systems. Meanwhile, serious researchers and engineers rely on LaTeX — but often juggle disconnected tools for Overleaf editing, ATS keyword matching, interview rehearsal, and spreadsheet job tracking.
        </p>
        <p>
          Froggie brings every step into a unified, distraction-free studio powered by real <strong>Tectonic TeX compilation</strong>.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface">
          Core Platform Capabilities
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="rounded-xl border border-light-outline-variant/65 dark:border-dark-outline-variant/65 p-5 bg-light-surface-container-low/40 dark:bg-dark-surface-container-low/40">
            <h3 className="font-display text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
              Multi-File LaTeX Studio
            </h3>
            <p className="mt-1.5 text-body-sm">
              Edit <code className="font-mono text-[12px]">main.tex</code>, custom{' '}
              <code className="font-mono text-[12px]">.cls</code> packages, modular section folders, and Overleaf ZIP archives with instant log diagnostics and PDF/DOCX/ZIP export.
            </p>
          </div>
          <div className="rounded-xl border border-light-outline-variant/65 dark:border-dark-outline-variant/65 p-5 bg-light-surface-container-low/40 dark:bg-dark-surface-container-low/40">
            <h3 className="font-display text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
              Real-Preview Templates Gallery
            </h3>
            <p className="mt-1.5 text-body-sm">
              Launch curated LaTeX resumes, cover letters, research papers, Beamer slide decks, and certificates compiled to accurate PDF previews.
            </p>
          </div>
          <div className="rounded-xl border border-light-outline-variant/65 dark:border-dark-outline-variant/65 p-5 bg-light-surface-container-low/40 dark:bg-dark-surface-container-low/40">
            <h3 className="font-display text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
              ATS Compliance &amp; JD Matcher
            </h3>
            <p className="mt-1.5 text-body-sm">
              Measure recruiter parseability, detect missing role keywords, upgrade weak bullet points with AI, and inspect plain-text extraction.
            </p>
          </div>
          <div className="rounded-xl border border-light-outline-variant/65 dark:border-dark-outline-variant/65 p-5 bg-light-surface-container-low/40 dark:bg-dark-surface-container-low/40">
            <h3 className="font-display text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
              AI Interviewer &amp; Job Tracker
            </h3>
            <p className="mt-1.5 text-body-sm">
              Rehearse resume-driven mock interviews in 11 languages, visualize readiness trends, and organize applications and scheduled rounds cleanly.
            </p>
          </div>
        </div>
      </section>

      <section className="flex flex-wrap items-center gap-3 pt-2">
        <Link
          to="/signup"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-label-md font-semibold"
        >
          <span>Create Free Account</span>
          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
            arrow_forward
          </span>
        </Link>
        <Link
          to="/privacy"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-md"
        >
          <span>Privacy Policy</span>
        </Link>
      </section>
    </PublicInfoShell>
  );
}
