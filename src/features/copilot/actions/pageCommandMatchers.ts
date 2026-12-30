import type { AppDispatch } from '@/app/store';
import { setAuthenticatedUser } from '@/features/auth/store/authSlice';
import type { AuthUser } from '@/features/auth/types';
import {
  saveAiLanguageLocally,
  saveAiVoiceCountryLocally,
  saveAiVoiceGenderLocally,
  type AssistantCountryCode,
  type AssistantVoiceGender,
  type InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';
import { showToast } from '@/features/studio/store/editorUiSlice';
import { apiFetchJson } from '@/shared/api/apiClient';
import { emitPageCommand, type FroggiePageCommand } from '@/shared/utils/voiceCommandBus';
import type { NavigateFunction } from 'react-router-dom';
import type { LocalCommandResult } from './localCommandDispatcher';

const LANGUAGE_MATCHES: Array<{ pattern: RegExp; code: InterviewerLangCode; label: string }> = [
  { pattern: /\bhinglish\b/i, code: 'hinglish', label: 'Hinglish' },
  { pattern: /\bhindi\b|हिन्दी/i, code: 'hi-IN', label: 'Hindi' },
  { pattern: /\bspanish|español/i, code: 'es-ES', label: 'Spanish' },
  { pattern: /\bfrench|français/i, code: 'fr-FR', label: 'French' },
  { pattern: /\bgerman|deutsch/i, code: 'de-DE', label: 'German' },
  { pattern: /\btamil\b/i, code: 'ta-IN', label: 'Tamil' },
  { pattern: /\btelugu\b/i, code: 'te-IN', label: 'Telugu' },
  { pattern: /\bbengali|bangla\b/i, code: 'bn-IN', label: 'Bengali' },
  { pattern: /\bmarathi\b/i, code: 'mr-IN', label: 'Marathi' },
  { pattern: /\bjapanese\b/i, code: 'ja-JP', label: 'Japanese' },
  { pattern: /\benglish\b/i, code: 'en-IN', label: 'English' },
];

const COUNTRY_MATCHES: Array<{ pattern: RegExp; code: AssistantCountryCode; label: string }> = [
  { pattern: /\b(uk|united\s*kingdom|britain|british)\b/i, code: 'GB', label: 'United Kingdom' },
  { pattern: /\b(us|usa|united\s*states|america|american)\b/i, code: 'US', label: 'United States' },
  { pattern: /\b(australia|australian|aussie)\b/i, code: 'AU', label: 'Australia' },
  { pattern: /\b(canada|canadian)\b/i, code: 'CA', label: 'Canada' },
  { pattern: /\b(ireland|irish)\b/i, code: 'IE', label: 'Ireland' },
  { pattern: /\b(india|indian)\b/i, code: 'IN', label: 'India' },
  { pattern: /\b(germany|german)\b/i, code: 'DE', label: 'Germany' },
  { pattern: /\b(france|french)\b/i, code: 'FR', label: 'France' },
  { pattern: /\b(spain|spanish)\b/i, code: 'ES', label: 'Spain' },
  { pattern: /\b(japan|japanese)\b/i, code: 'JP', label: 'Japan' },
];

function fireAndSyncPreference(
  dispatch: AppDispatch,
  currentUser: AuthUser | null,
  patch: Partial<{
    aiLanguage: InterviewerLangCode;
    aiVoiceCountry: AssistantCountryCode;
    aiVoiceGender: AssistantVoiceGender;
  }>,
): void {
  if (currentUser) {
    dispatch(
      setAuthenticatedUser({
        ...currentUser,
        preferences: {
          ...currentUser.preferences,
          ...patch,
        },
      }),
    );
  }
  void apiFetchJson<{ user: AuthUser }>('/api/auth/preferences', {
    method: 'PATCH',
    body: patch,
  })
    .then((res) => {
      if (res?.user) dispatch(setAuthenticatedUser(res.user));
    })
    .catch(() => {});
}

export function matchPageFeatureCommand(params: {
  msg: string;
  lower: string;
  currentRoute: string;
  activeDocId?: string;
  user: AuthUser | null;
  dispatch: AppDispatch;
  navigate: NavigateFunction;
}): LocalCommandResult | null {
  const { msg, lower, currentRoute, activeDocId, user, dispatch, navigate } = params;

  const sendToPage = (
    targetRoute: string,
    cmd: FroggiePageCommand,
    reply: string,
  ): LocalCommandResult => {
    if (!currentRoute.startsWith(targetRoute)) {
      navigate(targetRoute);
    }
    emitPageCommand(cmd);
    return {
      reply,
      spokenReply: reply,
      actions: [{ type: 'dispatch_page_command', command: cmd }],
    };
  };

  // --- A. Global Voice, Language, Country Accent & Settings ---
  if (/\b(?:female|girl|woman|ladki)\s*(?:voice|aawaz)\b|\bswitch\s+to\s+female\b/i.test(lower)) {
    saveAiVoiceGenderLocally('female');
    fireAndSyncPreference(dispatch, user, { aiVoiceGender: 'female' });
    emitPageCommand({ scope: 'settings', action: 'set_gender', gender: 'female' });
    dispatch(showToast({ message: 'Assistant voice set to Female', variant: 'success' }));
    return {
      reply: 'Switched Froggie voice to Female!',
      spokenReply: 'Hey! Switched my voice to Female.',
      actions: [],
    };
  }
  if (/\b(?:male|boy|man|ladka|ladke)\s*(?:voice|aawaz)\b|\bswitch\s+to\s+male\b/i.test(lower)) {
    saveAiVoiceGenderLocally('male');
    fireAndSyncPreference(dispatch, user, { aiVoiceGender: 'male' });
    emitPageCommand({ scope: 'settings', action: 'set_gender', gender: 'male' });
    dispatch(showToast({ message: 'Assistant voice set to Male', variant: 'success' }));
    return {
      reply: 'Switched Froggie voice to Male!',
      spokenReply: 'Hey! Switched my voice to Male.',
      actions: [],
    };
  }

  if (/\b(accent|country)\b/i.test(lower) && /\b(set|change|switch|use|karo|lagao|to)\b/i.test(lower)) {
    const matched = COUNTRY_MATCHES.find((c) => c.pattern.test(lower));
    if (matched) {
      saveAiVoiceCountryLocally(matched.code);
      fireAndSyncPreference(dispatch, user, { aiVoiceCountry: matched.code });
      emitPageCommand({ scope: 'settings', action: 'set_country', code: matched.code });
      dispatch(showToast({ message: `Accent switched to ${matched.label}`, variant: 'success' }));
      return {
        reply: `Updated accent country to **${matched.label}**!`,
        spokenReply: `Accent updated to ${matched.label}.`,
        actions: [],
      };
    }
  }

  if (
    /\b(language|bhasha)\b/i.test(lower) &&
    /\b(set|change|switch|use|karo|to)\b/i.test(lower) ||
    /\bspeak\s+in\s+(english|hinglish|hindi|spanish|french|german|japanese|tamil|telugu|bengali|marathi)\b/i.test(
      lower,
    )
  ) {
    const matched = LANGUAGE_MATCHES.find((l) => l.pattern.test(lower));
    if (matched) {
      saveAiLanguageLocally(matched.code);
      fireAndSyncPreference(dispatch, user, { aiLanguage: matched.code });
      emitPageCommand({ scope: 'settings', action: 'set_language', code: matched.code });
      dispatch(showToast({ message: `Language set to ${matched.label}`, variant: 'success' }));
      return {
        reply: `Switched assistant language to **${matched.label}**!`,
        spokenReply: `Switched conversation language to ${matched.label}.`,
        actions: [],
      };
    }
  }

  if (/\btest\s+voice\b|\bvoice\s+sunao\b/i.test(lower)) {
    return {
      reply: 'Testing your active Froggie voice & accent right now!',
      spokenReply: 'Hello there! I am Froggie, your AI assistant speaking cleanly in your selected accent.',
      actions: [],
    };
  }

  if (/\b(sign\s*out|log\s*out)\b/i.test(lower)) {
    return sendToPage('/settings', { scope: 'settings', action: 'sign_out' }, 'Signing you out safely!');
  }

  // --- B. AI Interviewer Live & Lobby Controls ---
  if (
    /\b(start|begin|launch|shuru|take|play)\b.*\b(mock\s*)?interview(er)?\b/i.test(lower) ||
    /\b(mock\s*)?interview\b.*\b(start|begin|shuru|karo|kholo)\b/i.test(lower)
  ) {
    if (currentRoute.startsWith('/interviewer')) {
      emitPageCommand({ scope: 'interviewer', action: 'start' });
    } else {
      const q = new URLSearchParams();
      if (activeDocId) q.set('resumeId', activeDocId);
      q.set('autostart', '1');
      navigate(`/interviewer?${q.toString()}`);
    }
    return {
      reply: 'Starting your AI Mock Interview right now!',
      spokenReply: 'Starting your mock interview right now!',
      actions: [
        {
          type: 'start_interview',
          resumeId: activeDocId,
          route: activeDocId ? `/interviewer?resumeId=${encodeURIComponent(activeDocId)}&autostart=1` : '/interviewer?autostart=1',
        },
      ],
    };
  }

  if (/\b(next\s+question|agla\s+sawal)\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'next_question' }, 'Moving to the next interview question!');
  }
  if (/\b(teach\s+me(\s+answer)?|answer\s+(sikhao|batao)|skip\s+question)\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'teach_me' }, 'Showing coaching answer & explanation!');
  }
  if (/\b(show|hide|toggle)\s+(?:key\s+)?hints?\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'toggle_hints' }, 'Toggled key interview hints!');
  }
  if (/\brepeat\s+(?:the\s+)?question\b|\bphir\s+se\s+bolo\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'repeat_question' }, 'Repeating the current interview question.');
  }
  if (/\b(finish|end|stop)\s+(?:the\s+)?interview\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'finish' }, 'Ending interview & saving transcript to Growth Dashboard!');
  }
  if (/\bpractice\s+again\b|\brestart\s+interview\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'practice_again' }, 'Resetting AI Interviewer for a fresh practice session!');
  }
  if (/\b(enable|start|turn\s+on)\s+camera\b|\bcamera\s+on\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'enable_camera' }, 'Turning on camera!');
  }
  if (/\b(stop|disable|turn\s+off)\s+camera\b|\bcamera\s+off\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'stop_camera' }, 'Turned off camera!');
  }
  if (/\bmute\s+interviewer\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'mute' }, 'Muted AI Interviewer speech.');
  }
  if (/\bunmute\s+interviewer\b/i.test(lower)) {
    return sendToPage('/interviewer', { scope: 'interviewer', action: 'unmute' }, 'Unmuted AI Interviewer speech.');
  }

  // --- C. Job Tracker Automation ---
  if (/\b(timeline|list)\s+view\b|\bswitch\s+to\s+(?:timeline|list)\b/i.test(lower)) {
    return sendToPage('/jobs', { scope: 'jobs', action: 'set_view', view: 'list' }, 'Switched Job Tracker to List view!');
  }
  if (/\b(board|kanban)\s+view\b|\bswitch\s+to\s+(?:board|kanban)\b/i.test(lower)) {
    return sendToPage('/jobs', { scope: 'jobs', action: 'set_view', view: 'board' }, 'Switched Job Tracker to Kanban Board view!');
  }
  if (/\b(?:open\s+)?(?:add|new)\s+job\s+modal\b/i.test(lower)) {
    return sendToPage('/jobs', { scope: 'jobs', action: 'open_add_modal' }, 'Opening Add Job form!');
  }

  const jobFilterMatch = lower.match(
    /\b(?:filter|show)\s+(all|applied|active|in\s*progress|scheduled|offers?|closed|rejected)\s+jobs?\b/i,
  );
  if (jobFilterMatch) {
    const raw = jobFilterMatch[1].toLowerCase().replace(/\s+/g, '');
    const tab =
      raw.startsWith('offer')
        ? 'offers'
        : raw === 'rejected' || raw === 'closed'
          ? 'closed'
          : raw === 'inprogress' || raw === 'active'
            ? 'active'
            : raw === 'scheduled'
              ? 'scheduled'
              : raw === 'applied'
                ? 'applied'
                : 'all';
    return sendToPage('/jobs', { scope: 'jobs', action: 'set_filter', tab }, `Filtering Job Tracker by ${tab}!`);
  }

  const jobSearchMatch = msg.match(/\bsearch\s+jobs?\s+(?:for\s+)?(.+)/i);
  if (jobSearchMatch) {
    const q = jobSearchMatch[1].trim();
    return sendToPage('/jobs', { scope: 'jobs', action: 'search', query: q }, `Searching jobs matching "${q}"!`);
  }

  // Quick Add Job ("Add job Google as Frontend Engineer") when NO round/date/time scheduling phrase is included
  const quickJobMatch = msg.match(
    /^(?:add|log)\s+(?:a\s+)?job\s+(?:at\s+|for\s+)?([a-zA-Z0-9&. -]{2,40}?)\s+(?:as|for|role)\s+([a-zA-Z0-9&. -]{2,60})$/i,
  );
  if (quickJobMatch && !/\b(round|tomorrow|today|at\s+\d|schedule)\b/i.test(lower)) {
    const company = quickJobMatch[1].trim();
    const role = quickJobMatch[2].trim();
    return sendToPage(
      '/jobs',
      { scope: 'jobs', action: 'quick_add', company, role },
      `Adding ${company} (${role}) to your Job Tracker right now!`,
    );
  }

  // --- D. ATS Checker Automation ---
  if (/\b(?:run|start)\s+(?:the\s+)?ats(?:\s+check|\s+scan|\s+analysis)?\b/i.test(lower)) {
    return sendToPage('/ats', { scope: 'ats', action: 'run_check' }, 'Running ATS compatibility check!');
  }
  if (/\brecheck\s+ats\b|\bre-run\s+ats\b/i.test(lower)) {
    return sendToPage('/ats', { scope: 'ats', action: 'recheck' }, 'Re-running ATS scan!');
  }
  if (/\boptimize\s+(?:all|full\s+resume)(?:\s+with\s+ai)?\b/i.test(lower)) {
    return sendToPage('/ats', { scope: 'ats', action: 'optimize_all' }, 'Running full AI ATS optimization on your resume!');
  }
  if (/\btailor\s+(?:my\s+)?resume(?:\s+(?:for|to)\s+jd)?\b/i.test(lower)) {
    return sendToPage('/ats', { scope: 'ats', action: 'tailor_copy' }, 'Creating a JD-tailored resume copy with AI!');
  }
  if (/\bgenerate\s+(?:a\s+)?cover\s+letter\b/i.test(lower)) {
    return sendToPage('/ats', { scope: 'ats', action: 'generate_cover_letter' }, 'Generating AI Cover Letter from your resume & JD!');
  }
  if (/\bsave\s+(?:resume\s+)?version\b/i.test(lower)) {
    return sendToPage('/ats', { scope: 'ats', action: 'save_version' }, 'Saving version snapshot!');
  }
  const atsTabMatch = lower.match(/\b(?:show|open)\s+(?:ats\s+)?(issues|mistakes|suggestions|keywords|sections)\b/i);
  if (atsTabMatch) {
    const rawTab = atsTabMatch[1].toLowerCase();
    const tab =
      rawTab === 'issues' || rawTab === 'mistakes'
        ? 'mistakes'
        : rawTab === 'suggestions'
          ? 'suggestions'
          : rawTab === 'keywords'
            ? 'keywords'
            : 'sections';
    return sendToPage('/ats', { scope: 'ats', action: 'set_result_tab', tab }, `Opened ATS ${tab} tab!`);
  }

  // --- E. Templates Gallery Automation ---
  if (/\b(?:research\s*paper|journal)\s+templates?\b/i.test(lower)) {
    navigate('/templates?kind=research-paper');
    emitPageCommand({ scope: 'templates', action: 'set_kind', kind: 'research-paper' });
    return {
      reply: 'Opened Research Paper Templates!',
      spokenReply: 'Opened Research Paper Templates.',
      actions: [{ type: 'navigate', route: '/templates?kind=research-paper', label: 'Research Paper Templates' }],
    };
  }
  if (/\bbooks?\s+templates?\b/i.test(lower)) {
    navigate('/templates?kind=book');
    emitPageCommand({ scope: 'templates', action: 'set_kind', kind: 'book' });
    return {
      reply: 'Opened Book Templates!',
      spokenReply: 'Opened Book Templates.',
      actions: [{ type: 'navigate', route: '/templates?kind=book', label: 'Book Templates' }],
    };
  }
  if (/\bacademic(?:\s+documents?)?\s+templates?\b/i.test(lower)) {
    navigate('/templates?kind=academic');
    emitPageCommand({ scope: 'templates', action: 'set_kind', kind: 'academic' });
    return {
      reply: 'Opened Academic Document Templates!',
      spokenReply: 'Opened Academic Document Templates.',
      actions: [{ type: 'navigate', route: '/templates?kind=academic', label: 'Academic Document Templates' }],
    };
  }
  if (/\b(?:presentations?|slides?|decks?)\s+templates?\b/i.test(lower)) {
    navigate('/templates?kind=presentation');
    emitPageCommand({ scope: 'templates', action: 'set_kind', kind: 'presentation' });
    return {
      reply: 'Opened Presentation Templates!',
      spokenReply: 'Opened Presentation Templates.',
      actions: [{ type: 'navigate', route: '/templates?kind=presentation', label: 'Presentation Templates' }],
    };
  }
  if (/\bcover\s+letter\s+templates?\b/i.test(lower)) {
    navigate('/templates?kind=cover-letter');
    emitPageCommand({ scope: 'templates', action: 'set_kind', kind: 'cover-letter' });
    return {
      reply: 'Opened Cover Letter Templates!',
      spokenReply: 'Opened Cover Letter Templates.',
      actions: [{ type: 'navigate', route: '/templates?kind=cover-letter', label: 'Cover Letter Templates' }],
    };
  }
  if (/\b(?:certificates?|awards?|diplomas?)\s+templates?\b/i.test(lower)) {
    navigate('/templates?kind=certificate');
    emitPageCommand({ scope: 'templates', action: 'set_kind', kind: 'certificate' });
    return {
      reply: 'Opened Certificate Templates!',
      spokenReply: 'Opened Certificate Templates.',
      actions: [{ type: 'navigate', route: '/templates?kind=certificate', label: 'Certificate Templates' }],
    };
  }
  if (/\bresume\s+templates?\b/i.test(lower)) {
    navigate('/templates?kind=resume');
    emitPageCommand({ scope: 'templates', action: 'set_kind', kind: 'resume' });
    return {
      reply: 'Opened Resume Templates!',
      spokenReply: 'Opened Resume Templates.',
      actions: [{ type: 'navigate', route: '/templates?kind=resume', label: 'Resume Templates' }],
    };
  }

  const useTplMatch = msg.match(/\b(?:use|apply|pick|select|open)\s+(?:the\s+)?([a-zA-Z0-9 -]{2,40}?)\s+template\b/i);
  if (useTplMatch) {
    const query = useTplMatch[1].trim();
    return sendToPage(
      '/templates',
      { scope: 'templates', action: 'use_template', query },
      `Applying "${query}" template and launching LaTeX Studio!`,
    );
  }

  // --- F. Dashboard Project Library Automation ---
  if (
    /\b(create|add|new|open)\s+(?:a\s+)?(?:blank\s+)?(?:document|project|main\.?tex|latex\s+file|resume)\b|\bnew\s+(?:resume|document|project)\s+banao\b/i.test(
      lower,
    )
  ) {
    return sendToPage(
      '/dashboard',
      { scope: 'dashboard', action: 'create_blank' },
      'Creating a blank main.tex project now!',
    );
  }
  if (/\bshow\s+recent\s+(?:resumes?|edits?|projects?)\b/i.test(lower)) {
    return sendToPage('/dashboard?tab=recent', { scope: 'dashboard', action: 'set_filter_tab', tab: 'recent' }, 'Showing Recent Edits!');
  }
  if (/\bshow\s+latex\s+projects?\b/i.test(lower)) {
    return sendToPage('/dashboard?tab=latex', { scope: 'dashboard', action: 'set_filter_tab', tab: 'latex' }, 'Showing LaTeX Projects!');
  }
  if (/\bshow\s+all\s+(?:resumes?|projects?)\b/i.test(lower)) {
    return sendToPage('/dashboard', { scope: 'dashboard', action: 'set_filter_tab', tab: 'all' }, 'Showing All Resumes!');
  }
  const dashSearchMatch = msg.match(/\bsearch\s+(?:my\s+)?resumes?\s+(?:for\s+)?(.+)/i);
  if (dashSearchMatch) {
    const q = dashSearchMatch[1].trim();
    return sendToPage('/dashboard', { scope: 'dashboard', action: 'search', query: q }, `Searching resumes matching "${q}"!`);
  }
  const openNamedResumeMatch = msg.match(
    /\b(?:open|check\s+ats\s+(?:for|on)|duplicate)\s+(?:my\s+)?resume\s+["']?([a-zA-Z0-9_. -]{2,50})["']?/i,
  );
  if (openNamedResumeMatch) {
    const query = openNamedResumeMatch[1].trim();
    if (/^duplicate/i.test(lower)) {
      return sendToPage('/dashboard', { scope: 'dashboard', action: 'duplicate_resume', query }, `Duplicating resume "${query}"!`);
    }
    const target = /ats/i.test(lower) ? 'ats' : 'studio';
    return sendToPage(
      '/dashboard',
      { scope: 'dashboard', action: 'open_resume', query, target },
      `Opening resume "${query}" in ${target === 'ats' ? 'ATS Checker' : 'Studio'}!`,
    );
  }

  return null;
}
