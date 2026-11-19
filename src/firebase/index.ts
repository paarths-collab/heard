export {
  appCheckReady,
  firebaseApp,
  firebaseError,
  getFirebase,
} from "./client";
export { FirebaseConfigNotice } from "./FirebaseConfigNotice";
export { createPhraseRepo, FirestorePhraseRepo } from "./phrases";
export { ensureCommunicatorProfile, type Profile } from "./profile";
export { useAuth, usePhrases, useProfile } from "./hooks";
