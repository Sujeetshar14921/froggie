import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import {
  clearStoredAuthBundle,
  readStoredAuthBundle,
  writeStoredAuthBundle,
} from '@/shared/api/apiClient';
import type { AuthSessionTokens, AuthUser } from '@/features/auth/types';

export interface AuthState {
  user: AuthUser | null;
  isAuthenticated: boolean;
  gmailModalOpen: boolean;
  pendingResetEmail: string | null;
}

function loadInitialUser(): AuthUser | null {
  return readStoredAuthBundle()?.user ?? null;
}

const initialUser = loadInitialUser();

const initialState: AuthState = {
  user: initialUser,
  isAuthenticated: Boolean(initialUser),
  gmailModalOpen: false,
  pendingResetEmail: null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthenticatedSession(
      state,
      action: PayloadAction<{
        user: AuthUser;
        session: AuthSessionTokens;
        rememberMe?: boolean;
      }>,
    ) {
      state.user = action.payload.user;
      state.isAuthenticated = true;
      state.gmailModalOpen = false;
      const existingRemember = readStoredAuthBundle()?.rememberMe ?? true;
      writeStoredAuthBundle({
        user: action.payload.user,
        session: action.payload.session,
        rememberMe: action.payload.rememberMe ?? existingRemember,
      });
    },
    setAuthenticatedUser(state, action: PayloadAction<AuthUser>) {
      state.user = action.payload;
      state.isAuthenticated = true;
      state.gmailModalOpen = false;
      const existing = readStoredAuthBundle();
      if (existing) {
        writeStoredAuthBundle({
          ...existing,
          user: action.payload,
        });
      }
    },
    signOut(state) {
      state.user = null;
      state.isAuthenticated = false;
      state.gmailModalOpen = false;
      clearStoredAuthBundle();
    },
    openGmailModal(state) {
      state.gmailModalOpen = true;
    },
    closeGmailModal(state) {
      state.gmailModalOpen = false;
    },
    setPendingResetEmail(state, action: PayloadAction<string | null>) {
      state.pendingResetEmail = action.payload;
    },
  },
});

export const {
  setAuthenticatedSession,
  setAuthenticatedUser,
  signOut,
  openGmailModal,
  closeGmailModal,
  setPendingResetEmail,
} = authSlice.actions;

export default authSlice.reducer;
