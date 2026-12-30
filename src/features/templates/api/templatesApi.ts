import type { ServerTemplateItem } from '@/features/studio/types/resume';
import { baseApi, normalizeApiError } from '@/shared/api/baseApi';
import { fetchServerTemplates } from './templateService';

export const templatesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listServerTemplates: builder.query<ServerTemplateItem[], void>({
      async queryFn() {
        try {
          const data = await fetchServerTemplates();
          return { data };
        } catch (err) {
          return { error: normalizeApiError(err, 'Unable to load templates from server.') };
        }
      },
      providesTags: ['ServerTemplates'],
    }),
  }),
});

export const { useListServerTemplatesQuery } = templatesApi;
