import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { signOut } from '@/features/auth/store/authSlice';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';
import type {
  CopilotChatResponse,
  CopilotCitation,
  CopilotMessage,
  CopilotPendingConfirmation,
} from '../types';

export interface CopilotState {
  isOpen: boolean;
  sessionId: string | null;
  messages: CopilotMessage[];
  isThinking: boolean;
  statusMessage: string;
  streamingText: string;
  streamingCitations: CopilotCitation[];
  voiceOutputEnabled: boolean;
  errorMessage: string | null;
}

function getInitialVoiceOutput(): boolean {
  try {
    return localStorage.getItem(`${STORAGE_KEYS.theme}-copilot-tts`) !== 'false';
  } catch {
    return true;
  }
}

const initialState: CopilotState = {
  isOpen: false,
  sessionId: null,
  messages: [],
  isThinking: false,
  statusMessage: '',
  streamingText: '',
  streamingCitations: [],
  voiceOutputEnabled: getInitialVoiceOutput(),
  errorMessage: null,
};

const copilotSlice = createSlice({
  name: 'copilot',
  initialState,
  reducers: {
    setCopilotOpen(state, action: PayloadAction<boolean>) {
      state.isOpen = action.payload;
      if (!action.payload) {
        state.errorMessage = null;
      }
    },
    toggleCopilotOpen(state) {
      state.isOpen = !state.isOpen;
    },
    setVoiceOutputEnabled(state, action: PayloadAction<boolean>) {
      state.voiceOutputEnabled = action.payload;
      try {
        localStorage.setItem(`${STORAGE_KEYS.theme}-copilot-tts`, String(action.payload));
      } catch {
        // Ignore storage error
      }
    },
    setSessionId(state, action: PayloadAction<string | null>) {
      state.sessionId = action.payload;
    },
    startUserTurn(state, action: PayloadAction<string>) {
      state.messages.push({
        id: `local-user-${Date.now()}`,
        role: 'user',
        content: action.payload,
        citations: [],
        clientActions: [],
        createdAt: new Date().toISOString(),
      });
      state.isThinking = true;
      state.statusMessage = 'Understanding your request...';
      state.streamingText = '';
      state.streamingCitations = [];
      state.errorMessage = null;
    },
    setStreamStatus(state, action: PayloadAction<string>) {
      state.statusMessage = action.payload;
    },
    appendStreamDelta(state, action: PayloadAction<string>) {
      state.streamingText += action.payload;
    },
    setStreamCitations(state, action: PayloadAction<CopilotCitation[]>) {
      state.streamingCitations = action.payload;
    },
    completeAssistantTurn(state, action: PayloadAction<CopilotChatResponse>) {
      state.sessionId = action.payload.sessionId;
      state.messages.push({
        id: action.payload.messageId,
        role: 'assistant',
        content: action.payload.reply,
        citations: action.payload.citations,
        clientActions: action.payload.clientActions,
        pendingConfirmations: action.payload.pendingConfirmations,
        toolsUsed: action.payload.toolsUsed,
        createdAt: new Date().toISOString(),
      });
      state.isThinking = false;
      state.statusMessage = '';
      state.streamingText = '';
      state.streamingCitations = [];
      state.errorMessage = null;
    },
    resolvePendingConfirmation(
      state,
      action: PayloadAction<{ messageId: string; confirmationId: string; outcomeText: string }>,
    ) {
      const msg = state.messages.find((m) => m.id === action.payload.messageId);
      if (msg?.pendingConfirmations) {
        msg.pendingConfirmations = msg.pendingConfirmations.filter(
          (c: CopilotPendingConfirmation) => c.confirmationId !== action.payload.confirmationId,
        );
      }
      state.messages.push({
        id: `conf-res-${Date.now()}`,
        role: 'assistant',
        content: action.payload.outcomeText,
        citations: [],
        clientActions: [],
        createdAt: new Date().toISOString(),
      });
    },
    failAssistantTurn(state, action: PayloadAction<string>) {
      state.isThinking = false;
      state.statusMessage = '';
      state.streamingText = '';
      state.errorMessage = action.payload;
    },
    resetCopilotConversation(state) {
      state.sessionId = null;
      state.messages = [];
      state.streamingText = '';
      state.streamingCitations = [];
      state.statusMessage = '';
      state.errorMessage = null;
    },
  },
  extraReducers: (builder) => {
    builder.addCase(signOut, (state) => {
      state.isOpen = false;
      state.sessionId = null;
      state.messages = [];
      state.isThinking = false;
      state.statusMessage = '';
      state.streamingText = '';
      state.streamingCitations = [];
      state.errorMessage = null;
    });
  },
});

export const {
  setCopilotOpen,
  toggleCopilotOpen,
  setVoiceOutputEnabled,
  setSessionId,
  startUserTurn,
  setStreamStatus,
  appendStreamDelta,
  setStreamCitations,
  completeAssistantTurn,
  resolvePendingConfirmation,
  failAssistantTurn,
  resetCopilotConversation,
} = copilotSlice.actions;

export default copilotSlice.reducer;
