import { useState, type FormEvent } from 'react';
import { useAppDispatch } from '@/app/store';
import { useSubmitFeedbackMutation } from '@/features/home/api/feedbackApi';
import { showToast } from '@/features/studio/store/editorUiSlice';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';
import { FEEDBACK_CATEGORIES } from '@/features/home/constants/homeData';

interface HomeFeedbackSectionProps {
  initialName?: string;
  initialEmail?: string;
}

/**
 * Interactive landing-page feedback section supporting star ratings and categorized submissions.
 */
export function HomeFeedbackSection({
  initialName = '',
  initialEmail = '',
}: HomeFeedbackSectionProps) {
  const dispatch = useAppDispatch();
  const [submitFeedback, { isLoading: isSubmittingFeedback }] = useSubmitFeedbackMutation();

  const [feedbackRating, setFeedbackRating] = useState(5);
  const [feedbackCategory, setFeedbackCategory] = useState<string>('general');
  const [feedbackName, setFeedbackName] = useState(initialName);
  const [feedbackEmail, setFeedbackEmail] = useState(initialEmail);
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmittingFeedback) return;
    if (feedbackMessage.trim().length < 3) {
      setFeedbackError('Please share at least a few words of feedback.');
      return;
    }
    setFeedbackError(null);
    try {
      const res = await submitFeedback({
        rating: feedbackRating,
        category: feedbackCategory,
        ...(feedbackName.trim() ? { name: feedbackName.trim() } : {}),
        ...(feedbackEmail.trim() ? { email: feedbackEmail.trim() } : {}),
        message: feedbackMessage.trim(),
      }).unwrap();
      setFeedbackSubmitted(true);
      setFeedbackMessage('');
      dispatch(showToast({ message: res.message || 'Thank you for your feedback!', variant: 'success' }));
    } catch (err) {
      const msg =
        typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Unable to send feedback right now.';
      setFeedbackError(msg);
    }
  };

  return (
    <section
      id="feedback"
      className="border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60 py-16 sm:py-24"
    >
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
        <div className="lg:col-span-5 flex flex-col gap-3">
          <span className="font-label text-label-sm uppercase tracking-[0.18em] text-light-primary dark:text-dark-primary">
            Share Feedback
          </span>
          <h2 className="font-display text-[30px] sm:text-[38px] font-bold tracking-tight text-light-on-surface dark:text-dark-on-surface leading-tight">
            Help shape Froggie Studio.
          </h2>
          <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
            Got a suggestion for templates, LaTeX editing, ATS scoring, or the AI interviewer? Drop a quick note below — we read every response.
          </p>

          <div className="pt-3 flex items-center gap-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="material-symbols-outlined text-[18px] text-emerald-500" aria-hidden="true">
              bolt
            </span>
            <span>Direct creator inbox • No account needed</span>
          </div>
        </div>

        <div className="lg:col-span-7">
          {feedbackSubmitted ? (
            <div className="py-6 border-t border-b border-emerald-500/35 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="w-10 h-10 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                    check_circle
                  </span>
                </span>
                <div>
                  <div className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Thank you for helping Froggie leap higher!
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Your feedback has been received cleanly.
                  </p>
                </div>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setFeedbackSubmitted(false)}
                className="rounded-full"
              >
                Send another note
              </Button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleFeedbackSubmit(e)} className="flex flex-col gap-5">
              {/* Star Rating + Category Pills */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
                <div className="flex items-center gap-1.5" role="group" aria-label="Experience rating">
                  <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mr-2">
                    Rating:
                  </span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setFeedbackRating(star)}
                      aria-label={`Rate ${star} out of 5 stars`}
                      aria-pressed={feedbackRating >= star}
                      className="p-0.5 focus-visible:outline-none hover:scale-110 transition-transform"
                    >
                      <span
                        className={cn(
                          'material-symbols-outlined text-[22px]',
                          feedbackRating >= star
                            ? 'text-amber-500'
                            : 'text-light-outline-variant dark:text-dark-outline-variant',
                        )}
                        style={
                          feedbackRating >= star
                            ? { fontVariationSettings: "'FILL' 1, 'wght' 500" }
                            : undefined
                        }
                        aria-hidden="true"
                      >
                        star
                      </span>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {FEEDBACK_CATEGORIES.map((cat) => {
                    const active = feedbackCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setFeedbackCategory(cat.id)}
                        className={cn(
                          'px-3 py-1 rounded-full font-label text-[11px] border transition-colors',
                          active
                            ? 'border-light-primary dark:border-dark-primary bg-light-primary/10 dark:bg-dark-primary/15 text-light-primary dark:text-dark-primary font-semibold'
                            : 'border-light-outline-variant/75 dark:border-dark-outline-variant/75 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-outline',
                        )}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  aria-label="Your name (optional)"
                  placeholder="Your name (optional)"
                  maxLength={120}
                  value={feedbackName}
                  onChange={(e) => setFeedbackName(e.target.value)}
                  className="w-full rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-transparent px-3.5 py-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
                <input
                  type="email"
                  aria-label="Email for reply (optional)"
                  placeholder="Email for reply (optional)"
                  maxLength={160}
                  value={feedbackEmail}
                  onChange={(e) => setFeedbackEmail(e.target.value)}
                  className="w-full rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-transparent px-3.5 py-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
                />
              </div>

              <textarea
                rows={3}
                required
                minLength={3}
                maxLength={1000}
                aria-label="Your feedback message"
                placeholder="Tell us what you loved, what broke, or what feature Froggie should build next..."
                value={feedbackMessage}
                onChange={(e) => {
                  setFeedbackMessage(e.target.value);
                  setFeedbackError(null);
                }}
                className="w-full rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-transparent px-3.5 py-2.5 font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none resize-y"
              />

              {feedbackError ? (
                <p
                  role="alert"
                  className="font-body text-body-sm text-light-error dark:text-dark-error"
                >
                  {feedbackError}
                </p>
              ) : null}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  variant="primary"
                  iconRight="send"
                  disabled={isSubmittingFeedback || feedbackMessage.trim().length < 3}
                  className="rounded-full px-6 py-2.5"
                >
                  {isSubmittingFeedback ? 'Sending...' : 'Send Feedback'}
                </Button>
              </div>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
