import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '../components/common/Button';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { DashboardSidebar } from '../components/dashboard/DashboardSidebar';
import { JobFormModal } from '../components/jobs/JobFormModal';
import { ScheduleRoundModal } from '../components/jobs/ScheduleRoundModal';
import { DEFAULT_RESUME_ID } from '../constants/initialResume';
import { useAppDispatch } from '../store';
import {
  useAddJobRoundMutation,
  useCreateJobMutation,
  useCreateResumeMutation,
  useDeleteJobMutation,
  useListJobsQuery,
  useListResumesQuery,
  useUpdateJobMutation,
  useUpdateJobRoundMutation,
} from '../store/api/resumeApi';
import { showToast } from '../store/slices/editorUiSlice';
import {
  buildGoogleCalendarUrl,
  formatRelativeScheduleBadge,
  formatScheduledDateTime,
  JOB_STATUS_META,
  ROUND_STATUS_META,
  type CreateJobPayload,
  type JobApplication,
  type JobApplicationStatus,
  type JobRoundItem,
  type ScheduleRoundPayload,
  type UpdateRoundPayload,
} from '../types/job';
import { cn } from '../utils/cn';
import { DEFAULT_ENTRY_FILE } from '../utils/latexProject';

type JobsFilterTab = 'all' | 'applied' | 'active' | 'scheduled' | 'offers' | 'closed';
type JobsViewMode = 'board' | 'list';

const ACTIVE_STATUSES = new Set<JobApplicationStatus>([
  'screening',
  'assessment',
  'interviewing',
  'hr',
]);

