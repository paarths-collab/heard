import {
  createContext,
  useContext,
  useState,
  type PropsWithChildren,
} from "react";
import { SelectionController } from "../../accessibility/controller/SelectionController";
import { useSelectionInput } from "../../accessibility/controller/useSelectionInput";
import type { Services } from "../../contracts";
import { createPhraseRepo } from "../../firebase/phrases";
import { FirebaseConfigNotice } from "../../firebase/FirebaseConfigNotice";
import { BrowserSpeechService } from "../../communication/speech";
import { FirebaseAIService } from "../../ai";
import { InMemoryConversationStore } from "../../contracts/fakes";
import { createStorageServices } from "../../storage";
import { StorageRegistration } from "../../storage/StorageRegistration";
import { ListeningRegistration } from "../../listening";

/**
 * Builds the app's services. Each line is a fake until its ticket swaps in
 * the real implementation with a one-line edit.
 */
export function createDefaultServices(overrides?: Partial<Services>): Services {
  const services: Services = {
    ai: new FirebaseAIService(() => services),
    speech: new BrowserSpeechService(() => services),
    phrases: createPhraseRepo(),
    ...createStorageServices(overrides?.evaluation),
    conversation: new InMemoryConversationStore(),
    selection: new SelectionController(),
    ...overrides,
  };
  return services;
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
  const [value] = useState<Services>(() => createDefaultServices(services));
  useSelectionInput(value);
  return (
    <ServicesContext.Provider value={value}>
      <FirebaseConfigNotice />
      <StorageRegistration
        events={value.events}
        evaluation={value.evaluation}
      />
      <ListeningRegistration services={value} />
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
