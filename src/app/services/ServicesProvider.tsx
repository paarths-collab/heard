import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
import { SelectionController } from "../../accessibility/controller/SelectionController";
import { useSelectionInput } from "../../accessibility/controller/useSelectionInput";
import type { Services } from "../../contracts";
import {
  FakeAIService,
  FakeSpeechService,
  InMemoryConversationStore,
  InMemoryEvaluationRepo,
  InMemoryPhraseRepo,
  InMemoryPreferencesRepo,
  InMemorySelectedResponsesRepo,
  SimpleEventBus,
} from "../../contracts/fakes";

/**
 * Builds the app's services. Each line is a fake until its ticket swaps in
 * the real implementation with a one-line edit.
 */
export function createDefaultServices(): Services {
  return {
    ai: new FakeAIService(),
    speech: new FakeSpeechService(),
    phrases: new InMemoryPhraseRepo(),
    preferences: new InMemoryPreferencesRepo(),
    selectedResponses: new InMemorySelectedResponsesRepo(),
    evaluation: new InMemoryEvaluationRepo(),
    conversation: new InMemoryConversationStore(),
    events: new SimpleEventBus(),
    selection: new SelectionController(),
  };
}

/** Context holding the services; prefer {@link useServices}. `null` outside a provider. */
export const ServicesContext = createContext<Services | null>(null);

/** Props for {@link ServicesProvider}. */
export interface ServicesProviderProps {
  /** Replace some services, for example with mocks in tests. Read once on mount. */
  services?: Partial<Services>;
}

/** Provides every app service to the tree. Needs no Firebase config. */
export function ServicesProvider({
  services,
  children,
}: PropsWithChildren<ServicesProviderProps>) {
  const [value] = useState<Services>(() => ({
    ...createDefaultServices(),
    ...services,
  }));
  useSelectionInput(value);
  return (
    <ServicesContext.Provider value={value}>
      {children}
    </ServicesContext.Provider>
  );
}

/** Returns the services from the nearest {@link ServicesProvider}. */
export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) {
    throw new Error("useServices must be used inside <ServicesProvider>.");
  }
  return services;
}
