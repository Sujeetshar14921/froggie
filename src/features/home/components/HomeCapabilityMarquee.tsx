import { MARQUEE_ITEMS } from '@/features/home/constants/homeData';

/**
 * Continuous horizontal capability ribbon separating the hero and feature suite.
 */
export function HomeCapabilityMarquee() {
  return (
    <section
      aria-label="Froggie capabilities"
      className="border-y border-light-outline-variant/65 dark:border-dark-outline-variant/65 bg-light-surface-container-low/55 dark:bg-dark-surface-container-low/40 py-3.5 overflow-hidden"
    >
      <div className="froggie-marquee-track items-center gap-8 font-label text-label-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
        {[...MARQUEE_ITEMS, ...MARQUEE_ITEMS].map((item, idx) => (
          <span key={`${item}-${idx}`} className="inline-flex items-center gap-3 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80" aria-hidden="true" />
            <span>{item}</span>
          </span>
        ))}
      </div>
    </section>
  );
}
