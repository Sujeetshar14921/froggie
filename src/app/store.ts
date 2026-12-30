import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { useDispatch, useSelector } from 'react-redux';
import atsReducer from '@/features/ats/store/atsSlice';
import authReducer, { signOut } from '@/features/auth/store/authSlice';
import copilotReducer from '@/features/copilot/store/copilotSlice';
import aiReducer from '@/features/studio/store/aiSlice';
import editorUiReducer from '@/features/studio/store/editorUiSlice';
import resumeHistoryReducer from '@/features/studio/store/resumeHistorySlice';
import { registerUnauthorizedHandler } from '@/shared/api/apiClient';
import { baseApi } from '@/shared/api/baseApi';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    editorUi: editorUiReducer,
    resumeHistory: resumeHistoryReducer,
    ats: atsReducer,
    copilot: copilotReducer,
    ai: aiReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: true,
    }).concat(baseApi.middleware),
});

setupListeners(store.dispatch);

registerUnauthorizedHandler(() => {
  store.dispatch(signOut());
  store.dispatch(baseApi.util.resetApiState());
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
