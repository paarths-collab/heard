import type { AIService } from "./ai";
import type { HelpAlertService } from "./alerts";
import type { ConversationStore } from "./conversation";
import type { EventBus } from "./events";
import type { PhraseRepo } from "./phrase";
import type { SelectionController } from "./selection";
import type { SpeechService } from "./speech";
import type {
  EvaluationRepo,
  PreferencesRepo,
  SelectedResponsesRepo,
} from "./storage";

/** Every app-wide service, provided to screens by `ServicesProvider`. */
export interface Services {
  /** Firebase AI Logic gateway. */
  ai: AIService;
  /** Speech output. */
  speech: SpeechService;
  /** Approved phrases. */
  phrases: PhraseRepo;
  /** Local preferences. */
  preferences: PreferencesRepo;
  /** Selected reply history. */
  selectedResponses: SelectedResponsesRepo;
  /** Local metrics store. */
  evaluation: EvaluationRepo;
  /** Session conversation memory. */
  conversation: ConversationStore;
  /** Metrics event channel. */
  events: EventBus;
  /** Central selection controller. */
  selection: SelectionController;
  /** Help alerts shared with paired family members. */
  alerts: HelpAlertService;
}
