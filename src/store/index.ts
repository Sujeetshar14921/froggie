import { configureStore } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { useDispatch, useSelector } from 'react-redux';
import { registerUnauthorizedHandler } from '../services/apiClient';
import { resumeApi } from './api/resumeApi';
import aiReducer from './slices/aiSlice';
import atsReducer from './slices/atsSlice';
import authReducer, { signOut } from './slices/authSlice';
import editorUiReducer from './slices/editorUiSlice';
import resumeHistoryReducer from './slices/resumeHistorySlice';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    editorUi: editorUiReducer,
    resumeHistory: resumeHistoryReducer,
    ats: atsReducer,
    ai: aiReducer,
    [resumeApi.reducerPath]: resumeApi.reducer,
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: true,
    }).concat(resumeApi.middleware),
});

setupListeners(store.dispatch);

registerUnauthorizedHandler(() => {
  store.dispatch(signOut());
  store.dispatch(resumeApi.util.resetApiState());
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
