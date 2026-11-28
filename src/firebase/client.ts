import { publicEnv } from "../config/env";
import { initializeApp, type FirebaseApp } from "firebase/app";
import {
  initializeAppCheck,
  CustomProvider,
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

function initializeClient(env: typeof publicEnv) {
  const required = [
    "NEXT_PUBLIC_FIREBASE_API_KEY",
    "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
    "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
    "NEXT_PUBLIC_FIREBASE_APP_ID",
  ];
  const debug = env.NEXT_PUBLIC_APPCHECK_DEBUG === "true";
  const emulators = env.NEXT_PUBLIC_USE_EMULATORS === "true";
  if (emulators && !env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith("demo-")) {
    throw new Error("Local emulators require a demo- Firebase project ID.");
  }
  if (!debug && !emulators) required.push("NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY");
  const missing = required.filter((key) => !env[key as keyof typeof env]?.trim());
  if (missing.length) {
    throw new Error(
      `Set ${missing.join(", ")} in the app environment and restart the app.`,
    );
  }

  const app = initializeApp({
    apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
    messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  });
  if (debug && !emulators) {
    // The SDK generates and prints a per-browser token.
    Object.assign(self, { FIREBASE_APPCHECK_DEBUG_TOKEN: true });
  }
  const appCheck = initializeAppCheck(app, {
    provider: emulators
      ? new CustomProvider({getToken: async()=>({token:"local-emulator-only",expireTimeMillis:Date.now()+60*60*1000})})
      : new ReCaptchaEnterpriseProvider(env.NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY || "debug-only"),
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
  if (emulators) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  return { app, appCheck, auth, db };
}

function startClient() {
  try {
    return { client: initializeClient(publicEnv), error: null };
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
