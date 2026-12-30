import { baseApi } from '@/shared/api/baseApi';
import type {
  EvaluateInterviewTurnRequest,
  EvaluateInterviewTurnResponse,
  GenerateInterviewRequest,
  PreparedInterviewPlan,
} from '../types';
import {
  evaluateInterviewTurn,
  generateInterviewQuestions,
} from './interviewerService';

export const interviewerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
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
  useGenerateInterviewQuestionsMutation,
  useEvaluateInterviewTurnMutation,
} = interviewerApi;
