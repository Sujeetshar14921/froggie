import type { AtsResultSectionTab } from '@/features/ats/types';
import type { DashboardFilterTab } from '@/features/dashboard/components/DashboardProjectsToolbar';
import type {
  AssistantCountryCode,
  AssistantVoiceGender,
  InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import type { JobsFilterTab, JobsViewMode } from '@/features/jobs/config/jobsConfig';
import type { DocumentKind, ExportFormat } from '@/features/studio/types/resume';

export type FroggiePageCommand =
  | { scope: 'dashboard'; action: 'set_filter_tab'; tab: DashboardFilterTab }
  | { scope: 'dashboard'; action: 'search'; query: string }
  | { scope: 'dashboard'; action: 'create_blank' }
  | { scope: 'dashboard'; action: 'open_resume'; query: string; target?: 'studio' | 'ats' }
  | { scope: 'dashboard'; action: 'duplicate_resume'; query: string }
  | { scope: 'dashboard'; action: 'download_pdf'; query: string }
  | { scope: 'templates'; action: 'set_kind'; kind: DocumentKind }
  | { scope: 'templates'; action: 'create_blank' }
  | { scope: 'templates'; action: 'use_template'; query: string }
  | { scope: 'studio'; action: 'compile' }
  | { scope: 'studio'; action: 'export'; format: ExportFormat }
  | { scope: 'studio'; action: 'open_file'; query: string }
  | { scope: 'studio'; action: 'open_folder'; query: string }
  | { scope: 'ats'; action: 'set_result_tab'; tab: AtsResultSectionTab }
  | { scope: 'ats'; action: 'set_jd'; text: string }
  | { scope: 'ats'; action: 'run_check' }
  | { scope: 'ats'; action: 'recheck' }
  | { scope: 'ats'; action: 'edit_inputs' }
  | { scope: 'ats'; action: 'optimize_all' }
  | { scope: 'ats'; action: 'tailor_copy' }
  | { scope: 'ats'; action: 'generate_cover_letter' }
  | { scope: 'ats'; action: 'save_version' }
  | { scope: 'jobs'; action: 'set_view'; view: JobsViewMode }
  | { scope: 'jobs'; action: 'set_filter'; tab: JobsFilterTab }
  | { scope: 'jobs'; action: 'search'; query: string }
  | { scope: 'jobs'; action: 'open_add_modal' }
  | { scope: 'jobs'; action: 'quick_add'; company: string; role: string }
  | {
      scope: 'interviewer';
      action:
        | 'start'
        | 'finish'
        | 'next_question'
        | 'teach_me'
        | 'toggle_hints'
        | 'repeat_question'
        | 'practice_again'
        | 'enable_camera'
        | 'stop_camera'
        | 'mute'
        | 'unmute';
    }
  | { scope: 'interviewer'; action: 'select_resume'; query: string }
  | { scope: 'settings'; action: 'set_language'; code: InterviewerLangCode }
  | { scope: 'settings'; action: 'set_country'; code: AssistantCountryCode }
  | { scope: 'settings'; action: 'set_gender'; gender: AssistantVoiceGender }
  | { scope: 'settings'; action: 'test_voice' }
  | { scope: 'settings'; action: 'toggle_notifications' }
  | { scope: 'settings'; action: 'sign_out' };

type Scope = FroggiePageCommand['scope'];
type CommandForScope<S extends Scope> = Extract<FroggiePageCommand, { scope: S }>;

const listeners = new Map<Scope, Set<(cmd: FroggiePageCommand) => void>>();
const pendingCommands = new Map<Scope, FroggiePageCommand[]>();

/** Dispatches a command to a mounted page scope, or queues it until that page mounts. */
export function emitPageCommand(cmd: FroggiePageCommand): boolean {
  const subs = listeners.get(cmd.scope);
  if (subs && subs.size > 0) {
    for (const fn of subs) {
      fn(cmd);
    }
    return true;
  }

  const queue = pendingCommands.get(cmd.scope) ?? [];
  queue.push(cmd);
  pendingCommands.set(cmd.scope, queue.slice(-5));
  return false;
}

/** Subscribes a page component to voice commands for its scope and drains any queued commands. */
export function subscribePageCommands<S extends Scope>(
  scope: S,
  handler: (cmd: CommandForScope<S>) => void,
): () => void {
  const set = listeners.get(scope) ?? new Set();
  const wrapped = handler as (cmd: FroggiePageCommand) => void;
  set.add(wrapped);
  listeners.set(scope, set);

  const queued = pendingCommands.get(scope);
  if (queued && queued.length > 0) {
    pendingCommands.delete(scope);
    window.setTimeout(() => {
      for (const item of queued) {
        handler(item as CommandForScope<S>);
      }
    }, 60);
  }

  return () => {
    const active = listeners.get(scope);
    if (!active) return;
    active.delete(wrapped);
    if (active.size === 0) {
      listeners.delete(scope);
    }
  };
}
