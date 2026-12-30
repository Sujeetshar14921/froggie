import { Link } from 'react-router-dom';
import { WORKFLOW_STEPS } from '@/features/home/constants/homeData';

/**
 * Horizontal open-editorial 4-step workflow timeline connecting every career tool.
 */
export function HomeWorkflowSection() {
  return (
    <section
      id="workflow"
      className="border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 py-16 sm:py-24 bg-light-surface-container-low/35 dark:bg-dark-surface-container-low/25"
    >
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-12">
          <div>
            <span className="font-label text-label-sm uppercase tracking-[0.18em] text-light-primary dark:text-dark-primary">
              Seamless Career Rhythm
            </span>
            <h2 className="font-display text-[28px] sm:text-[36px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface mt-2">
              From blank page to offer day.
            </h2>
          </div>
          <Link
            to="/resume"
            className="font-label text-label-md text-light-primary dark:text-dark-primary hover:underline underline-offset-4"
          >
            Launch workspace →
          </Link>
        </div>

        <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10 lg:gap-8">
          <div
            aria-hidden="true"
            className="hidden lg:block absolute top-7 left-6 right-12 border-t border-dashed border-emerald-500/45"
          />

          {WORKFLOW_STEPS.map((step) => (
            <div key={step.num} className="relative flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <span className="relative z-10 inline-flex items-center justify-center w-14 h-14 rounded-full bg-light-surface dark:bg-dark-surface border border-emerald-500/40 font-mono text-title-md font-bold text-light-primary dark:text-dark-primary">
                  {step.num}
                </span>
              </div>
              <h3 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface pt-1">
                {step.title}
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                {step.detail}
              </p>
              <Link
                to={step.to}
                className="inline-flex items-center gap-1 font-label text-label-sm font-semibold text-light-primary dark:text-dark-primary hover:underline underline-offset-4 mt-auto pt-1"
              >
                <span>{step.linkLabel}</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
