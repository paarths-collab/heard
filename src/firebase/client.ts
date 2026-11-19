import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from "firebase/app-check";
import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  connectAuthEmulator,
  initializeAuth,
} from "firebase/auth";
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
} from "firebase/firestore";

function initializeClient(env: ImportMetaEnv) {
  const required = [
    "VITE_FIREBASE_API_KEY",
    "VITE_FIREBASE_AUTH_DOMAIN",
    "VITE_FIREBASE_PROJECT_ID",
    "VITE_FIREBASE_APP_ID",
  ];
  const debug = env.VITE_APPCHECK_DEBUG === "true";
  if (!debug) required.push("VITE_RECAPTCHA_ENTERPRISE_SITE_KEY");
  const missing = required.filter((key) => !env[key]?.trim());
  if (missing.length) {
    throw new Error(
      `Set ${missing.join(", ")} in the Vite environment and restart the app.`,
    );
  }

  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY,
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: env.VITE_FIREBASE_PROJECT_ID,
    appId: env.VITE_FIREBASE_APP_ID,
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  });
  if (debug) {
    // The SDK generates and prints a per-browser token.
    Object.assign(self, { FIREBASE_APPCHECK_DEBUG_TOKEN: true });
  }
  const appCheck = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(
      env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || "debug-only",
    ),
    isTokenAutoRefreshEnabled: true,
  });
  const auth = initializeAuth(app, {
    persistence: browserLocalPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager(),
    }),
  });
  if (env.VITE_USE_EMULATORS === "true") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  return { app, appCheck, auth, db };
}

function startClient() {
  try {
    return { client: initializeClient(import.meta.env), error: null };
  } catch (cause) {
    return {
      client: null,
      error: cause instanceof Error ? cause : new Error(String(cause)),
    };
  }
}

const result = startClient();
export const firebaseError = result.error;
export const firebaseApp: FirebaseApp | null = result.client?.app ?? null;

export function getFirebase() {
  if (!result.client) throw result.error;
  return result.client;
}

/** Resolves after provider installation. Startup never waits for a network token. */
export const appCheckReady: Promise<AppCheck> = Promise.resolve().then(
  () => getFirebase().appCheck,
);
// A configuration error is rendered even when no consumer awaits readiness.
void appCheckReady.catch(() => {});
