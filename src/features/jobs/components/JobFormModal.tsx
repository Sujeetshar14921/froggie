import { useEffect, useState } from 'react';
import type {
  CreateJobPayload,
  JobApplication,
  JobApplicationStatus,
  JobWorkMode,
} from '@/features/jobs/types';
import { JOB_STATUS_META } from '@/features/jobs/types';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { Button } from '@/shared/ui/Button';
import { QuickDayTimePicker } from './QuickDayTimePicker';

interface JobFormModalProps {
  open: boolean;
  editingJob: JobApplication | null;
  resumes: ResumeDocument[];
  isSubmitting: boolean;
  onClose: () => void;
  onCreate: (payload: CreateJobPayload) => Promise<void>;
  onUpdate: (jobId: string, payload: CreateJobPayload) => Promise<void>;
}

const ROUND_PRESETS = [
  'OA / Coding Test',
  'Recruiter Screen',
  'Technical Round 1',
  'Technical Round 2',
  'HR / Final Round',
];

export function JobFormModal({
  open,
  editingJob,
  resumes,
  isSubmitting,
  onClose,
  onCreate,
  onUpdate,
}: JobFormModalProps) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [jobUrl, setJobUrl] = useState('');
  const [location, setLocation] = useState('');
  const [workMode, setWorkMode] = useState<JobWorkMode | ''>('');
  const [salary, setSalary] = useState('');
  const [resumeId, setResumeId] = useState('');
  const [status, setStatus] = useState<JobApplicationStatus>('applied');
  const [appliedDate, setAppliedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  // Optional initial scheduled round (only when adding a new application)
  const [scheduleInitialRound, setScheduleInitialRound] = useState(false);
  const [roundName, setRoundName] = useState('Technical Round 1');
  const [roundDateTime, setRoundDateTime] = useState('');
  const [roundMeetingUrl, setRoundMeetingUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingJob) {
      setCompany(editingJob.company);
      setRole(editingJob.role);
      setJobUrl(editingJob.jobUrl ?? '');
      setLocation(editingJob.location ?? '');
      setWorkMode(editingJob.workMode ?? '');
      setSalary(editingJob.salary ?? '');
      setResumeId(editingJob.resumeId ?? '');
      setStatus(editingJob.status);
      setAppliedDate(editingJob.appliedDate || new Date().toISOString().slice(0, 10));
      setNotes(editingJob.notes ?? '');
      setScheduleInitialRound(false);
    } else {
      setCompany('');
      setRole('');
      setJobUrl('');
      setLocation('');
      setWorkMode('');
      setSalary('');
      setResumeId(resumes[0]?.id ?? '');
      setStatus('applied');
      setAppliedDate(new Date().toISOString().slice(0, 10));
      setNotes('');
      setScheduleInitialRound(false);
      setRoundName('Technical Round 1');
      setRoundDateTime('');
      setRoundMeetingUrl('');
    }
  }, [open, editingJob, resumes]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isSubmitting, onClose]);

  if (!open) return null;

  const selectedResume = resumes.find((r) => r.id === resumeId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim() || !role.trim()) return;

    const scheduledIso =
      !editingJob && scheduleInitialRound && roundDateTime
        ? new Date(roundDateTime).toISOString()
        : null;

    const payload: CreateJobPayload = {
      company: company.trim(),
      role: role.trim(),
      jobUrl: jobUrl.trim() || null,
      location: location.trim() || null,
      workMode: workMode || null,
      salary: salary.trim() || null,
      resumeId: resumeId || null,
      resumeTitle: selectedResume?.title ?? editingJob?.resumeTitle ?? null,
      status,
      appliedDate,
      notes: notes.trim(),
      ...(!editingJob && scheduleInitialRound && roundName.trim()
        ? {
            initialRound: {
              name: roundName.trim(),
              scheduledAt: scheduledIso,
              meetingUrl: roundMeetingUrl.trim() || null,
            },
          }
        : {}),
    };

    if (editingJob) {
      await onUpdate(editingJob.id, payload);
    } else {
      await onCreate(payload);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={editingJob ? 'Edit job application' : 'Add applied job'}
      onClick={() => !isSubmitting && onClose()}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low shadow-2xl p-4 sm:p-gutter-lg flex flex-col gap-3 max-h-[92dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-title-lg text-light-primary dark:text-dark-primary">
              work
            </span>
            <h2 className="font-title text-title-lg text-light-on-surface dark:text-dark-on-surface">
              {editingJob ? 'Edit Job Application' : 'Add Applied Job'}
            </h2>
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Company Name *
            </span>
            <input
              type="text"
              required
              autoFocus
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Razorpay, Flipkart, Google"
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Role / Position *
            </span>
            <input
              type="text"
              required
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder="e.g. Frontend Developer (React)"
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Current Status
            </span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as JobApplicationStatus)}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            >
              {(Object.keys(JOB_STATUS_META) as JobApplicationStatus[]).map((key) => (
                <option key={key} value={key}>
                  {JOB_STATUS_META[key].label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Applied Date
            </span>
            <input
              type="date"
              value={appliedDate}
              onChange={(e) => setAppliedDate(e.target.value)}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Resume Applied With
            </span>
            <select
              value={resumeId}
              onChange={(e) => setResumeId(e.target.value)}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            >
              <option value="">None linked</option>
              {resumes.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Work Mode
            </span>
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value as JobWorkMode | '')}
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            >
              <option value="">Unspecified</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
            </select>
          </label>

          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              Location
            </span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Bengaluru / Remote"
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1 text-label-sm">
            <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
              CTC / Package
            </span>
            <input
              type="text"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              placeholder="12 - 18 LPA"
              className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1 text-label-sm">
          <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
            Job Posting URL (optional)
          </span>
          <input
            type="text"
            value={jobUrl}
            onChange={(e) => setJobUrl(e.target.value)}
            placeholder="https://careers.company.com/jobs/123"
            className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 font-mono text-[12px] focus:border-light-primary focus:outline-none"
          />
        </label>

        {!editingJob ? (
          <div className="rounded-lg border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low/60 dark:bg-dark-surface-container/60 p-3 flex flex-col gap-2.5">
            <label className="flex items-center gap-2 cursor-pointer text-label-md font-medium">
              <input
                type="checkbox"
                checked={scheduleInitialRound}
                onChange={(e) => setScheduleInitialRound(e.target.checked)}
                className="rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
              />
              <span>Schedule test / first interview round right now</span>
            </label>

            {scheduleInitialRound ? (
              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex flex-wrap gap-1.5">
                    {ROUND_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRoundName(preset)}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-label border transition-colors ${
                          roundName === preset
                            ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary/40 dark:bg-dark-secondary-container dark:text-dark-on-secondary-container'
                            : 'border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  <label className="flex flex-col gap-1 text-label-sm">
                    <span>Round Name</span>
                    <input
                      type="text"
                      required={scheduleInitialRound}
                      value={roundName}
                      onChange={(e) => setRoundName(e.target.value)}
                      className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2.5 py-1.5 text-body-sm"
                    />
                  </label>
                  <QuickDayTimePicker value={roundDateTime} onChange={setRoundDateTime} />
                  <input
                    type="text"
                    value={roundMeetingUrl}
                    onChange={(e) => setRoundMeetingUrl(e.target.value)}
                    placeholder="Meeting / Test link (optional: Meet, Zoom, HackerRank)"
                    className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container px-2.5 py-1.5 font-mono text-[12px]"
                  />
                </div>
            ) : null}
          </div>
        ) : null}

        <label className="flex flex-col gap-1 text-label-sm">
          <span className="font-medium text-light-on-surface dark:text-dark-on-surface">
            Notes (Referral, Recruiter contact, Key prep topics)
          </span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Applied via referral / LinkedIn Easy Apply; revise React reconciliation & system design..."
            className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-2 text-body-sm focus:border-light-primary focus:outline-none"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60">
          <Button variant="ghost" disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : editingJob ? 'Save Changes' : 'Add Job Application'}
          </Button>
        </div>
      </form>
    </div>
  );
}
