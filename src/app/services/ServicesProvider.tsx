import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
import type { Services } from "../../contracts";
import {
  FakeAIService,
  FakeSelectionController,
  FakeSpeechService,
  InMemoryConversationStore,
  InMemoryPhraseRepo,
} from "../../contracts/fakes";
import { createStorageServices } from "../../storage";
import { StorageRegistration } from "../../storage/StorageRegistration";

/**
 * Builds the app's services. Each line is a fake until its ticket swaps in
 * the real implementation with a one-line edit.
 */
export function createDefaultServices(
  evaluation?: Services["evaluation"],
): Services {
  return {
    ai: new FakeAIService(),
    speech: new FakeSpeechService(),
    phrases: new InMemoryPhraseRepo(),
    ...createStorageServices(evaluation),
    conversation: new InMemoryConversationStore(),
    selection: new FakeSelectionController(),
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
    ...createDefaultServices(services?.evaluation),
    ...services,
  }));
  return (
    <ServicesContext.Provider value={value}>
      <StorageRegistration
        events={value.events}
        evaluation={value.evaluation}
      />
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
