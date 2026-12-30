import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { subscribePageCommands, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import { ErrorBoundary } from '@/shared/ui/ErrorBoundary';
import { JobFormModal } from '@/features/jobs/components/JobFormModal';
import { JobKanbanBoard } from '@/features/jobs/components/JobKanbanBoard';
import {
  JobQuickAddBar,
  type QuickAddJobInput,
} from '@/features/jobs/components/JobQuickAddBar';
import { JobScheduleRadar } from '@/features/jobs/components/JobScheduleRadar';
import { JobsEmptyState } from '@/features/jobs/components/JobsEmptyState';
import { JobsPageHeader } from '@/features/jobs/components/JobsPageHeader';
import { JobTimelineList } from '@/features/jobs/components/JobTimelineList';
import type {
  ClearedRoundPromptInfo,
  JobsFilterTab,
  JobsViewMode,
  ScheduledRadarItem,
} from '@/features/jobs/config/jobsConfig';
import { ScheduleRoundModal } from '@/features/jobs/components/ScheduleRoundModal';
import { WorkspaceShell } from '@/shared/layout/WorkspaceShell';
import { DEFAULT_RESUME_ID } from '@/features/studio/constants/initialResume';
import { useAppDispatch } from '@/app/store';
import { useAddJobRoundMutation, useCreateJobMutation, useDeleteJobMutation, useListJobsQuery, useUpdateJobMutation, useUpdateJobRoundMutation } from '@/features/jobs/api/jobsApi';
import { useListResumesQuery } from '@/features/studio/api/studioApi';
import { showToast } from '@/features/studio/store/editorUiSlice';
import {
  JOB_STATUS_META,
  type CreateJobPayload,
  type JobApplication,
  type JobApplicationStatus,
  type JobRoundItem,
  type ScheduleRoundPayload,
  type UpdateRoundPayload,
} from '@/features/jobs/types';

export function JobsPage() {
  const dispatch = useAppDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const quickCompanyRef = useRef<HTMLInputElement>(null);

  const { data: jobsData, isLoading: isLoadingJobs } = useListJobsQuery();
  const { data: resumes = [] } = useListResumesQuery();
  const [createJob, { isLoading: isCreatingJob }] = useCreateJobMutation();
  const [updateJob, { isLoading: isUpdatingJob }] = useUpdateJobMutation();
  const [addJobRound, { isLoading: isSchedulingRound }] = useAddJobRoundMutation();
  const [updateJobRound, { isLoading: isUpdatingRound }] = useUpdateJobRoundMutation();
  const [deleteJob] = useDeleteJobMutation();

  const [viewMode, setViewMode] = useState<JobsViewMode>('board');
  const [filterTab, setFilterTab] = useState<JobsFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [recentlyClearedInfo, setRecentlyClearedInfo] =
    useState<ClearedRoundPromptInfo | null>(null);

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
    const items: ScheduledRadarItem[] = [];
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

  const handleQuickAdd = async ({
    company,
    role,
    resumeId,
    openSchedulerAfter,
  }: QuickAddJobInput): Promise<boolean> => {
    const pickedResume = resumes.find((r) => r.id === resumeId);
    try {
      const res = await createJob({
        company,
        role,
        resumeId: pickedResume?.id ?? null,
        resumeTitle: pickedResume?.title ?? null,
        status: 'applied',
        appliedDate: new Date().toISOString().slice(0, 10),
      }).unwrap();
      dispatch(
        showToast({
          message: `Added ${res.job.company} — ${res.job.role}`,
          variant: 'success',
        }),
      );
      if (openSchedulerAfter) {
        setRoundModalState({ job: res.job, round: null });
      }
      return true;
    } catch (err) {
      dispatch(
        showToast({
          message: err instanceof Error ? err.message : 'Unable to add job.',
          variant: 'error',
        }),
      );
      return false;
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

  const openAddJobModal = () => {
    setEditingJob(null);
    setJobModalOpen(true);
  };

  const jobsCmdRef = useRef<(cmd: Extract<FroggiePageCommand, { scope: 'jobs' }>) => void>(() => {});
  jobsCmdRef.current = (cmd) => {
    if (cmd.action === 'set_view') {
      setViewMode(cmd.view);
    } else if (cmd.action === 'set_filter') {
      setFilterTab(cmd.tab);
    } else if (cmd.action === 'search') {
      setSearchQuery(cmd.query);
    } else if (cmd.action === 'open_add_modal') {
      openAddJobModal();
    } else if (cmd.action === 'quick_add') {
      void handleQuickAdd({
        company: cmd.company,
        role: cmd.role,
        resumeId: resumes[0]?.id ?? '',
        openSchedulerAfter: false,
      });
    }
  };

  useEffect(() => {
    return subscribePageCommands('jobs', (cmd) => jobsCmdRef.current(cmd));
  }, []);

  const openEditJobModal = (job: JobApplication) => {
    setEditingJob(job);
    setJobModalOpen(true);
  };

  const openRoundModal = (job: JobApplication, round: JobRoundItem | null) => {
    setRoundModalState({ job, round });
  };

  const activeResumeId = resumes[0]?.id || DEFAULT_RESUME_ID;

  return (
    <ErrorBoundary variant="page" title="Job Tracker error">
      <WorkspaceShell activeResumeId={activeResumeId}>
        <main className="flex-1 min-w-0 w-full flex flex-col gap-gutter-md">
          <JobsPageHeader
            totalJobs={jobs.length}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            viewMode={viewMode}
            onChangeViewMode={setViewMode}
          />

          <JobQuickAddBar
            companyInputRef={quickCompanyRef}
            resumes={resumes}
            isSubmitting={isCreatingJob}
            onQuickAdd={handleQuickAdd}
            onOpenFullForm={openAddJobModal}
          />

          <JobScheduleRadar
            items={upcomingRounds}
            onMarkRoundCleared={(job, round) => void handleQuickMarkRoundCleared(job, round)}
          />

          {jobs.length === 0 ? (
            <JobsEmptyState
              isLoading={isLoadingJobs}
              onOpenAddModal={openAddJobModal}
              onFocusQuickAdd={() => quickCompanyRef.current?.focus()}
            />
          ) : viewMode === 'board' ? (
            <JobKanbanBoard
              jobs={searchFilteredJobs}
              confirmDeleteId={confirmDeleteId}
              recentlyClearedInfo={recentlyClearedInfo}
              onEditJob={openEditJobModal}
              onRequestDelete={setConfirmDeleteId}
              onConfirmDelete={(jobId) => void handleDeleteJob(jobId)}
              onOpenRoundModal={openRoundModal}
              onMarkRoundCleared={(job, round) => void handleQuickMarkRoundCleared(job, round)}
              onChangeStatus={(job, nextStatus) => void handleQuickStatusChange(job, nextStatus)}
              onDismissClearedPrompt={() => setRecentlyClearedInfo(null)}
            />
          ) : (
            <JobTimelineList
              jobs={searchFilteredJobs}
              allJobsCount={jobs.length}
              summary={summary}
              activeTab={filterTab}
              onChangeTab={setFilterTab}
              confirmDeleteId={confirmDeleteId}
              recentlyClearedInfo={recentlyClearedInfo}
              onEditJob={openEditJobModal}
              onRequestDelete={setConfirmDeleteId}
              onCancelDelete={() => setConfirmDeleteId(null)}
              onConfirmDelete={(jobId) => void handleDeleteJob(jobId)}
              onOpenRoundModal={openRoundModal}
              onMarkRoundCleared={(job, round) => void handleQuickMarkRoundCleared(job, round)}
              onChangeStatus={(job, nextStatus) => void handleQuickStatusChange(job, nextStatus)}
              onDismissClearedPrompt={() => setRecentlyClearedInfo(null)}
            />
          )}
        </main>
      </WorkspaceShell>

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
