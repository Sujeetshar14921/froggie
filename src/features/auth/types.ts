import type {
  AssistantCountryCode,
  AssistantVoiceGender,
  InterviewerLangCode,
} from '@/features/interviewer/constants/interviewLanguages';

export type AuthProviderType = 'email' | 'google';
export type UserRole = 'user' | 'admin';

export interface UserPreferences {
  theme?: 'light' | 'dark';
  emailNotifications?: boolean;
  aiLanguage?: InterviewerLangCode;
  aiVoiceCountry?: AssistantCountryCode;
  aiVoiceGender?: AssistantVoiceGender;
}

export interface UserProfileDetails {
  headline?: string;
  phone?: string;
  location?: string;
  bio?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  websiteUrl?: string;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  provider: AuthProviderType;
  role?: UserRole;
  profile?: UserProfileDetails;
  preferences?: UserPreferences;
}

export interface AuthSessionTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export interface ServerLoginRateLimitStatus {
  isBlocked: boolean;
  failedAttempts: number;
  remainingAttempts: number;
  lockedUntil: string | null;
  remainingMs: number;
  retryAfterSeconds: number;
  requiresTurnstile: boolean;
  turnstileSiteKey?: string;
}

export interface AuthLoginResponse {
  user: AuthUser;
  session: AuthSessionTokens;
}

export interface AuthSignupResponse {
  user: AuthUser;
  session: AuthSessionTokens | null;
  requiresEmailVerification: boolean;
  message?: string;
}

export interface LoginFormValues {
  email: string;
  password: string;
  rememberMe: boolean;
  turnstileToken?: string;
}

export interface SignupFormValues {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

export interface ForgotPasswordEmailValues {
  email: string;
}

export interface ResetPasswordValues {
  newPassword: string;
  confirmPassword: string;
}
