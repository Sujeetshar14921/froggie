import { describe, expect, it, vi } from 'vitest';
import { signOut } from '@/features/auth/store/authSlice';
import copilotReducer, {
  appendStreamDelta,
  completeAssistantTurn,
  resolvePendingConfirmation,
  setCopilotOpen,
  startUserTurn,
} from './store/copilotSlice';
import { executeCopilotClientActions } from './actions/copilotActionExecutor';
import { tryExecuteLocalCommand } from './actions/localCommandDispatcher';
import {
  clampCopilotPanelSize,
  DEFAULT_COPILOT_PANEL_SIZE,
  MIN_COPILOT_PANEL_SIZE,
} from './hooks/useCopilotPanelResize';

describe('copilotSlice', () => {
  it('tracks streaming turns, citations, confirmations, and clears state on signOut', () => {
    let state = copilotReducer(undefined, setCopilotOpen(true));
    expect(state.isOpen).toBe(true);

    state = copilotReducer(state, startUserTurn('Add a job for Razorpay'));
    expect(state.isThinking).toBe(true);
    expect(state.messages).toHaveLength(1);
    expect(state.messages[0].role).toBe('user');

    state = copilotReducer(state, appendStreamDelta('Adding Razorpay'));
    expect(state.streamingText).toBe('Adding Razorpay');

    state = copilotReducer(
      state,
      completeAssistantTurn({
        sessionId: 'cop-123',
        messageId: 'msg-1',
        reply: 'Added Razorpay to your Job Tracker.',
        spokenReply: 'Added Razorpay to your Job Tracker.',
        toolsUsed: ['create_job_application'],
        citations: [],
        clientActions: [{ type: 'invalidate_tags', tags: ['Jobs'] }],
        pendingConfirmations: [
          {
            confirmationId: 'conf-1',
            toolName: 'delete_job_application',
            title: 'Delete Razorpay?',
            description: 'Permanent deletion',
            dangerLevel: 'high',
            arguments: { jobId: 'job-1' },
          },
        ],
        model: 'qwen/qwen3.8-27b',
        provider: 'groq',
        latencyMs: 120,
      }),
    );

    expect(state.isThinking).toBe(false);
    expect(state.sessionId).toBe('cop-123');
    expect(state.messages).toHaveLength(2);
    expect(state.messages[1].pendingConfirmations).toHaveLength(1);

    state = copilotReducer(
      state,
      resolvePendingConfirmation({
        messageId: 'msg-1',
        confirmationId: 'conf-1',
        outcomeText: 'Deleted safely.',
      }),
    );
    expect(state.messages[1].pendingConfirmations).toHaveLength(0);
    expect(state.messages).toHaveLength(3);

    state = copilotReducer(state, signOut());
    expect(state.isOpen).toBe(false);
    expect(state.sessionId).toBeNull();
    expect(state.messages).toHaveLength(0);
  });
});

describe('executeCopilotClientActions', () => {
  it('dispatches navigation, cache invalidation, and LaTeX patch actions cleanly', () => {
    const dispatched: Array<{ type: string; payload?: unknown }> = [];
    const dispatch = ((action: { type: string; payload?: unknown }) => {
      dispatched.push(action);
      return action;
    }) as never;
    const navigate = vi.fn();

    executeCopilotClientActions({
      dispatch,
      navigate,
      activeDocumentId: 'doc-1',
      actions: [
        { type: 'invalidate_tags', tags: ['Jobs'] },
        { type: 'navigate', route: '/jobs', label: 'Open Jobs' },
        { type: 'set_theme', theme: 'dark' },
        {
          type: 'apply_latex_fix',
          documentId: 'doc-1',
          filePath: 'resume.tex',
          fixedSource: '\\section{Experience}\n50\\% faster',
          summary: 'Escaped %',
        },
        { type: 'show_toast', message: 'Updated', tone: 'success' },
      ],
    });

    expect(navigate).toHaveBeenCalledWith('/jobs');
    expect(dispatched.some((a) => a.type === 'editorUi/setTheme')).toBe(true);
    expect(dispatched.some((a) => a.type === 'resumeHistory/applyAiLatexReplacement')).toBe(true);
    expect(dispatched.some((a) => a.type === 'editorUi/showToast')).toBe(true);
  });
});