const BOARD_COLUMNS: Array<{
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

function getCountdownBadgeStyle(tone: 'urgent' | 'soon' | 'upcoming' | 'past'): string {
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

export function JobsPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const quickCompanyRef = useRef<HTMLInputElement>(null);

  const { data: jobsData, isLoading: isLoadingJobs } = useListJobsQuery();
  const { data: resumes = [] } = useListResumesQuery();
  const [createResume, { isLoading: isCreatingResume }] = useCreateResumeMutation();
  const [createJob, { isLoading: isCreatingJob }] = useCreateJobMutation();
  const [updateJob, { isLoading: isUpdatingJob }] = useUpdateJobMutation();
  const [addJobRound, { isLoading: isSchedulingRound }] = useAddJobRoundMutation();
  const [updateJobRound, { isLoading: isUpdatingRound }] = useUpdateJobRoundMutation();
  const [deleteJob] = useDeleteJobMutation();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [viewMode, setViewMode] = useState<JobsViewMode>('board');
  const [filterTab, setFilterTab] = useState<JobsFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showClosedInBoard, setShowClosedInBoard] = useState(false);

  // 10-Second Inline Quick-Add state
  const [quickCompany, setQuickCompany] = useState('');
  const [quickRole, setQuickRole] = useState('');
  const [quickResumeId, setQuickResumeId] = useState('');

  // Celebratory Next-Step Prompt right after marking a round cleared
  const [recentlyClearedInfo, setRecentlyClearedInfo] = useState<{
    jobId: string;
    roundName: string;
  } | null>(null);

  // Modals state
  const [jobModalOpen, setJobModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState<JobApplication | null>(null);
  const [roundModalState, setRoundModalState] = useState<{
    job: JobApplication;
    round: JobRoundItem | null;
  } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Job Tracker — Froggie AI Smart Studio';
  }, []);

  useEffect(() => {
    if (!quickResumeId && resumes[0]?.id) {
      setQuickResumeId(resumes[0].id);
    }
  }, [resumes, quickResumeId]);

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      window.setTimeout(() => quickCompanyRef.current?.focus(), 80);
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.delete('new');
          return next;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams]);

  const jobs = jobsData?.jobs ?? [];
  const summary = jobsData?.summary;

  const upcomingRounds = useMemo(() => {
    const items: Array<{ job: JobApplication; round: JobRoundItem; ms: number }> = [];
    for (const job of jobs) {
      if (job.status === 'rejected' || job.status === 'withdrawn' || job.status === 'offer') {
        continue;
      }
      for (const round of job.rounds) {
        if (round.status === 'scheduled' && round.scheduledAt) {
          const ms = Date.parse(round.scheduledAt);
          if (!Number.isNaN(ms)) {
            items.push({ job, round, ms });
          }
        }
      }
    }
    return items.sort((a, b) => a.ms - b.ms);
  }, [jobs]);

  const searchFilteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (job) =>
        job.company.toLowerCase().includes(q) ||
        job.role.toLowerCase().includes(q) ||
        (job.location ?? '').toLowerCase().includes(q) ||
        (job.resumeTitle ?? '').toLowerCase().includes(q) ||
        job.notes.toLowerCase().includes(q) ||
        job.rounds.some((r) => r.name.toLowerCase().includes(q)),
    );
  }, [jobs, searchQuery]);

  const filteredListJobs = useMemo(() => {
    return searchFilteredJobs.filter((job) => {
      if (filterTab === 'applied' && job.status !== 'applied') return false;
      if (filterTab === 'active' && !ACTIVE_STATUSES.has(job.status)) return false;
      if (filterTab === 'scheduled') {
        const hasScheduled =
          job.status !== 'rejected' &&
          job.status !== 'withdrawn' &&
          job.rounds.some((r) => r.status === 'scheduled');
        if (!hasScheduled) return false;
      }
      if (filterTab === 'offers' && job.status !== 'offer') return false;
      if (
        filterTab === 'closed' &&
        job.status !== 'rejected' &&
        job.status !== 'withdrawn'
      ) {
        return false;
      }
      return true;
    });
  }, [searchFilteredJobs, filterTab]);

  const closedBoardJobs = useMemo(
    () =>
      searchFilteredJobs.filter((j) => j.status === 'rejected' || j.status === 'withdrawn'),
    [searchFilteredJobs],
  );

  const handleQuickAddSubmit = async (e: React.FormEvent, openSchedulerAfter = false) => {
    e.preventDefault();
    if (!quickCompany.trim() || !quickRole.trim()) {
      quickCompanyRef.current?.focus();
      return;
    }

    const pickedResume = resumes.find((r) => r.id === quickResumeId);
    try {
      const res = await createJob({
        company: quickCompany.trim(),
        role: quickRole.trim(),
        resumeId: pickedResume?.id ?? null,
        resumeTitle: pickedResume?.title ?? null,
        status: 'applied',
        appliedDate: new Date().toISOString().slice(0, 10),
      }).unwrap();
      setQuickCompany('');
      setQuickRole('');
      dispatch(
        showToast({
          message: `Added ${res.job.company} — ${res.job.role}`,
          variant: 'success',
        }),
      );
      if (openSchedulerAfter) {
        setRoundModalState({ job: res.job, round: null });
      }
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'Unable to add job.',
          variant: 'error',
        }),
      );
    }
  };

  const handleCreateJob = async (payload: CreateJobPayload) => {
    try {
      const res = await createJob(payload).unwrap();
      dispatch(
        showToast({
          message: `Added ${res.job.company} — ${res.job.role}`,
          variant: 'success',
        }),
      );
      setJobModalOpen(false);
      setEditingJob(null);
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'Unable to add job application.',
          variant: 'error',
        }),
      );
    }
  };

  const handleUpdateJob = async (jobId: string, payload: CreateJobPayload) => {
    try {
      await updateJob({
        jobId,
        patch: {
          company: payload.company,
          role: payload.role,
          jobUrl: payload.jobUrl,
          location: payload.location,
          workMode: payload.workMode,
          salary: payload.salary,
          resumeId: payload.resumeId,
          resumeTitle: payload.resumeTitle,
          status: payload.status,
          appliedDate: payload.appliedDate,
          notes: payload.notes,
        },
      }).unwrap();
      dispatch(showToast({ message: 'Updated job details', variant: 'success' }));
      setJobModalOpen(false);
      setEditingJob(null);
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'Unable to update job.',
          variant: 'error',
        }),
      );
    }
  };

  const handleQuickStatusChange = async (job: JobApplication, nextStatus: JobApplicationStatus) => {
    try {
      await updateJob({ jobId: job.id, patch: { status: nextStatus } }).unwrap();
      if (recentlyClearedInfo?.jobId === job.id) {
        setRecentlyClearedInfo(null);
      }
      dispatch(
        showToast({
          message: `${job.company}: marked as ${JOB_STATUS_META[nextStatus].label}`,
          variant: 'success',
        }),
      );
    } catch {
      dispatch(showToast({ message: 'Failed to update job status.', variant: 'error' }));
    }
  };

  const handleScheduleRound = async (jobId: string, round: ScheduleRoundPayload) => {
    try {
      const res = await addJobRound({ jobId, round }).unwrap();
      setRecentlyClearedInfo(null);
      dispatch(
        showToast({
          message: `Scheduled "${round.name}" for ${res.job.company}`,
          variant: 'success',
        }),
      );
      setRoundModalState(null);
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'Unable to schedule round.',
          variant: 'error',
        }),
      );
    }
  };

  const handleUpdateRound = async (
    jobId: string,
    roundId: string,
    patch: UpdateRoundPayload,
  ) => {
    try {
      await updateJobRound({ jobId, roundId, patch }).unwrap();
      dispatch(showToast({ message: 'Updated round progress', variant: 'success' }));
      setRoundModalState(null);
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'Unable to update round.',
          variant: 'error',
        }),
      );
    }
  };

  const handleQuickMarkRoundCleared = async (job: JobApplication, round: JobRoundItem) => {
    try {
      await updateJobRound({
        jobId: job.id,
        roundId: round.id,
        patch: { status: 'cleared' },
      }).unwrap();
      setRecentlyClearedInfo({ jobId: job.id, roundName: round.name });
      dispatch(
        showToast({
          message: `${job.company}: "${round.name}" cleared!`,
          variant: 'success',
        }),
      );
    } catch {
      dispatch(showToast({ message: 'Unable to mark round cleared.', variant: 'error' }));
    }
  };

  const handleDeleteJob = async (jobId: string) => {
    try {
      await deleteJob(jobId).unwrap();
      setConfirmDeleteId(null);
      dispatch(showToast({ message: 'Removed job application', variant: 'success' }));
    } catch {
      dispatch(showToast({ message: 'Unable to delete job.', variant: 'error' }));
    }
  };

  const handleCreateNewBlankResume = async () => {
    try {
      const created = await createResume({
        title: `Resume_${resumes.length + 1}`,
        template: 'classic',
      }).unwrap();
      navigate(
        `/resume?id=${encodeURIComponent(created.id)}&file=${encodeURIComponent(created.entryFile || DEFAULT_ENTRY_FILE)}`,
      );
    } catch {
      dispatch(showToast({ message: 'Unable to create resume.', variant: 'error' }));
    }
  };

  const activeResumeId = resumes[0]?.id || DEFAULT_RESUME_ID;

  const filterTabs: Array<{ id: JobsFilterTab; label: string; count: number }> = [
    { id: 'all', label: 'All Jobs', count: jobs.length },
    { id: 'applied', label: 'Applied', count: summary?.appliedCount ?? 0 },
    { id: 'active', label: 'In Rounds', count: summary?.inProgressCount ?? 0 },
    { id: 'scheduled', label: 'Scheduled', count: summary?.scheduledCount ?? 0 },
    { id: 'offers', label: 'Offers', count: summary?.offersCount ?? 0 },
    { id: 'closed', label: 'Closed', count: summary?.rejectedCount ?? 0 },
  ];

  const renderClearedNextPrompt = (job: JobApplication) => {
    if (!recentlyClearedInfo || recentlyClearedInfo.jobId !== job.id) return null;
    return (
      <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/12 dark:bg-emerald-950/35 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <span className="font-label text-[12px] font-medium text-emerald-800 dark:text-emerald-200">
          {recentlyClearedInfo.roundName} cleared! What&apos;s next?
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setRoundModalState({ job, round: null })}
            className="px-2.5 py-1 rounded bg-light-primary text-light-on-primary dark:bg-dark-primary dark:text-dark-on-primary font-label text-[11px] font-medium hover:opacity-90"
          >
            Schedule Next Round
          </button>
          <button
            type="button"
            onClick={() => void handleQuickStatusChange(job, 'offer')}
            className="px-2.5 py-1 rounded bg-emerald-600 text-white font-label text-[11px] font-medium hover:opacity-90"
          >
            Got Offer
          </button>
          <button
            type="button"
            onClick={() => setRecentlyClearedInfo(null)}
            className="px-2 py-1 rounded text-[11px] font-label text-light-on-surface-variant hover:underline"
          >
            Later
          </button>
        </div>
      </div>
    );
  };

  return (
    <ErrorBoundary variant="page" title="Job Tracker error">
      <div className="flex-1 flex min-h-0 bg-light-surface dark:bg-dark-surface">
        <DashboardSidebar
          activeTab="all"
          totalResumes={resumes.length}
          latexResumesCount={resumes.filter((r) => (r.files?.length ?? 0) > 0).length}
          activeResumeId={activeResumeId}
          onCreateNew={() => void handleCreateNewBlankResume()}
          isCreating={isCreatingResume}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 min-w-0 max-w-6xl w-full mx-auto px-gutter-md lg:px-gutter-xl py-gutter-lg flex flex-col gap-gutter-md">
          {/* Header Row */}
          <header className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-3">
              <button
                type="button"
                aria-label="Open workspace sidebar"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden mt-1 px-2.5 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container inline-flex items-center gap-1.5 font-label text-label-md shrink-0"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  dock_to_right
                </span>
                <span>Menu</span>
              </button>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-headline text-headline-md lg:text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                    Job Pipeline & Scheduler
                  </h1>
                  <span className="px-2.5 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm tabular-nums">
                    {jobs.length}
                  </span>
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                  Log applied jobs in seconds, 3-tap schedule rounds, and clear each stage step-by-step.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-56">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="text"
                  aria-label="Search applied jobs"
                  placeholder="Search company, role..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container pl-9 pr-3 py-1.5 font-body text-body-sm focus:border-light-primary focus:outline-none"
                />
              </div>

              {/* Board / List Switcher */}
              <div
                role="group"
                aria-label="Switch job tracker layout"
                className="inline-flex rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container p-0.5"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('board')}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-[12px] transition-colors',
                    viewMode === 'board'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                  )}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    view_kanban
                  </span>
                  <span>Board</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={cn(
                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-label text-[12px] transition-colors',
                    viewMode === 'list'
                      ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-primary dark:text-dark-primary font-semibold shadow-xs'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant',
                  )}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    view_agenda
                  </span>
                  <span>Timeline</span>
                </button>
              </div>
            </div>
          </header>

          {/* 10-Second Inline Quick-Add Bar */}
          <form
            onSubmit={(e) => void handleQuickAddSubmit(e, false)}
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
                ref={quickCompanyRef}
                type="text"
                aria-label="Quick add company name"
                placeholder="Company (e.g. Razorpay)"
                value={quickCompany}
                onChange={(e) => setQuickCompany(e.target.value)}
                className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-1.5 text-body-sm focus:border-light-primary focus:outline-none"
              />
              <input
                type="text"
                aria-label="Quick add role"
                placeholder="Role (e.g. React Developer)"
                value={quickRole}
                onChange={(e) => setQuickRole(e.target.value)}
                className="rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container px-3 py-1.5 text-body-sm focus:border-light-primary focus:outline-none"
              />
              <select
                aria-label="Resume used for quick add"
                value={quickResumeId}
                onChange={(e) => setQuickResumeId(e.target.value)}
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

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <Button
                variant="primary"
                size="sm"
                type="submit"
                icon="add"
                disabled={isCreatingJob || !quickCompany.trim() || !quickRole.trim()}
              >
                {isCreatingJob ? 'Adding...' : 'Track Job'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                icon="event"
                disabled={isCreatingJob || !quickCompany.trim() || !quickRole.trim()}
                title="Add job and open 3-tap Round Scheduler immediately"
                onClick={(e) => void handleQuickAddSubmit(e, true)}
              >
                Track & Schedule
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon="tune"
                title="Add job with full details (link, salary, location, notes)"
                onClick={() => {
                  setEditingJob(null);
                  setJobModalOpen(true);
                }}
              >
                Full Form
              </Button>
            </div>
          </form>

          {/* Upcoming Interview Radar */}
          {upcomingRounds.length > 0 ? (
            <section
              aria-label="Upcoming interview radar"
              className="rounded-2xl border border-amber-500/35 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-emerald-500/10 dark:from-amber-950/30 dark:via-dark-surface-container-low dark:to-emerald-950/25 p-4 flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-label text-label-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-amber-600 dark:text-amber-300">
                    upcoming
                  </span>
                  <span>Upcoming Schedule Radar ({upcomingRounds.length})</span>
                </div>
                <span className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Sorted soonest first • Add to Google Calendar or Practice Mock Interview directly
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {upcomingRounds.slice(0, 6).map(({ job, round }) => {
                  const countdown = formatRelativeScheduleBadge(round.scheduledAt);
                  return (
                    <div
                      key={`${job.id}:${round.id}`}
                      className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3 flex flex-col justify-between gap-2.5 shadow-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-label text-label-md font-semibold truncate">
                            {job.company} · {round.name}
                          </div>
                          <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {job.role} • {formatScheduledDateTime(round.scheduledAt)}
                          </div>
                        </div>
                        {countdown ? (
                          <span
                            className={cn(
                              'shrink-0 px-2 py-0.5 rounded-full border font-label text-[10px] font-semibold',
                              getCountdownBadgeStyle(countdown.tone),
                            )}
                          >
                            {countdown.label}
                          </span>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                        <div className="flex items-center gap-1">
                          {round.meetingUrl ? (
                            <a
                              href={round.meetingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-light-primary/12 text-light-primary dark:bg-dark-primary/15 dark:text-dark-primary font-label text-[11px] font-medium hover:opacity-85"
                            >
                              <span className="material-symbols-outlined text-[13px]">videocam</span>
                              <span>Join</span>
                            </a>
                          ) : null}
                          <a
                            href={buildGoogleCalendarUrl({
                              company: job.company,
                              role: job.role,
                              roundName: round.name,
                              scheduledAt: round.scheduledAt!,
                              meetingUrl: round.meetingUrl,
                              notes: round.notes,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Save to Google Calendar"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] hover:border-light-primary"
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              calendar_add_on
                            </span>
                            <span>G-Cal</span>
                          </a>
                          <Link
                            to="/interviewer"
                            title="Practice AI mock interview for this round"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] hover:border-light-primary"
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              record_voice_over
                            </span>
                            <span>Prep</span>
                          </Link>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleQuickMarkRoundCleared(job, round)}
                          className="px-2.5 py-1 rounded bg-emerald-600 text-white font-label text-[11px] font-medium hover:opacity-90"
                        >
                          Cleared ✓
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Empty State */}
          {isLoadingJobs && jobs.length === 0 ? (
            <div className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-8 text-center font-body text-body-sm text-light-on-surface-variant">
              Loading your job pipeline...
            </div>
          ) : jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-10 text-center flex flex-col items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-light-primary-container/60 dark:bg-dark-primary-container/60 flex items-center justify-center text-light-primary dark:text-dark-primary">
                <span className="material-symbols-outlined text-[26px]">work_history</span>
              </div>
              <div className="max-w-md flex flex-col gap-1">
                <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                  Start Tracking Your Applied Jobs
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Type a Company & Role in the <b>Quick Log</b> bar above — or open the full form to attach your resume and schedule your first round.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <Button
                  variant="primary"
                  icon="add"
                  onClick={() => {
                    setEditingJob(null);
                    setJobModalOpen(true);
                  }}
                >
                  Add Applied Job
                </Button>
                <Button
                  variant="outline"
                  icon="bolt"
                  onClick={() => quickCompanyRef.current?.focus()}
                >
                  Use Quick Log Bar
                </Button>
              </div>
            </div>
          ) : viewMode === 'board' ? (
            /* Kanban Pipeline Board View */
            <div className="flex flex-col gap-3">
              <section
                aria-label="Job application stage board"
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 items-start"
              >
                {BOARD_COLUMNS.map((col) => {
                  const colJobs = searchFilteredJobs.filter((j) =>
                    col.statuses.includes(j.status),
                  );
                  return (
                    <div
                      key={col.id}
                      className={cn(
                        'rounded-xl border border-light-outline-variant dark:border-dark-outline-variant border-t-4 bg-light-surface-container-low/70 dark:bg-dark-surface-container/60 p-3 flex flex-col gap-2.5 min-h-[220px]',
                        col.accentClass,
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 px-0.5">
                        <div>
                          <div className="font-title text-title-sm font-semibold text-light-on-surface dark:text-dark-on-surface">
                            {col.title}
                          </div>
                          <div className="font-body text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {col.subtitle}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-high font-label text-[11px] font-semibold tabular-nums">
                          {colJobs.length}
                        </span>
                      </div>

                      {colJobs.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center rounded-lg border border-dashed border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-4 text-center font-body text-[11px] text-light-on-surface-variant/75">
                          No jobs in {col.title}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-2.5">
                          {colJobs.map((job) => {
                            const activeRound =
                              job.rounds.find(
                                (r) => r.status === 'scheduled' || r.status === 'pending_result',
                              ) ?? null;
                            const countdown = formatRelativeScheduleBadge(
                              activeRound?.scheduledAt,
                            );
                            const clearedRoundsCount = job.rounds.filter(
                              (r) => r.status === 'cleared',
                            ).length;

                            return (
                              <article
                                key={job.id}
                                className="rounded-xl border border-light-outline-variant/85 dark:border-dark-outline-variant/85 bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-3 flex flex-col gap-2 shadow-xs"
                              >
                                <div className="flex items-start justify-between gap-1.5">
                                  <div className="min-w-0">
                                    <h3 className="font-title text-title-sm font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                                      {job.company}
                                    </h3>
                                    <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                                      {job.role}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      title="Edit job"
                                      aria-label={`Edit ${job.company}`}
                                      onClick={() => {
                                        setEditingJob(job);
                                        setJobModalOpen(true);
                                      }}
                                      className="w-6 h-6 rounded flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                                    >
                                      <span className="material-symbols-outlined text-[15px]">
                                        edit
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      title="Delete job"
                                      aria-label={`Delete ${job.company}`}
                                      onClick={() =>
                                        confirmDeleteId === job.id
                                          ? void handleDeleteJob(job.id)
                                          : setConfirmDeleteId(job.id)
                                      }
                                      className={cn(
                                        'w-6 h-6 rounded flex items-center justify-center',
                                        confirmDeleteId === job.id
                                          ? 'bg-light-error text-light-on-error'
                                          : 'text-light-error/80 hover:bg-light-error-container/40',
                                      )}
                                    >
                                      <span className="material-symbols-outlined text-[15px]">
                                        {confirmDeleteId === job.id ? 'check' : 'delete'}
                                      </span>
                                    </button>
                                  </div>
                                </div>

                                {activeRound ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setRoundModalState({ job, round: activeRound })
                                    }
                                    className="w-full text-left rounded-lg border border-amber-500/35 bg-amber-500/10 dark:bg-amber-950/25 px-2.5 py-1.5 flex items-center justify-between gap-2 hover:opacity-90"
                                  >
                                    <div className="min-w-0">
                                      <div className="font-label text-[11px] font-semibold text-amber-800 dark:text-amber-300 truncate">
                                        {activeRound.name}
                                      </div>
                                      <div className="font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                                        {formatScheduledDateTime(activeRound.scheduledAt)}
                                      </div>
                                    </div>
                                    {countdown ? (
                                      <span
                                        className={cn(
                                          'shrink-0 px-1.5 py-0.5 rounded border text-[10px] font-label font-semibold',
                                          getCountdownBadgeStyle(countdown.tone),
                                        )}
                                      >
                                        {countdown.label}
                                      </span>
                                    ) : null}
                                  </button>
                                ) : (
                                  <div className="flex items-center justify-between text-[11px] font-label text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                    <span>
                                      {clearedRoundsCount} step{clearedRoundsCount === 1 ? '' : 's'} cleared
                                    </span>
                                    {job.resumeId && job.resumeTitle ? (
                                      <Link
                                        to={`/resume?id=${encodeURIComponent(job.resumeId)}`}
                                        className="text-light-primary dark:text-dark-primary hover:underline truncate max-w-[120px]"
                                      >
                                        {job.resumeTitle}
                                      </Link>
                                    ) : null}
                                  </div>
                                )}

                                {renderClearedNextPrompt(job)}

                                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 border-t border-light-outline-variant/50 dark:border-dark-outline-variant/50">
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setRoundModalState({ job, round: null })}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-[11px] hover:border-light-primary"
                                    >
                                      <span className="material-symbols-outlined text-[13px]">
                                        event
                                      </span>
                                      <span>Schedule</span>
                                    </button>
                                    {activeRound ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleQuickMarkRoundCleared(job, activeRound)
                                        }
                                        className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-emerald-600 text-white font-label text-[11px] font-medium hover:opacity-90"
                                      >
                                        <span>Clear ✓</span>
                                      </button>
                                    ) : null}
                                  </div>

                                  <select
                                    aria-label={`Stage for ${job.company}`}
                                    value={job.status}
                                    onChange={(e) =>
                                      void handleQuickStatusChange(
                                        job,
                                        e.target.value as JobApplicationStatus,
                                      )
                                    }
                                    className="rounded border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-transparent px-1.5 py-0.5 text-[10px] font-label focus:outline-none max-w-[95px]"
                                  >
                                    {(Object.keys(JOB_STATUS_META) as JobApplicationStatus[]).map(
                                      (k) => (
                                        <option
                                          key={k}
                                          value={k}
                                          className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                        >
                                          {JOB_STATUS_META[k].label}
                                        </option>
                                      ),
                                    )}
                                  </select>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>

              {closedBoardJobs.length > 0 ? (
                <div className="rounded-xl border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface-container-low/60 dark:bg-dark-surface-container/60">
                  <button
                    type="button"
                    onClick={() => setShowClosedInBoard((prev) => !prev)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-label-md font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    <span>Closed / Rejected Applications ({closedBoardJobs.length})</span>
                    <span className="material-symbols-outlined text-[18px]">
                      {showClosedInBoard ? 'expand_less' : 'expand_more'}
                    </span>
                  </button>
                  {showClosedInBoard ? (
                    <div className="p-3 pt-0 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {closedBoardJobs.map((job) => (
                        <div
                          key={job.id}
                          className="rounded-lg border border-light-outline-variant/70 dark:border-dark-outline-variant/70 bg-light-surface-container-lowest dark:bg-dark-surface-container-low px-3 py-2 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="font-title text-title-sm font-medium truncate">
                              {job.company} · {job.role}
                            </div>
                            <div className="font-body text-[11px] text-light-on-surface-variant truncate">
                              {JOB_STATUS_META[job.status].label} • Applied {job.appliedDate}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleQuickStatusChange(job, 'interviewing')}
                              className="px-2 py-1 rounded border border-light-outline-variant text-[11px] font-label hover:border-light-primary"
                            >
                              Reopen
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${job.company}`}
                              onClick={() => void handleDeleteJob(job.id)}
                              className="w-7 h-7 rounded flex items-center justify-center text-light-error hover:bg-light-error-container/40"
                            >
                              <span className="material-symbols-outlined text-[15px]">delete</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : (
            /* Detailed Timeline List View */
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {filterTabs.map((tab) => {
                  const active = filterTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilterTab(tab.id)}
                      className={cn(
                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full font-label text-label-sm border transition-colors',
                        active
                          ? 'bg-light-secondary-container text-light-on-secondary-container border-light-primary/40 dark:bg-dark-secondary-container dark:text-dark-on-secondary-container font-semibold'
                          : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant hover:border-light-primary',
                      )}
                    >
                      <span>{tab.label}</span>
                      <span className="tabular-nums opacity-80">({tab.count})</span>
                    </button>
                  );
                })}
              </div>

              {filteredListJobs.length === 0 ? (
                <div className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-6 text-center font-body text-body-sm text-light-on-surface-variant">
                  No applications match this filter.
                </div>
              ) : (
                filteredListJobs.map((job) => {
                  const statusMeta = JOB_STATUS_META[job.status];
                  const activePendingRound =
                    job.rounds.find(
                      (r) => r.status === 'scheduled' || r.status === 'pending_result',
                    ) ?? null;

                  return (
                    <article
                      key={job.id}
                      className="rounded-xl border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-low p-4 sm:p-5 flex flex-col gap-3 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-title text-title-md font-semibold text-light-on-surface dark:text-dark-on-surface">
                              {job.company}
                            </h2>
                            <span className="text-light-on-surface-variant">—</span>
                            <span className="font-body text-body-md font-medium">
                              {job.role}
                            </span>
                            {job.jobUrl ? (
                              <a
                                href={job.jobUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-0.5 text-[11px] font-label text-light-primary dark:text-dark-primary hover:underline"
                              >
                                <span>Posting</span>
                                <span className="material-symbols-outlined text-[13px]">
                                  open_in_new
                                </span>
                              </a>
                            ) : null}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[12px] font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            <span>Applied {job.appliedDate}</span>
                            {job.workMode ? <span className="capitalize">• {job.workMode}</span> : null}
                            {job.location ? <span>• {job.location}</span> : null}
                            {job.salary ? <span>• {job.salary}</span> : null}
                            {job.resumeId && job.resumeTitle ? (
                              <Link
                                to={`/resume?id=${encodeURIComponent(job.resumeId)}`}
                                className="inline-flex items-center gap-1 text-light-primary dark:text-dark-primary hover:underline"
                              >
                                <span className="material-symbols-outlined text-[13px]">
                                  description
                                </span>
                                <span>{job.resumeTitle}</span>
                              </Link>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            aria-label={`Change status for ${job.company} ${job.role}`}
                            value={job.status}
                            onChange={(e) =>
                              void handleQuickStatusChange(
                                job,
                                e.target.value as JobApplicationStatus,
                              )
                            }
                            className={cn(
                              'rounded-full px-3 py-1 font-label text-label-sm font-medium focus:outline-none cursor-pointer',
                              statusMeta.badgeClass,
                            )}
                          >
                            {(Object.keys(JOB_STATUS_META) as JobApplicationStatus[]).map((key) => (
                              <option
                                key={key}
                                value={key}
                                className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                              >
                                {JOB_STATUS_META[key].label}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            title="Edit job details"
                            aria-label={`Edit ${job.company}`}
                            onClick={() => {
                              setEditingJob(job);
                              setJobModalOpen(true);
                            }}
                            className="w-8 h-8 rounded-lg flex items-center justify-center text-light-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
                          >
                            <span className="material-symbols-outlined text-[17px]">edit</span>
                          </button>

                          {confirmDeleteId === job.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteJob(job.id)}
                                className="px-2 py-1 rounded bg-light-error text-light-on-error text-[11px] font-label"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded bg-light-surface-container text-[11px] font-label"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              title="Delete job application"
                              aria-label={`Delete ${job.company}`}
                              onClick={() => setConfirmDeleteId(job.id)}
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-light-error dark:text-dark-error hover:bg-light-error-container/40"
                            >
                              <span className="material-symbols-outlined text-[17px]">delete</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="rounded-lg bg-light-surface-container-low/80 dark:bg-dark-surface-container/70 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 p-3 flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {job.rounds.map((round, idx) => {
                            const rMeta = ROUND_STATUS_META[round.status];
                            return (
                              <div key={round.id} className="inline-flex items-center gap-2">
                                {idx > 0 ? (
                                  <span
                                    className="material-symbols-outlined text-[15px] text-light-on-surface-variant/60"
                                    aria-hidden="true"
                                  >
                                    arrow_forward
                                  </span>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => setRoundModalState({ job, round })}
                                  title={`Click to edit or update "${round.name}"`}
                                  className={cn(
                                    'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-label text-[12px] transition-opacity hover:opacity-85',
                                    rMeta.chipClass,
                                  )}
                                >
                                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                                    {rMeta.icon}
                                  </span>
                                  <span className="font-medium">{round.name}</span>
                                  {round.status === 'scheduled' && round.scheduledAt ? (
                                    <span className="opacity-85 text-[11px] font-mono">
                                      • {formatScheduledDateTime(round.scheduledAt)}
                                    </span>
                                  ) : null}
                                </button>
                              </div>
                            );
                          })}
                        </div>

                        {renderClearedNextPrompt(job)}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-light-outline-variant/40 dark:border-dark-outline-variant/40">
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              icon="event"
                              onClick={() => setRoundModalState({ job, round: null })}
                            >
                              Schedule Next Round
                            </Button>

                            {activePendingRound ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleQuickMarkRoundCleared(job, activePendingRound)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-label text-label-sm font-medium hover:opacity-90"
                              >
                                <span className="material-symbols-outlined text-[15px]">
                                  check_circle
                                </span>
                                <span>Mark &quot;{activePendingRound.name}&quot; Cleared</span>
                              </button>
                            ) : null}
                          </div>

                          {activePendingRound?.meetingUrl ? (
                            <a
                              href={activePendingRound.meetingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-label-sm font-label text-light-primary dark:text-dark-primary hover:underline"
                            >
                              <span className="material-symbols-outlined text-[15px]">videocam</span>
                              <span>Join Round Link</span>
                            </a>
                          ) : null}
                        </div>
                      </div>

                      {job.notes ? (
                        <p className="font-body text-body-xs text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-pre-line">
                          {job.notes}
                        </p>
                      ) : null}
                    </article>
                  );
                })
              )}
            </div>
          )}
        </main>
      </div>

      <JobFormModal
        open={jobModalOpen}
        editingJob={editingJob}
        resumes={resumes}
        isSubmitting={isCreatingJob || isUpdatingJob}
        onClose={() => {
          setJobModalOpen(false);
          setEditingJob(null);
        }}
        onCreate={handleCreateJob}
        onUpdate={handleUpdateJob}
      />

      <ScheduleRoundModal
        open={Boolean(roundModalState)}
        job={roundModalState?.job ?? null}
        editingRound={roundModalState?.round ?? null}
        isSubmitting={isSchedulingRound || isUpdatingRound}
        onClose={() => setRoundModalState(null)}
        onScheduleRound={handleScheduleRound}
        onUpdateRound={handleUpdateRound}
      />
    </ErrorBoundary>
  );
}
