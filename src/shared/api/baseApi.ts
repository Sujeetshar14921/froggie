import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react';

export interface ApiError {
  status: number;
  message: string;
}

export function normalizeApiError(err: unknown, fallback: string): ApiError {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status: unknown }).status) || 500
      : 500;
  return {
    status,
    message: err instanceof Error ? err.message : fallback,
  };
}

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fakeBaseQuery<ApiError>(),
  tagTypes: [
    'Resume',
    'ResumeList',
    'LatexCompile',
    'AtsMatch',
    'ServerTemplates',
    'GrowthAnalytics',
    'Jobs',
  ],
  keepUnusedDataFor: 1800,
  refetchOnMountOrArgChange: false,
  refetchOnFocus: false,
  refetchOnReconnect: false,
  endpoints: () => ({}),
});
