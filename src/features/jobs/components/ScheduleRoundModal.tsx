import { useEffect, useState } from 'react';
import {
  buildGoogleCalendarUrl,
  JOB_STATUS_META,
  ROUND_STATUS_META,
  toDatetimeLocalValue,
  type JobApplication,
  type JobApplicationStatus,
  type JobRoundItem,
  type JobRoundStatus,
  type ScheduleRoundPayload,
  type UpdateRoundPayload,
} from '@/features/jobs/types';
import { cn } from '@/shared/utils/cn';
import { Button } from '@/shared/ui/Button';
import { QuickDayTimePicker } from './QuickDayTimePicker';

interface ScheduleRoundModalProps {
  open: boolean;
  job: JobApplication | null;
  editingRound: JobRoundItem | null;
  isSubmitting: boolean;
  onClose: () => void;
  onScheduleRound: (jobId: string, round: ScheduleRoundPayload) => Promise<void>;
  onUpdateRound: (jobId: string, roundId: string, patch: UpdateRoundPayload) => Promise<void>;
}

const ROUND_STAGE_SUGGESTIONS = [
  { label: 'OA / Test', value: 'OA / Coding Test', icon: 'code' },
  { label: 'Recruiter Call', value: 'Recruiter Screen', icon: 'call' },
  { label: 'Tech Round 1', value: 'Technical Round 1', icon: 'laptop_mac' },
  { label: 'Tech Round 2', value: 'Technical Round 2', icon: 'terminal' },
  { label: 'System Design', value: 'System Design Round', icon: 'architecture' },
  { label: 'HR / Final', value: 'HR / Final Round', icon: 'diversity_3' },
];

function suggestNextRoundName(job: JobApplication): string {
  const existing = job.rounds.map((r) => r.name.toLowerCase());
  if (!existing.some((n) => /oa|assessment|test|screen/.test(n))) return 'OA / Coding Test';
  if (!existing.some((n) => /round\s*1|technical\s*1/.test(n))) return 'Technical Round 1';
  if (!existing.some((n) => /round\s*2|technical\s*2|machine/.test(n))) return 'Technical Round 2';
  if (!existing.some((n) => /system\s*design|architecture/.test(n))) return 'System Design Round';
  if (!existing.some((n) => /\bhr\b|managerial|final/.test(n))) return 'HR / Final Round';
  return `Interview Round ${job.rounds.length}`;
}

