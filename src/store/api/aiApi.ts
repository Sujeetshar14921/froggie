import {
  requestAiAtsOptimization,
  requestAiCoverLetter,
  requestAiLatexFix,
  requestAiTailoredResume,
} from '../../services/aiService';
import {
  evaluateInterviewTurn,
  generateInterviewQuestions,
} from '../../services/interviewerService';
import type {
  FixAtsAiRequest,
  FixAtsAiResponse,
  FixLatexAiRequest,
  FixLatexAiResponse,
  GenerateCoverLetterAiRequest,
  GenerateCoverLetterAiResponse,
  TailorResumeAiRequest,
  TailorResumeAiResponse,
} from '../../types/ai';
import type {
  EvaluateInterviewTurnRequest,
  EvaluateInterviewTurnResponse,
  GenerateInterviewRequest,
  PreparedInterviewPlan,
} from '../../types/interviewer';
import { resumeApi } from './resumeApi';

/**
 * RTK Query AI endpoints backed by `aiService` and `interviewerService`
 * (Groq backend proxy when `VITE_AI_API_BASE_URL` is configured, with seamless preview fallback).
 */
export const aiApi = resumeApi.injectEndpoints({
  endpoints: (builder) => ({
    fixLatexWithAi: builder.mutation<FixLatexAiResponse, FixLatexAiRequest>({
      async queryFn(payload) {
        try {
          const data = await requestAiLatexFix(payload);
          return { data };
        } catch (err) {
          return {
            error: {
              status: 502,
              message: err instanceof Error ? err.message : 'Unable to fix LaTeX with AI.',
            },
          };
        }
      },
    }),

    fixAtsIssueWithAi: builder.mutation<FixAtsAiResponse, FixAtsAiRequest>({
      async queryFn(payload) {
        try {
          const data = await requestAiAtsOptimization(payload);
          return { data };
        } catch (err) {
          return {
            error: {
              status: 502,
              message: err instanceof Error ? err.message : 'Unable to optimize resume with AI.',
            },
          };
        }
      },
      invalidatesTags: ['AtsMatch'],
    }),

    tailorResumeWithAi: builder.mutation<TailorResumeAiResponse, TailorResumeAiRequest>({
      async queryFn(payload) {
        try {
          const data = await requestAiTailoredResume(payload);
          return { data };
        } catch (err) {
          return {
            error: {
              status: 502,
              message: err instanceof Error ? err.message : 'Unable to tailor resume for job description.',
            },
          };
        }
      },
      invalidatesTags: ['ResumeList'],
    }),

    generateCoverLetterWithAi: builder.mutation<
      GenerateCoverLetterAiResponse,
      GenerateCoverLetterAiRequest
    >({
      async queryFn(payload) {
        try {
          const data = await requestAiCoverLetter(payload);
          return { data };
        } catch (err) {
          return {
            error: {
              status: 502,
              message: err instanceof Error ? err.message : 'Unable to generate AI cover letter.',
            },
          };
        }
      },
    }),

    generateInterviewQuestions: builder.mutation<PreparedInterviewPlan, GenerateInterviewRequest>({
      async queryFn(payload) {
        try {
          const data = await generateInterviewQuestions(payload);
          return { data };
        } catch (err) {
          return {
            error: {
              status: 502,
              message: err instanceof Error ? err.message : 'Unable to prepare interview questions.',
            },
          };
        }
      },
    }),

    evaluateInterviewTurn: builder.mutation<
      EvaluateInterviewTurnResponse,
      EvaluateInterviewTurnRequest
    >({
      async queryFn(payload) {
        try {
          const data = await evaluateInterviewTurn(payload);
          return { data };
        } catch (err) {
          return {
            error: {
              status: 502,
              message: err instanceof Error ? err.message : 'Unable to evaluate interview answer.',
            },
          };
        }
      },
    }),
  }),
});

export const {
  useFixLatexWithAiMutation,
  useFixAtsIssueWithAiMutation,
  useTailorResumeWithAiMutation,
  useGenerateCoverLetterWithAiMutation,
  useGenerateInterviewQuestionsMutation,
  useEvaluateInterviewTurnMutation,
} = aiApi;
