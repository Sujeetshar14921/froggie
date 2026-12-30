import type {
  FixAtsAiRequest,
  FixAtsAiResponse,
  GenerateCoverLetterAiRequest,
  GenerateCoverLetterAiResponse,
  TailorResumeAiRequest,
  TailorResumeAiResponse,
} from '@/features/studio/types/ai';
import type { ResumeDocument } from '@/features/studio/types/resume';
import { apiFetchJson, ApiHttpError, apiUploadFormData } from '@/shared/api/apiClient';
import { baseApi } from '@/shared/api/baseApi';
import type { AtsComparisonResult } from '../types';
import { extractPlainTextFromResume, type UploadedResumeContext } from '../utils/atsMatcher';
import {
  requestAiAtsOptimization,
  requestAiCoverLetter,
  requestAiTailoredResume,
} from './atsAiService';

export interface CheckAtsMatchArgs {
  doc: ResumeDocument;
  jobDescription: string;
  acceptedIds: string[];
  uploadedResume?: UploadedResumeContext | null;
  forceError?: boolean;
}

export interface ParseResumeUploadResult {
  fileName: string;
  fileSizeBytes: number;
  extractedText: string;
  parseWarnings: string[];
}

export const atsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    checkAtsMatch: builder.query<AtsComparisonResult, CheckAtsMatchArgs>({
      async queryFn({ doc, jobDescription, acceptedIds, uploadedResume, forceError }) {
        if (forceError) {
          return {
            error: {
              status: 503,
              message: 'ATS check skipped because an error retry was requested.',
            },
          };
        }

        try {
          const data = await apiFetchJson<AtsComparisonResult>('/api/ats/analyze', {
            method: 'POST',
            body: {
              doc,
              jobDescription,
              acceptedIds,
              uploadedResume: uploadedResume ?? null,
            },
          });
          return { data };
        } catch (err) {
          return {
            error: {
              status: err instanceof ApiHttpError ? err.status : 500,
              message: err instanceof Error ? err.message : 'Unable to analyze ATS compatibility.',
            },
          };
        }
      },
      providesTags: (_res, _err, arg) => [
        {
          type: 'AtsMatch',
          id: `${arg.doc.id}:${arg.uploadedResume?.fileName ?? 'none'}:${arg.acceptedIds.join(',')}:${arg.jobDescription.length}`,
        },
      ],
    }),

    parseResumeUpload: builder.mutation<ParseResumeUploadResult, File>({
      async queryFn(file) {
        const lowerName = file.name.toLowerCase();
        const isSupportedExt =
          lowerName.endsWith('.pdf') ||
          lowerName.endsWith('.docx') ||
          lowerName.endsWith('.tex') ||
          lowerName.endsWith('.txt');

        if (!isSupportedExt) {
          return {
            error: {
              status: 400,
              message: 'Unsupported format. Please upload a .pdf, .docx, .tex, or .txt resume.',
            },
          };
        }

        if (file.size > 5 * 1024 * 1024) {
          return {
            error: {
              status: 413,
              message: 'File exceeds the 5 MB upload limit. Please compress and retry.',
            },
          };
        }

        try {
          const formData = new FormData();
          formData.append('file', file);
          const data = await apiUploadFormData<ParseResumeUploadResult>(
            '/api/ats/parse-upload',
            formData,
          );
          return { data };
        } catch (err) {
          return {
            error: {
              status: err instanceof ApiHttpError ? err.status : 422,
              message:
                err instanceof Error ? err.message : 'Unable to extract text from uploaded file.',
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
  }),
});

export const {
  useCheckAtsMatchQuery,
  useLazyCheckAtsMatchQuery,
  useParseResumeUploadMutation,
  useFixAtsIssueWithAiMutation,
  useTailorResumeWithAiMutation,
  useGenerateCoverLetterWithAiMutation,
} = atsApi;

export { extractPlainTextFromResume };
