import type { FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import type { ResumeDocument } from '@/features/studio/types/resume';

export interface CopilotUiContext {
  currentRoute?: string;
  activeDocumentId?: string;
  activeDocumentTitle?: string;
  activeDocumentKind?: string;
  activeFilePath?: string;
  activeCompileError?: string | null;
  activeJobDescriptionPreview?: string;
  activeAtsScore?: number | null;
  aiLanguage?: string;
  aiVoiceCountry?: string;
  aiVoiceGender?: 'female' | 'male';
}

export type CopilotClientAction =
  | {
      type: 'navigate';
      route: string;
      label: string;
    }
  | {
      type: 'invalidate_tags';
      tags: Array<
        | 'Resume'
        | 'ResumeList'
        | 'LatexCompile'
        | 'AtsMatch'
        | 'ServerTemplates'
        | 'GrowthAnalytics'
        | 'Jobs'
      >;
    }
  | {
      type: 'open_document';
      documentId: string;
      route: string;
      title?: string;
    }
  | {
      type: 'hydrate_document';
      document: ResumeDocument;
    }
  | {
      type: 'apply_latex_fix';
      documentId?: string;
      filePath: string;
      fixedSource: string;
      summary: string;
    }
  | {
      type: 'start_interview';
      resumeId?: string;
      resumeTitle?: string;
      targetRole?: string;
      route: string;
    }
  | {
      type: 'set_theme';
      theme: 'light' | 'dark';
    }
  | {
      type: 'dispatch_page_command';
      command: FroggiePageCommand;
    }
  | {
      type: 'studio_compile';
      documentId?: string;
    }
  | {
      type: 'studio_file_op';
      op:
        | 'create_file'
        | 'create_folder'
        | 'rename_file'
        | 'rename_folder'
        | 'delete_file'
        | 'delete_folder'
        | 'rename_title';
      path?: string;
      newPath?: string;
      content?: string;
      includeInMain?: boolean;
    }
  | {
      type: 'show_toast';
      message: string;
      tone?: 'success' | 'info' | 'warning';
    };

export interface CopilotPendingConfirmation {
  confirmationId: string;
  toolName: 'delete_job_application' | 'delete_document' | string;
  title: string;
  description: string;
  dangerLevel: 'medium' | 'high';
  arguments: Record<string, unknown>;
}

export interface CopilotCitation {
  id: string;
  scope: 'user' | 'knowledge';
  sourceType: string;
  sourceId: string;
  title: string;
  snippet: string;
  score?: number;
}

export interface CopilotChatResponse {
  sessionId: string;
  messageId: string;
  reply: string;
  spokenReply: string;
  toolsUsed: string[];
  citations: CopilotCitation[];
  clientActions: CopilotClientAction[];
  pendingConfirmations: CopilotPendingConfirmation[];
  model: string;
  provider: string;
  latencyMs: number;
}

export interface CopilotMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations: CopilotCitation[];
  clientActions: CopilotClientAction[];
  pendingConfirmations?: CopilotPendingConfirmation[];
  toolsUsed?: string[];
  createdAt: string;
}

export interface CopilotSessionSummary {
  id: string;
  title: string;
  lastRoute?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CopilotStreamEvent =
  | { type: 'session'; sessionId: string }
  | { type: 'status'; message: string }
  | { type: 'tool'; toolName: string; phase: 'start' | 'done' }
  | { type: 'citation'; citations: CopilotCitation[] }
  | { type: 'delta'; text: string }
  | { type: 'done'; response: CopilotChatResponse }
  | { type: 'error'; message: string };

export interface VoiceTranscriptionResponse {
  text: string;
  language: string;
  durationSec: number;
  model: string;
  latencyMs: number;
}
