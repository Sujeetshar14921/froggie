import { Link } from 'react-router-dom';
import { HOME_FEATURES } from '@/features/home/constants/homeData';

/**
 * Full-width horizontal suite showcasing Froggie's five core tools without card clutter.
 */
export function HomeFeaturesSection() {
  return (
    <section id="features" className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
      <div className="max-w-2xl mb-12">
        <span className="font-label text-label-sm uppercase tracking-[0.18em] text-light-primary dark:text-dark-primary">
          The Complete Suite
        </span>
        <h2 className="font-display text-[30px] sm:text-[38px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface mt-2 leading-tight">
          Five focused tools flowing together.
        </h2>
        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant mt-2.5">
          Every tool across your resume, interview, and job tracking workflow in one unified horizontal suite.
        </p>
      </div>

      <div className="w-full divide-y divide-light-outline-variant/60 dark:divide-dark-outline-variant/60 border-y border-light-outline-variant/60 dark:border-dark-outline-variant/60">
        {HOME_FEATURES.map((feat) => (
          <div
            key={feat.id}
            className="group relative grid grid-cols-1 lg:grid-cols-12 items-start lg:items-center gap-4 lg:gap-8 py-6 sm:py-7 px-3 sm:px-4 hover:bg-light-primary/[0.03] dark:hover:bg-dark-primary/[0.04] transition-colors"
          >
            <span
              aria-hidden="true"
              className="absolute left-0 top-4 bottom-4 w-[3px] rounded-full bg-transparent group-hover:bg-light-primary dark:group-hover:bg-dark-primary transition-colors"
            />

            {/* Left: Index + Icon + Tool Name */}
            <div className="lg:col-span-4 flex items-start gap-3.5 min-w-0">
              <span className="font-mono text-[12px] font-semibold text-light-primary dark:text-dark-primary pt-1 shrink-0">
                {feat.number}
              </span>
              <span className="w-9 h-9 rounded-xl bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  {feat.icon}
                </span>
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface leading-snug">
                  {feat.label}
                </h3>
                <p className="font-body text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  {feat.tagline}
                </p>
              </div>
            </div>

            {/* Middle: Full-Width Description + Highlights */}
            <div className="lg:col-span-6 flex flex-col gap-2 min-w-0 pl-7 lg:pl-0">
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
                {feat.description}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-label text-light-on-surface-variant/85 dark:text-dark-on-surface-variant/85">
                {feat.highlights.map((h) => (
                  <span key={h} className="inline-flex items-center gap-1.5">
                    <span className="w-1 h-1 rounded-full bg-emerald-500" aria-hidden="true" />
                    {h}
                  </span>
                ))}
              </div>
            </div>

            {/* Right: Direct Action Link */}
            <div className="lg:col-span-2 flex lg:justify-end pl-7 lg:pl-0 shrink-0">
              <Link
                to={feat.ctaTo}
                className="inline-flex items-center gap-1.5 font-label text-label-md font-semibold text-light-primary dark:text-dark-primary hover:underline underline-offset-4 whitespace-nowrap"
              >
                <span>{feat.ctaLabel}</span>
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  arrow_forward
                </span>
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
