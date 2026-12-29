export type JobApplicationStatus =
  | 'applied'
  | 'screening'
  | 'assessment'
  | 'interviewing'
  | 'hr'
  | 'offer'
  | 'rejected'
  | 'withdrawn';

export type JobWorkMode = 'remote' | 'hybrid' | 'onsite';

export type JobRoundStatus =
  | 'scheduled'
  | 'cleared'
  | 'pending_result'
  | 'failed'
  | 'cancelled';

export interface JobRoundItem {
  id: string;
  name: string;
  scheduledAt?: string | null;
  meetingUrl?: string | null;
  status: JobRoundStatus;
  notes?: string;
  updatedAt: string;
}

export interface JobApplication {
  id: string;
  userId?: string;
  company: string;
  role: string;
  jobUrl?: string | null;
  location?: string | null;
  workMode?: JobWorkMode | null;
  salary?: string | null;
  resumeId?: string | null;
  resumeTitle?: string | null;
  status: JobApplicationStatus;
  appliedDate: string;
  nextRoundAt?: string | null;
  notes: string;
  rounds: JobRoundItem[];
  createdAt: string;
  updatedAt: string;
}

export interface NextScheduledRoundHighlight {
  jobId: string;
  company: string;
  role: string;
  roundName: string;
  scheduledAt: string;
  meetingUrl?: string | null;
}

export interface JobTrackerSummary {
  totalApplications: number;
  appliedCount: number;
  inProgressCount: number;
  offersCount: number;
  rejectedCount: number;
  scheduledCount: number;
  nextScheduledJob: NextScheduledRoundHighlight | null;
}

export interface JobListResponse {
  jobs: JobApplication[];
  summary: JobTrackerSummary;
}

export interface CreateJobPayload {
  company: string;
  role: string;
  jobUrl?: string | null;
  location?: string | null;
  workMode?: JobWorkMode | null;
  salary?: string | null;
  resumeId?: string | null;
  resumeTitle?: string | null;
  status?: JobApplicationStatus;
  appliedDate?: string;
  notes?: string;
  initialRound?: {
    name: string;
    scheduledAt?: string | null;
    meetingUrl?: string | null;
    notes?: string;
  } | null;
}

export interface UpdateJobPayload {
  company?: string;
  role?: string;
  jobUrl?: string | null;
  location?: string | null;
  workMode?: JobWorkMode | null;
  salary?: string | null;
  resumeId?: string | null;
  resumeTitle?: string | null;
  status?: JobApplicationStatus;
  appliedDate?: string;
  notes?: string;
  rounds?: JobRoundItem[];
}

export interface ScheduleRoundPayload {
  name: string;
  scheduledAt?: string | null;
  meetingUrl?: string | null;
  status?: JobRoundStatus;
  notes?: string;
  nextJobStatus?: JobApplicationStatus;
}

export interface UpdateRoundPayload {
  name?: string;
  scheduledAt?: string | null;
  meetingUrl?: string | null;
  status?: JobRoundStatus;
  notes?: string;
  jobStatus?: JobApplicationStatus;
}

export const JOB_STATUS_META: Record<
  JobApplicationStatus,
  { label: string; badgeClass: string; icon: string }
> = {
  applied: {
    label: 'Applied',
    badgeClass:
      'bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25',
    icon: 'send',
  },
  screening: {
    label: 'Screening',
    badgeClass:
      'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25',
    icon: 'call',
  },
  assessment: {
    label: 'Assessment / OA',
    badgeClass:
      'bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/25',
    icon: 'assignment',
  },
  interviewing: {
    label: 'Interviewing',
    badgeClass:
      'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30',
    icon: 'event_available',
  },
  hr: {
    label: 'HR / Final',
    badgeClass:
      'bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border border-cyan-500/30',
    icon: 'diversity_3',
  },
  offer: {
    label: 'Offer Received',
    badgeClass:
      'bg-emerald-500/18 text-emerald-800 dark:text-emerald-300 border border-emerald-500/35',
    icon: 'workspace_premium',
  },
  rejected: {
    label: 'Rejected',
    badgeClass:
      'bg-light-error-container/75 text-light-on-error-container dark:bg-dark-error-container/60 dark:text-dark-on-error-container border border-light-error/25',
    icon: 'cancel',
  },
  withdrawn: {
    label: 'Withdrawn',
    badgeClass:
      'bg-light-surface-container-highest dark:bg-dark-surface-container-high text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant/60',
    icon: 'do_not_disturb_on',
  },
};

