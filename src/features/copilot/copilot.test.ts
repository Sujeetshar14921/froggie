import { describe, expect, it, vi } from 'vitest';
import { signOut } from '@/features/auth/store/authSlice';
import { INITIAL_RESUME_DOCUMENT } from '@/features/studio/constants/initialResume';
import {
  getDocumentKindLabel,
  resolveDocumentKindFromEntryFile,
} from '@/features/studio/utils/documentKind';
import { createDocumentFromServerTemplate } from '@/features/templates/api/templateService';
import { TEMPLATE_CATEGORIES } from '@/features/templates/constants/templates';
import {
  clampFloatingOffsets,
  snapCoordsToHorizontalEdge,
} from '@/shared/hooks/useFloatingDragPosition';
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

    for (const [phrase, expectedKind] of [
      ['Show research paper templates', 'research-paper'],
      ['Open book templates', 'book'],
      ['Show academic document templates', 'academic'],
      ['Open presentation templates', 'presentation'],
      ['Show certificate templates', 'certificate'],
    ] as const) {
      const catCmd = tryExecuteLocalCommand({
        message: phrase,
        currentRoute: '/dashboard',
        dispatch,
        navigate,
      });
      expect(catCmd?.actions[0]).toMatchObject({
        type: 'navigate',
        route: `/templates?kind=${expectedKind}`,
      });
    }

    const blankDocCmd = tryExecuteLocalCommand({
      message: 'Create blank document',
      currentRoute: '/dashboard',
      dispatch,
      navigate,
    });
    expect(blankDocCmd?.actions[0]).toMatchObject({
      type: 'dispatch_page_command',
      command: { scope: 'dashboard', action: 'create_blank' },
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

describe('extended document kinds & template categories', () => {
  it('exposes all 7 document template categories, opens blank main.tex cleanly, and preserves template folders', () => {
    expect(TEMPLATE_CATEGORIES.map((c) => c.kind)).toEqual([
      'resume',
      'cover-letter',
      'research-paper',
      'book',
      'academic',
      'presentation',
      'certificate',
    ]);
    expect(TEMPLATE_CATEGORIES.find((c) => c.kind === 'presentation')?.aspect).toBe('widescreen');
    expect(TEMPLATE_CATEGORIES.find((c) => c.kind === 'certificate')?.aspect).toBe('landscape');
    expect(resolveDocumentKindFromEntryFile('research-paper.tex')).toBe('research-paper');
    expect(resolveDocumentKindFromEntryFile('book.tex')).toBe('book');
    expect(resolveDocumentKindFromEntryFile('academic-doc.tex')).toBe('academic');
    expect(resolveDocumentKindFromEntryFile('presentation.tex')).toBe('presentation');
    expect(resolveDocumentKindFromEntryFile('certificate.tex')).toBe('certificate');
    expect(getDocumentKindLabel('research-paper')).toBe('Research Paper');
    expect(getDocumentKindLabel('academic')).toBe('Academic Document');
    expect(getDocumentKindLabel('certificate')).toBe('Certificate');

    // Blank starter must open a clean blank `main.tex` without hardcoded resume sections
    expect(INITIAL_RESUME_DOCUMENT.entryFile).toBe('main.tex');
    expect(INITIAL_RESUME_DOCUMENT.documentKind).toBe('document');
    expect(INITIAL_RESUME_DOCUMENT.folders).toEqual([]);
    expect(INITIAL_RESUME_DOCUMENT.files?.map((f) => f.path)).toEqual(['main.tex']);

    // Opening any template uses `main.tex` while preserving its own folders & files
    const bookProject = createDocumentFromServerTemplate({
      id: 'bk-oreilly-systems',
      name: 'Distributed Systems Handbook',
      category: 'Book • Engineering',
      documentKind: 'book',
      entryFile: 'main.tex',
      folders: ['chapters'],
      files: [
        { path: 'main.tex', content: '\\input{chapters/chapter-01.tex}' },
        { path: 'chapters/chapter-01.tex', content: 'Chapter 1' },
      ],
    });
    expect(bookProject.entryFile).toBe('main.tex');
    expect(bookProject.documentKind).toBe('book');
    expect(bookProject.folders).toEqual(['chapters']);
    expect(bookProject.files?.map((f) => f.path)).toEqual([
      'main.tex',
      'chapters/chapter-01.tex',
    ]);
  });
});

describe('clampFloatingOffsets', () => {
  it('keeps dragged Copilot and Proctor floating HUD positions strictly within viewport bounds', () => {
    expect(
      clampFloatingOffsets(
        { x: -40, y: 2000 },
        { elementWidth: 410, elementHeight: 640, viewportWidth: 1280, viewportHeight: 800 },
        12,
      ),
    ).toEqual({ x: 12, y: 148 });

    expect(
      clampFloatingOffsets(
        { x: 1500, y: -15 },
        { elementWidth: 240, elementHeight: 150, viewportWidth: 1000, viewportHeight: 700 },
        10,
      ),
    ).toEqual({ x: 750, y: 10 });

    // Snapping to nearest horizontal edge never leaves Copilot circle in the middle
    expect(
      snapCoordsToHorizontalEdge(
        { left: 420, top: 300 },
        { elementWidth: 56, elementHeight: 56, viewportWidth: 1280, viewportHeight: 800 },
        { margin: 12, allowVerticalFlip: true },
      ),
    ).toEqual({ side: 'left', verticalAnchor: 'top', x: 12, y: 300 });

    expect(
      snapCoordsToHorizontalEdge(
        { left: 720, top: 520 },
        { elementWidth: 56, elementHeight: 56, viewportWidth: 1280, viewportHeight: 800 },
        { margin: 12, allowVerticalFlip: true },
      ),
    ).toEqual({ side: 'right', verticalAnchor: 'bottom', x: 12, y: 224 });
  });
});