export function ScheduleRoundModal({
  open,
  job,
  editingRound,
  isSubmitting,
  onClose,
  onScheduleRound,
  onUpdateRound,
}: ScheduleRoundModalProps) {
  const [name, setName] = useState('');
  const [scheduledLocal, setScheduledLocal] = useState('');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [roundStatus, setRoundStatus] = useState<JobRoundStatus>('scheduled');
  const [notes, setNotes] = useState('');
  const [updateJobStatus, setUpdateJobStatus] = useState(false);
  const [jobStatusOverride, setJobStatusOverride] = useState<JobApplicationStatus>('interviewing');

  useEffect(() => {
    if (!open || !job) return;
    if (editingRound) {
      setName(editingRound.name);
      setScheduledLocal(toDatetimeLocalValue(editingRound.scheduledAt));
      setMeetingUrl(editingRound.meetingUrl ?? '');
      setRoundStatus(editingRound.status);
      setNotes(editingRound.notes ?? '');
      setUpdateJobStatus(false);
      setJobStatusOverride(job.status);
    } else {
      setName(suggestNextRoundName(job));
      setScheduledLocal('');
      setMeetingUrl('');
      setRoundStatus('scheduled');
      setNotes('');
      setUpdateJobStatus(false);
      setJobStatusOverride(job.status === 'applied' ? 'interviewing' : job.status);
    }
  }, [open, job, editingRound]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open || !job) return null;

  const scheduledIsoPreview = (() => {
    if (!scheduledLocal) return null;
    const dt = new Date(scheduledLocal);
    return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    if (editingRound) {
      await onUpdateRound(job.id, editingRound.id, {
        name: name.trim(),
        scheduledAt: scheduledIsoPreview,
        meetingUrl: meetingUrl.trim() || null,
        status: roundStatus,
        notes: notes.trim(),
        ...(updateJobStatus ? { jobStatus: jobStatusOverride } : {}),
      });
    } else {
      await onScheduleRound(job.id, {
        name: name.trim(),
        scheduledAt: scheduledIsoPreview,
        meetingUrl: meetingUrl.trim() || null,
        status: roundStatus,
        notes: notes.trim(),
        ...(updateJobStatus ? { nextJobStatus: jobStatusOverride } : {}),
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingRound ? 'Update interview round' : 'Schedule interview round'}
      onClick={() => !isSubmitting && onClose()}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-2.5 sm:p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-2xl p-4 sm:p-gutter-lg flex flex-col gap-3 max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div>
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {editingRound ? 'Update Round & Outcome' : 'Quick Schedule Next Round'}
            </h2>
            <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {job.company} • {job.role}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Step 1: Round Stage Picker Chips */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Choose Round Type
          </span>
          <div className="flex flex-wrap gap-1.5">
            {ROUND_STAGE_SUGGESTIONS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => setName(preset.value)}
                className={cn(
                  'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-label border transition-colors',
                  name === preset.value
                    ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary/40 dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-semibold'
                    : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary',
                )}
              >
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  {preset.icon}
                </span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            aria-label="Custom round name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Round name (e.g. Technical Round 1)"
            className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
          />
        </div>

        {/* Step 2 & 3: Easy 3-Tap Day + Time Picker */}
        <div className="rounded-lg border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-low/50 dark:bg-dark-surface-container/50 p-3">
          <QuickDayTimePicker value={scheduledLocal} onChange={setScheduledLocal} />
        </div>

        {/* Outcome Chips */}
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Round Outcome
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(['scheduled', 'cleared', 'pending_result', 'failed'] as JobRoundStatus[]).map((key) => {
              const meta = ROUND_STATUS_META[key];
              const selected = roundStatus === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setRoundStatus(key);
                    if (key === 'failed') {
                      setUpdateJobStatus(true);
                      setJobStatusOverride('rejected');
                    }
                  }}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-label transition-all',
                    selected
                      ? `${meta.chipClass} font-semibold ring-1 ring-current`
                      : 'border-light-outline-variant/80 dark:border-dark-outline-variant/80 hover:border-light-primary',
                  )}
                >
                  <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                    {meta.icon}
                  </span>
                  <span>{meta.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <input
          type="text"
          aria-label="Meeting or test link"
          value={meetingUrl}
          onChange={(e) => setMeetingUrl(e.target.value)}
          placeholder="Meeting / Test link (optional: Meet, Zoom, HackerRank)"
          className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 font-mono text-[12px] focus:border-light-primary focus:outline-none"
        />

        <div className="rounded-lg border border-light-outline-variant/60 dark:border-dark-outline-variant/60 bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 p-2.5 flex flex-wrap items-center justify-between gap-2">
          <label className="flex items-center gap-2 cursor-pointer text-label-sm font-medium">
            <input
              type="checkbox"
              checked={updateJobStatus}
              onChange={(e) => setUpdateJobStatus(e.target.checked)}
              className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
            />
            <span>Also update overall job status</span>
          </label>

          {updateJobStatus ? (
            <select
              value={jobStatusOverride}
              onChange={(e) => setJobStatusOverride(e.target.value as JobApplicationStatus)}
              className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2 py-1 text-label-sm"
            >
              {(Object.keys(JOB_STATUS_META) as JobApplicationStatus[]).map((key) => (
                <option key={key} value={key}>
                  {JOB_STATUS_META[key].label}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <textarea
          rows={2}
          aria-label="Round notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes / Topics asked / Interviewer feedback..."
          className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          {scheduledIsoPreview ? (
            <a
              href={buildGoogleCalendarUrl({
                company: job.company,
                role: job.role,
                roundName: name.trim() || 'Interview Round',
                scheduledAt: scheduledIsoPreview,
                meetingUrl: meetingUrl.trim() || null,
                notes: notes.trim(),
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-label-sm font-label text-light-primary dark:text-dark-primary hover:underline"
            >
              <span className="material-symbols-outlined text-[15px]">calendar_add_on</span>
              <span>Add to Google Calendar</span>
            </a>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button variant="ghost" disabled={isSubmitting} onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingRound ? 'Update Round' : 'Save Schedule'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
