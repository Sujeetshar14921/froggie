import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { AiExecutionMode, GroqModelId } from '@/features/studio/types/ai';
import { STORAGE_KEYS } from '@/shared/constants/storageKeys';

const AI_MODEL_STORAGE_KEY = STORAGE_KEYS.aiModel;

function getInitialGroqModel(): GroqModelId {
  try {
    const saved = localStorage.getItem(AI_MODEL_STORAGE_KEY);
    if (
      saved === 'qwen/qwen3.8-27b' ||
      saved === 'openai/gpt-oss-20b' ||
      saved === 'openai/gpt-oss-120b'
    ) {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'qwen/qwen3.8-27b';
}

export interface LastAiFixBanner {
  id: string;
  title: string;
  explanation: string;
  model: GroqModelId;
  mode: AiExecutionMode;
  latencyMs: number;
}

export interface AiState {
  selectedModel: GroqModelId;
  lastLatexFix: LastAiFixBanner | null;
  fixedMistakeIds: string[];
}

const initialState: AiState = {
  selectedModel: getInitialGroqModel(),
  lastLatexFix: null,
  fixedMistakeIds: [],
};

const aiSlice = createSlice({
  name: 'ai',
  initialState,
  reducers: {
    setLastLatexFix(state, action: PayloadAction<LastAiFixBanner | null>) {
      state.lastLatexFix = action.payload;
    },
    markAtsMistakeFixed(state, action: PayloadAction<string>) {
      if (!state.fixedMistakeIds.includes(action.payload)) {
        state.fixedMistakeIds.push(action.payload);
      }
    },
    markManyAtsMistakesFixed(state, action: PayloadAction<string[]>) {
      for (const id of action.payload) {
        if (!state.fixedMistakeIds.includes(id)) {
          state.fixedMistakeIds.push(id);
        }
      }
    },
    resetAtsAiFixes(state) {
      state.fixedMistakeIds = [];
    },
  },
});

export const {
  setLastLatexFix,
  markAtsMistakeFixed,
  markManyAtsMistakesFixed,
  resetAtsAiFixes,
} = aiSlice.actions;

export default aiSlice.reducer;
