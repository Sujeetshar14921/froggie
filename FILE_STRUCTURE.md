```text
froggie-frontend/
├── public/
│   ├── template-thumbs/
│   │   ├── academic-cv.png
│   │   ├── amber-gold-executive.png
│   │   ├── cl-classic.png
│   │   ├── cl-crimson-tech.png
│   │   ├── cl-emerald-modern.png
│   │   ├── cl-executive-clean.png
│   │   ├── cl-indigo-letterhead.png
│   │   ├── cl-minimal.png
│   │   ├── cl-navy-photo.png
│   │   ├── cl-plum-photo.png
│   │   ├── cl-slate-photo.png
│   │   ├── cl-teal-sidebar.png
│   │   ├── classic.png
│   │   ├── cobalt-sidebar-photo.png
│   │   ├── compact.png
│   │   ├── crimson-engineering.png
│   │   ├── emerald-header.png
│   │   ├── finance-consulting.png
│   │   ├── forest-photo.png
│   │   ├── fresher-clean.png
│   │   ├── indigo-two-col.png
│   │   ├── minimal.png
│   │   ├── navy-executive.png
│   │   ├── ocean-photo-modern.png
│   │   ├── plum-modern.png
│   │   ├── royal-blue-product.png
│   │   ├── slate-photo-clean.png
│   │   ├── teal-sidebar.png
│   │   ├── terracotta-photo-design.png
│   │   └── violet-ai-research.png
│   ├── auth-frog.png
│   ├── cta-frog.png
│   ├── favicon.png
│   ├── froggie-banner.png
│   ├── froggie-logo.svg
│   ├── hero-folder-3d.png
│   ├── heroimage.png
│   ├── og-image.png
│   ├── robots.txt
│   ├── site.webmanifest
│   └── sitemap.xml
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── NotFoundPage.tsx
│   │   ├── router.tsx
│   │   └── store.ts
│   ├── features/
│   │   ├── ats/
│   │   │   ├── api/
│   │   │   │   ├── atsAiService.ts
│   │   │   │   └── atsApi.ts
│   │   │   ├── components/
│   │   │   │   ├── AtsAiOutcomeBanners.tsx
│   │   │   │   ├── AtsInputsPanel.tsx
│   │   │   │   ├── AtsKeywordGrid.tsx
│   │   │   │   ├── AtsMistakesPanel.tsx
│   │   │   │   ├── AtsPreviewPanel.tsx
│   │   │   │   ├── AtsScoreOverview.tsx
│   │   │   │   ├── AtsSectionAuditPanel.tsx
│   │   │   │   └── AtsSuggestionsList.tsx
│   │   │   ├── pages/
│   │   │   │   └── AtsCheckerPage.tsx
│   │   │   ├── store/
│   │   │   │   └── atsSlice.ts
│   │   │   ├── utils/
│   │   │   │   ├── atsCalculator.ts
│   │   │   │   ├── atsMatcher.test.ts
│   │   │   │   └── atsMatcher.ts
│   │   │   ├── index.ts
│   │   │   └── types.ts
│   │   ├── auth/
│   │   │   ├── api/
│   │   │   │   └── authApi.ts
│   │   │   ├── components/
│   │   │   │   ├── AuthCardShell.tsx
│   │   │   │   ├── GmailLoginModal.tsx
│   │   │   │   └── GoogleAuthButton.tsx
│   │   │   ├── pages/
│   │   │   │   ├── AuthCallbackPage.tsx
│   │   │   │   ├── ForgotPasswordPage.tsx
│   │   │   │   ├── LoginPage.tsx
│   │   │   │   └── SignupPage.tsx
│   │   │   ├── store/
│   │   │   │   └── authSlice.ts
│   │   │   ├── utils/
│   │   │   │   └── loginRateLimit.ts
│   │   │   ├── index.ts
│   │   │   └── types.ts
│   │   ├── copilot/
│   │   │   ├── actions/
│   │   │   │   ├── copilotActionExecutor.ts
│   │   │   │   ├── localCommandDispatcher.ts
│   │   │   │   ├── pageCommandMatchers.ts
│   │   │   │   └── studioCommandMatchers.ts
│   │   │   ├── api/
│   │   │   │   └── copilotApi.ts
│   │   │   ├── components/
│   │   │   │   └── FroggieCopilotWidget.tsx
│   │   │   ├── hooks/
│   │   │   │   ├── useCopilotPanelResize.ts
│   │   │   │   └── useCopilotVoice.ts
│   │   │   ├── store/
│   │   │   │   └── copilotSlice.ts
│   │   │   ├── types/
│   │   │   │   └── index.ts
│   │   │   ├── voice/
│   │   │   │   ├── useVoiceCapture.ts
│   │   │   │   └── useVoiceSpeaker.ts
│   │   │   ├── copilot.test.ts
│   │   │   └── index.ts
│   │   ├── dashboard/
│   │   │   ├── api/
│   │   │   │   ├── analyticsApi.ts
│   │   │   │   └── progressAnalyticsService.ts
│   │   │   ├── components/
│   │   │   │   ├── DashboardGrowthPanel.tsx
│   │   │   │   ├── DashboardHeader.tsx
│   │   │   │   ├── DashboardProjectsTable.tsx
│   │   │   │   ├── DashboardProjectsToolbar.tsx
│   │   │   │   ├── DashboardResumeCard.tsx
│   │   │   │   └── DeleteProjectModal.tsx
│   │   │   ├── pages/
│   │   │   │   └── DashboardPage.tsx
│   │   │   └── index.ts
│   │   ├── home/
│   │   │   ├── api/
│   │   │   │   └── feedbackApi.ts
│   │   │   ├── components/
│   │   │   │   ├── HomeArchitectureSection.tsx
│   │   │   │   ├── HomeCapabilityMarquee.tsx
│   │   │   │   ├── HomeCtaSection.tsx
│   │   │   │   ├── HomeFeaturesSection.tsx
│   │   │   │   ├── HomeFeedbackSection.tsx
│   │   │   │   ├── HomeFooter.tsx
│   │   │   │   ├── HomeHeroSection.tsx
│   │   │   │   ├── HomeNavbar.tsx
│   │   │   │   └── HomeWorkflowSection.tsx
│   │   │   ├── constants/
│   │   │   │   └── homeData.ts
│   │   │   ├── pages/
│   │   │   │   └── HomePage.tsx
│   │   │   └── index.ts
│   │   ├── interviewer/
│   │   │   ├── api/
│   │   │   │   ├── interviewerApi.ts
│   │   │   │   └── interviewerService.ts
│   │   │   ├── components/
│   │   │   │   ├── AiAnimatedOrb.tsx
│   │   │   │   ├── InterviewLiveSession.tsx
│   │   │   │   ├── InterviewReadyHero.tsx
│   │   │   │   ├── InterviewSetupLobby.tsx
│   │   │   │   ├── InterviewTranscriptReport.tsx
│   │   │   │   └── ProctorCameraPanel.tsx
│   │   │   ├── constants/
│   │   │   │   └── interviewLanguages.ts
│   │   │   ├── hooks/
│   │   │   │   └── useInterviewerMedia.ts
│   │   │   ├── pages/
│   │   │   │   └── AiInterviewerPage.tsx
│   │   │   ├── index.ts
│   │   │   └── types.ts
│   │   ├── jobs/
│   │   │   ├── api/
│   │   │   │   ├── jobsApi.ts
│   │   │   │   └── jobService.ts
│   │   │   ├── components/
│   │   │   │   ├── JobClearedPromptBanner.tsx
│   │   │   │   ├── JobFormModal.tsx
│   │   │   │   ├── JobKanbanBoard.tsx
│   │   │   │   ├── JobKanbanCard.tsx
│   │   │   │   ├── JobQuickAddBar.tsx
│   │   │   │   ├── JobScheduleRadar.tsx
│   │   │   │   ├── JobsEmptyState.tsx
│   │   │   │   ├── JobsPageHeader.tsx
│   │   │   │   ├── JobTimelineCard.tsx
│   │   │   │   ├── JobTimelineList.tsx
│   │   │   │   ├── QuickDayTimePicker.tsx
│   │   │   │   └── ScheduleRoundModal.tsx
│   │   │   ├── config/
│   │   │   │   └── jobsConfig.ts
│   │   │   ├── pages/
│   │   │   │   └── JobsPage.tsx
│   │   │   ├── index.ts
│   │   │   └── types.ts
│   │   ├── settings/
│   │   │   ├── components/
│   │   │   │   ├── DeleteAccountModal.tsx
│   │   │   │   └── ProfileEditorCard.tsx
│   │   │   ├── pages/
│   │   │   │   └── SettingsPage.tsx
│   │   │   └── index.ts
│   │   ├── studio/
│   │   │   ├── api/
│   │   │   │   ├── latexAiService.ts
│   │   │   │   ├── resumeStorageService.ts
│   │   │   │   └── studioApi.ts
│   │   │   ├── components/
│   │   │   │   ├── AtsScorePopover.tsx
│   │   │   │   ├── DownloadMenu.tsx
│   │   │   │   ├── GuestAuthModal.tsx
│   │   │   │   ├── LatexAiDiagnosticsPanel.tsx
│   │   │   │   ├── LatexEditorPanel.tsx
│   │   │   │   ├── LatexFormatToolbar.tsx
│   │   │   │   ├── LatexLogsPanel.tsx
│   │   │   │   ├── LatexPdfViewer.tsx
│   │   │   │   ├── PreviewPane.tsx
│   │   │   │   ├── ProjectSidebar.tsx
│   │   │   │   ├── SplitDivider.tsx
│   │   │   │   └── TopToolbar.tsx
│   │   │   ├── constants/
│   │   │   │   ├── initialResume.ts
│   │   │   │   └── sections.ts
│   │   │   ├── pages/
│   │   │   │   └── ResumeEditorPage.tsx
│   │   │   ├── store/
│   │   │   │   ├── aiSlice.ts
│   │   │   │   ├── editorUiSlice.ts
│   │   │   │   └── resumeHistorySlice.ts
│   │   │   ├── types/
│   │   │   │   ├── ai.ts
│   │   │   │   └── resume.ts
│   │   │   ├── utils/
│   │   │   │   ├── documentKind.ts
│   │   │   │   ├── exportResume.ts
│   │   │   │   ├── imageUpload.ts
│   │   │   │   ├── latexDiagnostics.ts
│   │   │   │   ├── latexEditorCommands.ts
│   │   │   │   ├── latexGenerator.ts
│   │   │   │   ├── latexProject.test.ts
│   │   │   │   ├── latexProject.ts
│   │   │   │   ├── latexZipParser.ts
│   │   │   │   ├── sectionStatus.ts
│   │   │   │   ├── texLogParser.test.ts
│   │   │   │   └── texLogParser.ts
│   │   │   ├── index.ts
│   │   │   └── types.ts
│   │   └── templates/
│   │       ├── api/
│   │       │   ├── templatesApi.ts
│   │       │   └── templateService.ts
│   │       ├── components/
│   │       │   ├── TemplatesGallery.tsx
│   │       │   └── TemplateThumbnail.tsx
│   │       ├── constants/
│   │       │   └── templates.ts
│   │       ├── pages/
│   │       │   └── TemplatesPage.tsx
│   │       └── index.ts
│   ├── shared/
│   │   ├── api/
│   │   │   ├── apiClient.ts
│   │   │   └── baseApi.ts
│   │   ├── constants/
│   │   │   └── storageKeys.ts
│   │   ├── hooks/
│   │   │   ├── useClickOutside.ts
│   │   │   └── useKeyboardShortcuts.ts
│   │   ├── layout/
│   │   │   ├── AppLayout.tsx
│   │   │   ├── WorkspaceNavbar.tsx
│   │   │   └── WorkspaceShell.tsx
│   │   ├── ui/
│   │   │   ├── AlertBanner.tsx
│   │   │   ├── Badge.tsx
│   │   │   ├── Button.tsx
│   │   │   ├── EmptyState.tsx
│   │   │   ├── ErrorBoundary.tsx
│   │   │   ├── FormField.tsx
│   │   │   ├── FroggieLogo.tsx
│   │   │   ├── FrogMascot.tsx
│   │   │   ├── LoadingOverlay.tsx
│   │   │   ├── ToastBanner.tsx
│   │   │   └── UserAvatar.tsx
│   │   └── utils/
│   │       ├── assistantSpeech.test.ts
│   │       ├── assistantSpeech.ts
│   │       ├── cacheManager.ts
│   │       ├── cn.ts
│   │       ├── seo.test.ts
│   │       ├── seo.ts
│   │       ├── voiceCaptureEngine.test.ts
│   │       ├── voiceCaptureEngine.ts
│   │       ├── voiceCommandBus.test.ts
│   │       └── voiceCommandBus.ts
│   ├── index.css
│   ├── main.tsx
│   └── vite-env.d.ts
├── .env
├── .env.example
├── .gitignore
├── FILE_STRUCTURE.md
├── index.html
├── package-lock.json
├── package.json
├── postcss.config.js
├── README.md
├── tailwind.config.js
├── tsconfig.app.json
├── tsconfig.json
├── tsconfig.node.json
├── vercel.json
└── vite.config.ts
```
