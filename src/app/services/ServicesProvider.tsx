import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type PropsWithChildren,
} from "react";
import { SelectionController } from "../../accessibility/controller/SelectionController";
import { useSelectionInput } from "../../accessibility/controller/useSelectionInput";
import type { Services } from "../../contracts";
import { createPhraseRepo } from "../../firebase/phrases";
import { createHelpAlerts } from "../../firebase/alerts";
import { FirebaseConfigNotice } from "../../firebase/FirebaseConfigNotice";
import { BrowserSpeechService } from "../../communication/speech";
import { FirebaseAIService, type FirebaseAIServiceOptions } from "../../ai";
import { InMemoryConversationStore } from "../../contracts/fakes";
import { createLocalStorage, createStorageServices, type LocalStore } from "../../storage";
import { StorageRegistration } from "../../storage/StorageRegistration";
import { ListeningRegistration, listeningSessionFor } from "../../listening";

export const PhrasePicturesContext = createContext<LocalStore["phrasePictures"] | null>(null);

export const AccountLifetimeContext =
  createContext<FirebaseAIServiceOptions["session"]>(undefined);

/** Every instance owns its conversation, speech, selection, and local repositories. */
export function createDefaultServices(
  overrides?: Partial<Services>,
  store = createLocalStorage(null),
  session?: FirebaseAIServiceOptions["session"],
): Services {
  const services: Services = {
    ai: new FirebaseAIService(() => services, { session }),
    speech: new BrowserSpeechService(() => services),
    phrases: createPhraseRepo(),
    ...createStorageServices(store, overrides?.evaluation),
    conversation: new InMemoryConversationStore(),
    selection: new SelectionController(),
    alerts: createHelpAlerts(),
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
  store?: LocalStore;
  guest?: boolean;
  session?: FirebaseAIServiceOptions["session"];
}

/** Provides every app service to the tree. Needs no Firebase config. */
export function ServicesProvider({
  services,
  store,
  guest = false,
  session,
  children,
}: PropsWithChildren<ServicesProviderProps>) {
  const [local] = useState(() => store ?? createLocalStorage(null));
  const [value] = useState(() => createDefaultServices(services, local, session));
  useLayoutEffect(() => {
    if (!session) return;
    const stop = () => {
      listeningSessionFor(value).stop();
      value.speech.stop();
      value.selection.cancelDwell();
    };
    session.signal.addEventListener("abort", stop);
    return () => session.signal.removeEventListener("abort", stop);
  }, [value, session]);
  useSelectionInput(value);
  return (
    <ServicesContext.Provider value={value}>
      <FirebaseConfigNotice />
      <StorageRegistration
        store={local}
        guest={guest}
        events={value.events}
        evaluation={value.evaluation}
      />
      <ListeningRegistration services={value} />
      <AccountLifetimeContext.Provider value={session}>
        <PhrasePicturesContext.Provider value={local.phrasePictures}>{children}</PhrasePicturesContext.Provider>
      </AccountLifetimeContext.Provider>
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
