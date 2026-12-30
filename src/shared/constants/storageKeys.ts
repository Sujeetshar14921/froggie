export const STORAGE_KEYS = {
  authSession: 'froggie_auth_session_v2',
  legacyAuthSession: 'froggie_auth_session_v1',
  pendingExport: 'froggie_pending_export_v1',
  theme: 'froggie_theme_v1',
  invertPdf: 'froggie_invert_pdf_v1',
  aiModel: 'froggie_groq_model_v1',
  aiLanguage: 'froggie_ai_language_v1',
  aiVoiceCountry: 'froggie_ai_voice_country_v1',
  aiVoiceGender: 'froggie_ai_voice_gender_v1',
  guestDraft: 'froggie_guest_draft_v1',
  copilotPanelSize: 'froggie_copilot_panel_size_v1',
} as const;
