interface JobClearedPromptBannerProps {
  roundName: string;
  onScheduleNext: () => void;
  onMarkOffer: () => void;
  onDismiss: () => void;
}

/**
 * Celebratory inline banner prompted right after marking an interview round cleared.
 */
export function JobClearedPromptBanner({
  roundName,
  onScheduleNext,
  onMarkOffer,
  onDismiss,
}: JobClearedPromptBannerProps) {
  return (
    <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/12 dark:bg-emerald-950/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
      <span className="font-label text-[12px] font-medium text-emerald-800 dark:text-emerald-200">
        {roundName} cleared! What&apos;s next?
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={onScheduleNext}
          className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-[11px] font-medium hover:opacity-90"
        >
          Schedule Next Round
        </button>
        <button
          type="button"
          onClick={onMarkOffer}
          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-label text-[11px] font-medium hover:opacity-90"
        >
          Got Offer
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="px-2 py-1 rounded text-[11px] font-label text-light-on-surface-variant hover:underline"
        >
          Later
        </button>
      </div>
    </div>
  );
}
