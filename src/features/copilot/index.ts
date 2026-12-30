export { FroggieCopilotWidget } from './components/FroggieCopilotWidget';
export { useCopilotVoice } from './hooks/useCopilotVoice';
export {
  default as copilotReducer,
  resetCopilotConversation,
  setCopilotOpen,
  toggleCopilotOpen,
} from './store/copilotSlice';
export type {
  CopilotChatResponse,
  CopilotCitation,
  CopilotClientAction,
  CopilotMessage,
  CopilotPendingConfirmation,
  CopilotUiContext,
} from './types';
