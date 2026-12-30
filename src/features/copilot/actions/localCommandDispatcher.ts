import type { AppDispatch } from '@/app/store';
import type { AuthUser } from '@/features/auth/types';
import { setTheme, showToast } from '@/features/studio/store/editorUiSlice';
import type { ResumeDocument } from '@/features/studio/types/resume';
import type { NavigateFunction } from 'react-router-dom';
import type { CopilotClientAction } from '../types';
import { matchPageFeatureCommand } from './pageCommandMatchers';
import { matchStudioCommand } from './studioCommandMatchers';

export interface LocalCommandResult {
  reply: string;
  spokenReply: string;
  actions: CopilotClientAction[];
}

/**
 * Checks whether a spoken/typed string is a direct UI, Studio file/folder,
 * page feature, voice setting, or navigation command runnable locally in <5ms.
 */
export function isInstantCommandCandidate(rawText: string): boolean {
  const clean = rawText.trim().toLowerCase();
  if (!clean || clean.length > 150) return false;
  if (/^(what|how|why|explain|tell me about|kya|kaise)\b/i.test(clean)) return false;
  return (
    /^(?:please\s+)?(?:undo|redo|compile(?:\s+(?:resume|pdf|latex|now|it|karo|do))?|build\s*pdf|refresh\s*preview|zoom\s*in|zoom\s*out|test\s+voice|voice\s+sunao|sign\s*out|log\s*out|next\s+question|agla\s+sawal|teach\s+me|skip\s+question|repeat\s+(?:the\s+)?question|phir\s+se\s+bolo|(?:finish|end|stop|restart)\s+(?:the\s+)?interview|practice\s+again|recheck\s+ats|re-run\s+ats)\b/i.test(
      clean,
    ) ||
    /\b(rename|kholo|khol|chalo|dikhao)\b/i.test(clean) ||
    /\b(?:open|expand|edit|delete|remove|create)\s+(?:karo|kardo|kar\s+do|do)\b/i.test(clean) ||
    /\b(?:file|folder)\b.*\b(?:open|expand|edit|create|add|make|new|delete|remove|banao)\b/i.test(
      clean,
    ) ||
    /\b(?:create|add|make|new|delete|remove|open|expand|edit|export|download|duplicate|save|invert)\b.*\b(?:file|folder|resume|document|title|job|pdf|docx|word|tex|latex|zip|version|preview|color|section|sections|assets?)\b/i.test(
      clean,
    ) ||
    /\.(?:tex|ltx|cls|sty|bib|png|jpe?g|webp|gif|svg)\b/i.test(clean) ||
    /\b(open|edit|expand)\b.*\b(in|me|mein)\s+(?:the\s+)?(?:resume\s+)?studio\b|\b(?:resume\s+)?studio\s+(?:me|mein|m)\b.*\b(open|expand|rename|delete|create|compile|file|folder)\b/i.test(
      clean,
    ) ||
    /\b(dark\s*(?:mode|theme)|light\s*(?:mode|theme)|night\s*mode|day\s*mode|(?:female|girl|woman|ladki|male|boy|man|ladka|ladke)\s*(?:voice|aawaz)|(?:board|kanban|timeline|list)\s*view|(?:enable|start|stop|disable|turn\s+on|turn\s+off)\s+camera|camera\s*(?:on|off)|(?:mute|unmute)\s+interviewer|(?:show|hide|toggle)\s+(?:key\s+)?hints?)\b/i.test(
      clean,
    ) ||
    /\b(start|begin|launch|restart|shuru)\b.*\b(mock\s*)?interview(er)?\b/i.test(clean) ||
    /\b(run|start|recheck|optimize|tailor|generate)\b.*\b(ats|all|full\s+resume|resume|cover\s*letter)\b/i.test(
      clean,
    ) ||
    /\b(use|apply|pick|select|cover\s+letter|resume|research\s*paper|journal|book|academic|presentations?|slides?|decks?|certificates?|awards?|diplomas?)\b.*\btemplates?\b/i.test(clean) ||
    /\b(accent|country|language|bhasha)\b|\bspeak\s+in\s+(?:english|hinglish|hindi|spanish|french|german|japanese|tamil|telugu|bengali|marathi)\b/i.test(
      clean,
    ) ||
    /^(?:please\s+)?(?:open|go\s*to|show|launch|take\s*me\s*to|navigate\s*to|switch\s*to|filter|search|edit|expand|log)\s+.{2,65}$/i.test(
      clean,
    ) ||
    /\b(?:studio|job\s*tracker|jobs|ats|templates?|dashboard|settings?|interviewer|home)\b.*\b(kholo|khol|dikhao|chalo|jao|shuru\s*karo|karo)\b/i.test(
      clean,
    )
  );
}