export const ROUND_STATUS_META: Record<
  JobRoundStatus,
  { label: string; chipClass: string; icon: string }
> = {
  scheduled: {
    label: 'Scheduled',
    chipClass: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
    icon: 'schedule',
  },
  cleared: {
    label: 'Cleared',
    chipClass: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/30',
    icon: 'check_circle',
  },
  pending_result: {
    label: 'Result Awaited',
    chipClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    icon: 'hourglass_top',
  },
  failed: {
    label: 'Not Cleared',
    chipClass: 'bg-light-error/15 text-light-error dark:bg-dark-error/20 dark:text-dark-error border-light-error/30',
    icon: 'cancel',
  },
  cancelled: {
    label: 'Cancelled',
    chipClass: 'bg-light-surface-container-highest dark:bg-dark-surface-container-high text-light-on-surface-variant border-light-outline-variant/60',
    icon: 'block',
  },
};

export function formatScheduledDateTime(iso?: string | null): string {
  if (!iso) return 'Not scheduled';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return 'Not scheduled';
  return dt.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function formatRelativeScheduleBadge(iso?: string | null): {
  label: string;
  tone: 'urgent' | 'soon' | 'upcoming' | 'past';
} | null {
  if (!iso) return null;
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return null;

  const now = new Date();
  const diffMs = target.getTime() - now.getTime();
  const diffHours = Math.round(diffMs / (1000 * 60 * 60));

  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startTarget = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const dayDiff = Math.round((startTarget - startToday) / (1000 * 60 * 60 * 24));

  if (diffMs < -60 * 60 * 1000) {
    return { label: 'Update outcome', tone: 'past' };
  }
  if (diffHours >= 0 && diffHours <= 3) {
    const mins = Math.max(1, Math.round(diffMs / (1000 * 60)));
    return {
      label: mins < 60 ? `In ${mins}m` : `In ${diffHours}h`,
      tone: 'urgent',
    };
  }
  if (dayDiff === 0) return { label: 'Today', tone: 'urgent' };
  if (dayDiff === 1) return { label: 'Tomorrow', tone: 'soon' };
  if (dayDiff > 1 && dayDiff <= 7) return { label: `In ${dayDiff}d`, tone: 'upcoming' };
  return {
    label: target.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    tone: 'upcoming',
  };
}

export function buildGoogleCalendarUrl(options: {
  company: string;
  role: string;
  roundName: string;
  scheduledAt: string;
  meetingUrl?: string | null;
  notes?: string;
}): string {
  const start = new Date(options.scheduledAt);
  if (Number.isNaN(start.getTime())) return 'https://calendar.google.com';
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const toGcalStamp = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${options.company} — ${options.roundName} (${options.role})`,
    dates: `${toGcalStamp(start)}/${toGcalStamp(end)}`,
    details: [
      `Company: ${options.company}`,
      `Role: ${options.role}`,
      `Round: ${options.roundName}`,
      options.meetingUrl ? `Join / Portal Link: ${options.meetingUrl}` : '',
      options.notes ? `Notes: ${options.notes}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  });
  if (options.meetingUrl) {
    params.set('location', options.meetingUrl);
  }
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildUpcomingDayChoices(count = 7): Array<{
  dateStr: string;
  topLabel: string;
  subLabel: string;
}> {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return Array.from({ length: count }, (_, idx) => {
    const dt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + idx);
    const dateStr = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    const topLabel =
      idx === 0
        ? 'Today'
        : idx === 1
          ? 'Tomorrow'
          : dt.toLocaleDateString('en-US', { weekday: 'short' });
    const subLabel = dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    return { dateStr, topLabel, subLabel };
  });
}
