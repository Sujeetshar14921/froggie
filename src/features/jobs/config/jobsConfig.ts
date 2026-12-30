import type { JobApplication, JobApplicationStatus, JobRoundItem } from '@/features/jobs/types';

export type JobsFilterTab = 'all' | 'applied' | 'active' | 'scheduled' | 'offers' | 'closed';
export type JobsViewMode = 'board' | 'list';

export interface ClearedRoundPromptInfo {
  jobId: string;
  roundName: string;
}

export interface ScheduledRadarItem {
  job: JobApplication;
  round: JobRoundItem;
  ms: number;
}

export const ACTIVE_JOB_STATUSES = new Set<JobApplicationStatus>([
  'screening',
  'assessment',
  'interviewing',
  'hr',
]);

export const JOB_BOARD_COLUMNS: Array<{
  id: string;
  title: string;
  subtitle: string;
  accentClass: string;
  statuses: JobApplicationStatus[];
}> = [
  {
    id: 'applied',
    title: 'Applied',
    subtitle: 'Waiting for response',
    accentClass: 'border-t-sky-500',
    statuses: ['applied'],
  },
  {
    id: 'early',
    title: 'Screen & OA',
    subtitle: 'Recruiter call & tests',
    accentClass: 'border-t-violet-500',
    statuses: ['screening', 'assessment'],
  },
  {
    id: 'interviews',
    title: 'Interviews',
    subtitle: 'Tech, Design & HR rounds',
    accentClass: 'border-t-amber-500',
    statuses: ['interviewing', 'hr'],
  },
  {
    id: 'offers',
    title: 'Offers',
    subtitle: 'Selected & offer stage',
    accentClass: 'border-t-emerald-500',
    statuses: ['offer'],
  },
];

export function getCountdownBadgeStyle(
  tone: 'urgent' | 'soon' | 'upcoming' | 'past',
): string {
  if (tone === 'urgent') {
    return 'bg-emerald-500/18 text-emerald-800 dark:text-emerald-300 border-emerald-500/35';
  }
  if (tone === 'soon') {
    return 'bg-amber-500/18 text-amber-800 dark:text-amber-300 border-amber-500/35';
  }
  if (tone === 'past') {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
  }
  return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
}
