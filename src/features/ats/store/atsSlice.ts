import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type {
  AtsMobileTab,
  AtsPreviewMode,
  AtsResultSectionTab,
  AtsResumeSourceMode,
} from '@/features/ats/types';

export interface AtsState {
  resumeSourceMode: AtsResumeSourceMode;
  mobileTab: AtsMobileTab;
  previewMode: AtsPreviewMode;
  activeResultTab: AtsResultSectionTab;
  selectedResumeId: string;
  uploadedFileName: string | null;
  uploadedFileSizeBytes: number | null;
  uploadedExtractedText: string;
  uploadErrorMessage: string | null;
  jobDescription: string;
  hasActiveAnalysis: boolean;
  isEditingInputs: boolean;
  acceptedSuggestionIds: string[];
  rejectedSuggestionIds: string[];
  baselineScore: number | null;
  showScoreDelta: boolean;
  savedVersionsCount: number;
}

const initialState: AtsState = {
  resumeSourceMode: 'existing',
  mobileTab: 'inputs',
  previewMode: 'parsed',
  activeResultTab: 'mistakes',
  selectedResumeId: '',
  uploadedFileName: null,
  uploadedFileSizeBytes: null,
  uploadedExtractedText: '',
  uploadErrorMessage: null,
  jobDescription: '',
  hasActiveAnalysis: false,
  isEditingInputs: true,
  acceptedSuggestionIds: [],
  rejectedSuggestionIds: [],
  baselineScore: null,
  showScoreDelta: false,
  savedVersionsCount: 1,
};

const atsSlice = createSlice({
  name: 'ats',
  initialState,
  reducers: {
    setResumeSourceMode(state, action: PayloadAction<AtsResumeSourceMode>) {
      state.resumeSourceMode = action.payload;
      state.uploadErrorMessage = null;
    },
    setAtsMobileTab(state, action: PayloadAction<AtsMobileTab>) {
      state.mobileTab = action.payload;
    },
    setAtsPreviewMode(state, action: PayloadAction<AtsPreviewMode>) {
      state.previewMode = action.payload;
    },
    setActiveResultTab(state, action: PayloadAction<AtsResultSectionTab>) {
      state.activeResultTab = action.payload;
    },
    setSelectedResumeId(state, action: PayloadAction<string>) {
      state.selectedResumeId = action.payload;
      state.resumeSourceMode = 'existing';
      state.uploadErrorMessage = null;
    },
    setUploadedResume(
      state,
      action: PayloadAction<{
        fileName: string;
        fileSizeBytes?: number;
        extractedText?: string;
        errorMessage: string | null;
      } | null>,
    ) {
      if (!action.payload) {
        state.uploadedFileName = null;
        state.uploadedFileSizeBytes = null;
        state.uploadedExtractedText = '';
        state.uploadErrorMessage = null;
      } else {
        state.resumeSourceMode = 'upload';
        state.uploadedFileName = action.payload.fileName;
        state.uploadedFileSizeBytes = action.payload.fileSizeBytes ?? null;
        state.uploadedExtractedText = action.payload.extractedText ?? '';
        state.uploadErrorMessage = action.payload.errorMessage;
        if (action.payload.errorMessage) {
          state.hasActiveAnalysis = false;
        }
      }
    },
    setJobDescription(state, action: PayloadAction<string>) {
      state.jobDescription = action.payload;
    },
    setHasActiveAnalysis(state, action: PayloadAction<boolean>) {
      state.hasActiveAnalysis = action.payload;
      if (action.payload) {
        state.isEditingInputs = false;
      } else {
        state.isEditingInputs = true;
      }
    },
    setIsEditingInputs(state, action: PayloadAction<boolean>) {
      state.isEditingInputs = action.payload;
    },
    startFreshAnalysis(state, action: PayloadAction<{ baselineScore?: number | null }>) {
      state.hasActiveAnalysis = true;
      state.isEditingInputs = false;
      state.baselineScore = action.payload.baselineScore ?? null;
      state.showScoreDelta = false;
      state.acceptedSuggestionIds = [];
      state.rejectedSuggestionIds = [];
      state.activeResultTab = 'mistakes';
      state.mobileTab = 'results';
    },
    setBaselineScore(state, action: PayloadAction<number>) {
      if (state.baselineScore === null) {
        state.baselineScore = action.payload;
      }
    },
    acceptSuggestion(state, action: PayloadAction<string>) {
      if (!state.acceptedSuggestionIds.includes(action.payload)) {
        state.acceptedSuggestionIds.push(action.payload);
      }
      state.rejectedSuggestionIds = state.rejectedSuggestionIds.filter(
        (id) => id !== action.payload,
      );
      state.showScoreDelta = true;
    },
    rejectSuggestion(state, action: PayloadAction<string>) {
      if (!state.rejectedSuggestionIds.includes(action.payload)) {
        state.rejectedSuggestionIds.push(action.payload);
      }
    },
    triggerScoreDelta(state) {
      state.showScoreDelta = true;
    },
    incrementSavedVersion(state) {
      state.savedVersionsCount += 1;
    },
    updateUploadedText(state, action: PayloadAction<string>) {
      state.uploadedExtractedText = action.payload;
      state.showScoreDelta = true;
    },
  },
});

export const {
  setResumeSourceMode,
  setAtsMobileTab,
  setAtsPreviewMode,
  setActiveResultTab,
  setSelectedResumeId,
  setUploadedResume,
  setJobDescription,
  setHasActiveAnalysis,
  setIsEditingInputs,
  startFreshAnalysis,
  setBaselineScore,
  acceptSuggestion,
  rejectSuggestion,
  triggerScoreDelta,
  incrementSavedVersion,
  updateUploadedText,
} = atsSlice.actions;

export default atsSlice.reducer;