/**
 * Runs instant local Redux + Router + Page Command Bus actions in <5ms
 * across all 7 Froggie pages, returning null when backend RAG / LLM reasoning is needed.
 */
export function tryExecuteLocalCommand(params: {
  message: string;
  currentRoute: string;
  activeDoc?: ResumeDocument;
  user?: AuthUser | null;
  dispatch: AppDispatch;
  navigate: NavigateFunction;
}): LocalCommandResult | null {
  const msg = params.message.trim();
  const lower = msg.toLowerCase();
  const { currentRoute, activeDoc, user = null, dispatch, navigate } = params;

  if (!isInstantCommandCandidate(msg)) {
    return null;
  }

  // 1. Studio file/folder/compile/export commands
  const studioHit = matchStudioCommand({
    msg,
    lower,
    currentRoute,
    activeDoc,
    dispatch,
    navigate,
  });
  if (studioHit) return studioHit;

  // 2. All Page-Specific Feature Commands (Settings, Interviewer, Jobs, ATS, Templates, Dashboard)
  const pageHit = matchPageFeatureCommand({
    msg,
    lower,
    currentRoute,
    activeDocId: activeDoc?.id,
    user,
    dispatch,
    navigate,
  });
  if (pageHit) return pageHit;

  // 3. Theme Switch
  if (/\b(dark\s*(mode|theme)|night\s*mode)\b/i.test(lower)) {
    dispatch(setTheme('dark'));
    dispatch(showToast({ message: 'Switched to Dark mode', variant: 'success' }));
    return {
      reply: 'Switched Froggie Studio to Dark mode!',
      spokenReply: 'Dark mode on!',
      actions: [{ type: 'set_theme', theme: 'dark' }],
    };
  }
  if (/\b(light\s*(mode|theme)|day\s*mode)\b/i.test(lower)) {
    dispatch(setTheme('light'));
    dispatch(showToast({ message: 'Switched to Light mode', variant: 'success' }));
    return {
      reply: 'Switched Froggie Studio to Light mode!',
      spokenReply: 'Light mode on!',
      actions: [{ type: 'set_theme', theme: 'light' }],
    };
  }

  // 4. Instant Page Navigation
  const navRules: Array<{ match: RegExp; route: string; label: string; reply: string }> = [
    { match: /\b(job\s*tracker|jobs|applications?|pipeline)\b/i, route: '/jobs', label: 'Open Job Tracker', reply: 'Opened Job Tracker!' },
    { match: /\b(studio|latex\s*(studio|editor)|resume\s*editor|editor)\b/i, route: '/resume', label: 'Open LaTeX Studio', reply: 'Opened LaTeX Studio!' },
    { match: /\b(ats(\s*checker)?|jd\s*matcher|score\s*check)\b/i, route: '/ats', label: 'Open ATS Checker', reply: 'Opened ATS Checker!' },
    { match: /\b(templates?|gallery)\b/i, route: '/templates', label: 'Open Templates', reply: 'Opened Templates gallery!' },
    { match: /\b(interviewer|ai\s*interview)\b/i, route: '/interviewer', label: 'Open AI Interviewer', reply: 'Opened AI Interviewer!' },
    { match: /\b(settings?|preferences?|profile|voice\s*settings?)\b/i, route: '/settings', label: 'Open Settings', reply: 'Opened Settings!' },
    { match: /\b(dashboard)\b/i, route: '/dashboard', label: 'Open Dashboard', reply: 'Opened Dashboard!' },
    { match: /\bhome\b/i, route: '/', label: 'Open Home', reply: 'Opened Home page!' },
  ];

  for (const rule of navRules) {
    if (rule.match.test(lower)) {
      navigate(rule.route);
      return {
        reply: rule.reply,
        spokenReply: rule.reply,
        actions: [{ type: 'navigate', route: rule.route, label: rule.label }],
      };
    }
  }

  return null;
}