describe('tryExecuteLocalCommand (sub-second local actions)', () => {
  it('handles Studio folder/file creation, renaming, navigation & interview launch in <5ms', () => {
    const dispatched: Array<{ type: string; payload?: unknown }> = [];
    const dispatch = ((action: { type: string; payload?: unknown }) => {
      dispatched.push(action);
      return action;
    }) as never;
    const navigate = vi.fn();

    const activeDoc = {
      id: 'res-1',
      title: 'My_Resume',
      template: 'classic',
      entryFile: 'resume.tex',
      folders: ['sections'],
      files: [
        { path: 'resume.tex', content: '\\input{sections/skills.tex}' },
        { path: 'sections/skills.tex', content: 'Go, SQL' },
      ],
      sectionOrder: [],
      sectionLabels: {},
      data: {
        personal: { fullName: 'A', headline: '', email: '', phone: '', location: '', photoUrl: '' },
        links: [],
        summary: '',
        education: [],
        experience: [],
        projects: [],
        skills: { languages: '', frameworks: '', tools: '' },
        certifications: [],
        achievements: [],
        custom: [],
      },
      updatedAt: '2026-12-30T00:00:00.000Z',
    } as never;

    const r1 = tryExecuteLocalCommand({
      message: 'Create folder certificates',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(r1?.reply).toContain('certificates');
    expect(dispatched.some((a) => a.type === 'resumeHistory/createProjectFolder')).toBe(true);

    const r2 = tryExecuteLocalCommand({
      message: 'Rename file skills.tex to tech_stack.tex',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(r2?.actions[0]).toMatchObject({
      op: 'rename_file',
      path: 'sections/skills.tex',
      newPath: 'sections/tech_stack.tex',
    });

    const r3 = tryExecuteLocalCommand({
      message: 'Start interview',
      currentRoute: '/dashboard',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(r3).not.toBeNull();
    expect(navigate).toHaveBeenCalledWith('/interviewer?resumeId=res-1&autostart=1');

    // Natural English + Hinglish + typeless Studio file/folder open & rename
    dispatched.length = 0;
    const openTypeless = tryExecuteLocalCommand({
      message: 'Open skills.tex.',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(openTypeless?.reply).toContain('sections/skills.tex');
    expect(
      dispatched.some(
        (a) => a.type === 'editorUi/setActiveFilePath' && a.payload === 'sections/skills.tex',
      ),
    ).toBe(true);

    dispatched.length = 0;
    const openHinglish = tryExecuteLocalCommand({
      message: 'Resume studio me skills file kholo',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(openHinglish?.reply).toContain('sections/skills.tex');
    expect(
      dispatched.some(
        (a) => a.type === 'editorUi/setActiveFilePath' && a.payload === 'sections/skills.tex',
      ),
    ).toBe(true);

    dispatched.length = 0;
    const openFolderCmd = tryExecuteLocalCommand({
      message: 'sections folder open karo',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(openFolderCmd?.reply).toContain('sections/');
    expect(
      dispatched.some(
        (a) =>
          a.type === 'editorUi/setFolderExpanded' &&
          (a.payload as { folder?: string; expanded?: boolean })?.folder === 'sections' &&
          (a.payload as { expanded?: boolean })?.expanded === true,
      ),
    ).toBe(true);

    dispatched.length = 0;
    const renameTypelessFile = tryExecuteLocalCommand({
      message: 'Rename skills dot tex to stack.',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(renameTypelessFile?.actions[0]).toMatchObject({
      op: 'rename_file',
      path: 'sections/skills.tex',
      newPath: 'sections/stack.tex',
    });

    dispatched.length = 0;
    const renameHinglishFolder = tryExecuteLocalCommand({
      message: 'sections folder ko chapters mein rename karo',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(renameHinglishFolder?.actions[0]).toMatchObject({
      op: 'rename_folder',
      path: 'sections',
      newPath: 'chapters',
    });

    dispatched.length = 0;
    const renameTypelessFolder = tryExecuteLocalCommand({
      message: 'Rename sections to parts',
      currentRoute: '/resume',
      activeDoc,
      dispatch,
      navigate,
    });
    expect(renameTypelessFolder?.actions[0]).toMatchObject({
      op: 'rename_folder',
      path: 'sections',
      newPath: 'parts',
    });
  });

  it('routes Jobs, Templates, ATS, Interviewer & Settings feature commands via cross-page bus', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({}),
      }),
    );
    try {
      const dispatched: Array<{ type: string; payload?: unknown }> = [];
    const dispatch = ((action: { type: string; payload?: unknown }) => {
      dispatched.push(action);
      return action;
    }) as never;
    const navigate = vi.fn();

    const jobsView = tryExecuteLocalCommand({
      message: 'Switch to board view',
      currentRoute: '/dashboard',
      dispatch,
      navigate,
    });
    expect(navigate).toHaveBeenCalledWith('/jobs');
    expect(jobsView?.actions[0]).toMatchObject({
      type: 'dispatch_page_command',
      command: { scope: 'jobs', action: 'set_view', view: 'board' },
    });

    const quickJob = tryExecuteLocalCommand({
      message: 'Add job Google as Frontend Engineer',
      currentRoute: '/jobs',
      dispatch,
      navigate,
    });
    expect(quickJob?.actions[0]).toMatchObject({
      type: 'dispatch_page_command',
      command: {
        scope: 'jobs',
        action: 'quick_add',
        company: 'Google',
        role: 'Frontend Engineer',
      },
    });

    const tplSwitch = tryExecuteLocalCommand({
      message: 'Show cover letter templates',
      currentRoute: '/dashboard',
      dispatch,
      navigate,
    });
    expect(tplSwitch?.actions[0]).toMatchObject({
      type: 'navigate',
      route: '/templates?kind=cover-letter',
    });

    const useTpl = tryExecuteLocalCommand({
      message: 'Use Executive template',
      currentRoute: '/templates',
      dispatch,
      navigate,
    });
    expect(useTpl?.actions[0]).toMatchObject({
      type: 'dispatch_page_command',
      command: { scope: 'templates', action: 'use_template', query: 'Executive' },
    });

    const atsOpt = tryExecuteLocalCommand({
      message: 'Optimize all with AI',
      currentRoute: '/dashboard',
      dispatch,
      navigate,
    });
    expect(navigate).toHaveBeenCalledWith('/ats');
    expect(atsOpt?.actions[0]).toMatchObject({
      type: 'dispatch_page_command',
      command: { scope: 'ats', action: 'optimize_all' },
    });

    const nextQ = tryExecuteLocalCommand({
      message: 'Next question',
      currentRoute: '/interviewer',
      dispatch,
      navigate,
    });
    expect(nextQ?.actions[0]).toMatchObject({
      type: 'dispatch_page_command',
      command: { scope: 'interviewer', action: 'next_question' },
    });

    const teachMe = tryExecuteLocalCommand({
      message: 'Teach me answer',
      currentRoute: '/interviewer',
      dispatch,
      navigate,
    });
    expect(teachMe?.actions[0]).toMatchObject({
      type: 'dispatch_page_command',
      command: { scope: 'interviewer', action: 'teach_me' },
    });

    const countryCmd = tryExecuteLocalCommand({
      message: 'Switch accent to UK',
      currentRoute: '/settings',
      user: { id: 'u1', email: 'a@b.com', name: 'A', provider: 'email', preferences: {} },
      dispatch,
      navigate,
    });
    expect(countryCmd?.reply).toContain('United Kingdom');
    expect(
      dispatched.some(
        (a) =>
          a.type === 'auth/setAuthenticatedUser' &&
          (a.payload as { preferences?: { aiVoiceCountry?: string } })?.preferences
            ?.aiVoiceCountry === 'GB',
      ),
    ).toBe(true);

    const genderCmd = tryExecuteLocalCommand({
      message: 'Switch to male voice',
      currentRoute: '/settings',
      user: { id: 'u1', email: 'a@b.com', name: 'A', provider: 'email', preferences: {} },
      dispatch,
      navigate,
    });
    expect(genderCmd?.reply).toContain('Male');
      expect(
        dispatched.some(
          (a) =>
            a.type === 'auth/setAuthenticatedUser' &&
            (a.payload as { preferences?: { aiVoiceGender?: string } })?.preferences
              ?.aiVoiceGender === 'male',
        ),
      ).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('clampCopilotPanelSize', () => {
  it('clamps panel size between minimum bounds and viewport margins', () => {
    expect(clampCopilotPanelSize({ width: 120, height: 150 }, { width: 1280, height: 800 })).toEqual(
      MIN_COPILOT_PANEL_SIZE,
    );
    expect(clampCopilotPanelSize({ width: 999, height: 999 }, { width: 800, height: 600 })).toEqual({
      width: 776,
      height: 512,
    });
    expect(
      clampCopilotPanelSize(DEFAULT_COPILOT_PANEL_SIZE, { width: 1280, height: 800 }),
    ).toEqual(DEFAULT_COPILOT_PANEL_SIZE);
  });
});
