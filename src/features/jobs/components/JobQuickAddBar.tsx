import { useEffect, useState, type FormEvent, type RefObject } from 'react';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { Button } from '@/shared/ui/Button';

export interface QuickAddJobInput {
  company: string;
  role: string;
  resumeId: string;
  openSchedulerAfter: boolean;
}

interface JobQuickAddBarProps {
  companyInputRef: RefObject<HTMLInputElement | null>;
  resumes: ResumeDocument[];
  isSubmitting: boolean;
  onQuickAdd: (input: QuickAddJobInput) => Promise<boolean>;
  onOpenFullForm: () => void;
}

/**
 * 10-second inline quick-log bar for adding a job application with optional resume link.
 */
export function JobQuickAddBar({
  companyInputRef,
  resumes,
  isSubmitting,
  onQuickAdd,
  onOpenFullForm,
}: JobQuickAddBarProps) {
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [resumeId, setResumeId] = useState('');

  useEffect(() => {
    if (!resumeId && resumes[0]?.id) {
      setResumeId(resumes[0].id);
    }
  }, [resumes, resumeId]);

  const submitQuickAdd = async (e?: FormEvent, openSchedulerAfter = false) => {
    e?.preventDefault();
    if (!company.trim() || !role.trim()) {
      companyInputRef.current?.focus();
      return;
    }
    const succeeded = await onQuickAdd({
      company: company.trim(),
      role: role.trim(),
      resumeId,
      openSchedulerAfter,
    });
    if (succeeded) {
      setCompany('');
      setRole('');
    }
  };

  return (
    <form
      onSubmit={(e) => void submitQuickAdd(e, false)}
      className="rounded-2xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3 sm:p-3.5 shadow-xs flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5"
    >
      <div className="flex items-center gap-2 text-label-sm font-semibold text-light-primary dark:text-dark-primary shrink-0 px-1">
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          bolt
        </span>
        <span>Quick Log</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1 min-w-0">
        <input
          ref={companyInputRef}
          type="text"
          aria-label="Quick add company name"
          placeholder="Company (e.g. Razorpay)"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
          className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-1.5 text-body-sm focus:border-light-primary focus:outline-none"
        />
        <input
          type="text"
          aria-label="Quick add role"
          placeholder="Role (e.g. React Developer)"
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-1.5 text-body-sm focus:border-light-primary focus:outline-none"
        />
        <select
          aria-label="Resume used for quick add"
          value={resumeId}
          onChange={(e) => setResumeId(e.target.value)}
          className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-2.5 py-1.5 text-body-sm focus:border-light-primary focus:outline-none"
        >
          <option value="">Resume: Optional</option>
          {resumes.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.title}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 shrink-0">
        <Button
          variant="primary"
          size="sm"
          type="submit"
          icon="add"
          disabled={isSubmitting || !company.trim() || !role.trim()}
          className="col-span-2 sm:col-span-1"
        >
          {isSubmitting ? 'Adding...' : 'Track Job'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          icon="event"
          disabled={isSubmitting || !company.trim() || !role.trim()}
          title="Add job and open 3-tap Round Scheduler immediately"
          onClick={(e) => void submitQuickAdd(e, true)}
        >
          Track & Schedule
        </Button>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          icon="tune"
          title="Add job with full details (link, salary, location, notes)"
          onClick={onOpenFullForm}
        >
          Full Form
        </Button>
      </div>
    </form>
  );
}
