import { Link } from 'react-router-dom';
import { showToast } from '@/features/studio/store/editorUiSlice';
import { useAppDispatch } from '@/app/store';
import type { InterviewSessionSummary } from '@/features/interviewer/types';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';

interface InterviewTranscriptReportProps {
  session: InterviewSessionSummary;
  onPracticeAgain: () => void;
}

function buildPlainTextTranscript(session: InterviewSessionSummary): string {
  const lines: string[] = [
    `FROGGIE AI INTERVIEWER TRANSCRIPT`,
    `Resume: ${session.resumeTitle}`,
    `Target Role: ${session.targetRole} (${session.difficulty})`,
    `Date: ${new Date(session.completedAt).toLocaleString()}`,
    `Performance Score: ${session.overallScorePct}% | Integrity Score: ${session.integrityScorePct}%`,
    `Answered: ${session.answeredCount} | AI Coached: ${session.coachedCount}`,
    session.weakTopics.length > 0 ? `Topics to Revise: ${session.weakTopics.join(', ')}` : '',
    '',
    '--- CONVERSATION TRANSCRIPT ---',
    '',
  ];

  for (const entry of session.transcript) {
    const time = new Date(entry.timestamp).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    const who =
      entry.speaker === 'interviewer'
        ? 'AI Interviewer'
        : entry.speaker === 'coach'
          ? 'AI Coach (Explained Answer)'
          : `Candidate (${entry.channel.toUpperCase()})`;
    lines.push(`[${time}] ${who}:`);
    lines.push(entry.text);
    if (typeof entry.scoreOutOf10 === 'number') {
      lines.push(`-> Evaluation: ${entry.scoreOutOf10}/10 (${entry.verdictLabel ?? ''})`);
    }
    lines.push('');
  }

  return lines.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n');
}

export function InterviewTranscriptReport({
  session,
  onPracticeAgain,
}: InterviewTranscriptReportProps) {
  const dispatch = useAppDispatch();

  const handleCopyTranscript = async () => {
    try {
      await navigator.clipboard.writeText(buildPlainTextTranscript(session));
      dispatch(showToast({ message: 'Copied full voice & text transcript', variant: 'success' }));
    } catch {
      dispatch(showToast({ message: 'Clipboard copy unavailable', variant: 'warning' }));
    }
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([buildPlainTextTranscript(session)], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Interview_Transcript_${session.resumeTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    dispatch(showToast({ message: 'Downloaded interview transcript (.txt)', variant: 'success' }));
  };

  return (
    <div className="flex flex-col gap-gutter-lg">
      {/* KPI Summary Strip */}
      <section className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-[11px] mb-1">
              Session Recorded to Growth Analytics
            </div>
            <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
              Interview Complete — {session.targetRole}
            </h2>
            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Resume: <strong>{session.resumeTitle}</strong> • {new Date(session.completedAt).toLocaleString()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" icon="content_copy" onClick={() => void handleCopyTranscript()}>
              Copy Transcript
            </Button>
            <Button variant="outline" size="sm" icon="download" onClick={handleDownloadTxt}>
              Download .txt
            </Button>
            <Button variant="primary" size="sm" icon="replay" onClick={onPracticeAgain}>
              New Interview
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-3">
            <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Answer Score
            </div>
            <div className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
              {session.overallScorePct}%
            </div>
          </div>

          <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-3">
            <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Camera Integrity
            </div>
            <div className="font-headline text-headline-md text-emerald-600 dark:text-emerald-400 tabular-nums">
              {session.integrityScorePct}%
            </div>
          </div>

          <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-3">
            <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Answered Yourself
            </div>
            <div className="font-headline text-headline-md tabular-nums">
              {session.answeredCount}
            </div>
          </div>

          <div className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant p-3">
            <div className="font-label text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              AI Coached Answers
            </div>
            <div className="font-headline text-headline-md text-amber-600 dark:text-amber-400 tabular-nums">
              {session.coachedCount}
            </div>
          </div>
        </div>

        {session.weakTopics.length > 0 ? (
          <div className="rounded-lg bg-warning-container/45 border border-warning/40 p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-label text-label-md text-on-warning-container">
                Topics Coached &amp; Recommended for Revision
              </div>
              <div className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                {session.weakTopics.join(' • ')}
              </div>
            </div>
            <Link
              to="/dashboard"
              className="px-3 py-1.5 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container font-label text-label-sm hover:border-light-primary border border-light-outline-variant"
            >
              View Growth on Dashboard
            </Link>
          </div>
        ) : null}
      </section>

      {/* Complete Voice & Text Transcript Timeline */}
      <section className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-gutter-lg flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
            Full Voice &amp; Chat Transcript ({session.transcript.length} entries)
          </h3>
          <span className="font-mono text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Timestamped Voice/Text Record
          </span>
        </div>

        <div className="flex flex-col gap-3">
          {session.transcript.map((item) => {
            const isCandidate = item.speaker === 'candidate';
            const isCoach = item.speaker === 'coach';
            return (
              <div
                key={item.id}
                className={cn(
                  'rounded-xl border p-3.5 flex flex-col gap-1.5',
                  isCandidate
                    ? 'border-light-primary/35 bg-light-secondary-container/25 dark:bg-dark-secondary-container/20'
                    : isCoach
                      ? 'border-amber-500/40 bg-amber-500/10'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {isCandidate
                        ? 'You (Candidate)'
                        : isCoach
                          ? 'AI Interviewer • Model Answer Coach'
                          : 'AI Interviewer'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-light-surface-container dark:bg-dark-surface-container-high font-mono text-[10px] uppercase">
                      {item.channel}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {typeof item.scoreOutOf10 === 'number' ? (
                      <span className="px-2 py-0.5 rounded-full bg-light-primary/15 text-light-primary dark:text-dark-primary font-label text-[10px] font-semibold">
                        {item.scoreOutOf10}/10 • {item.verdictLabel}
                      </span>
                    ) : null}
                    <span className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {new Date(item.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </span>
                  </div>
                </div>

                <p className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface whitespace-pre-wrap">
                  {item.text}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
