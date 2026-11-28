import { afterEach, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => ({
  app: vi.fn(() => ({})),
  appCheck: vi.fn(() => ({})),
  provider: vi.fn(class {}),
  localProvider: vi.fn(class {}),
  auth: vi.fn(() => ({})),
  db: vi.fn(() => ({})),
  authEmulator: vi.fn(),
  dbEmulator: vi.fn(),
  cache: vi.fn(() => "persistent"),
  tabs: vi.fn(() => "multi-tab"),
}));
vi.mock("firebase/app", () => ({ initializeApp: calls.app }));
vi.mock("firebase/app-check", () => ({
  initializeAppCheck: calls.appCheck,
  ReCaptchaEnterpriseProvider: calls.provider,
  CustomProvider: calls.localProvider,
}));
vi.mock("firebase/auth", () => ({
  browserLocalPersistence: "local",
  browserPopupRedirectResolver: "popup",
  initializeAuth: calls.auth,
  connectAuthEmulator: calls.authEmulator,
}));
vi.mock("firebase/firestore", () => ({
  initializeFirestore: calls.db,
  connectFirestoreEmulator: calls.dbEmulator,
  persistentLocalCache: calls.cache,
  persistentMultipleTabManager: calls.tabs,
}));

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  Reflect.deleteProperty(self, "FIREBASE_APPCHECK_DEBUG_TOKEN");
});

function configure() {
  for (const key of ["API_KEY", "APP_ID", "AUTH_DOMAIN", "PROJECT_ID"])
    vi.stubEnv(`NEXT_PUBLIC_FIREBASE_${key}`, "test");
}

it("reports missing variables and makes no Firebase calls", async () => {
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_API_KEY", "");
  const { appCheckReady, firebaseApp, firebaseError } =
    await import("../client");
  expect(firebaseApp).toBeNull();
  expect(firebaseError?.message).toContain("NEXT_PUBLIC_FIREBASE_API_KEY");
  await expect(appCheckReady).rejects.toBe(firebaseError);
  expect(calls.app).not.toHaveBeenCalled();
});

it("installs App Check before Auth and multi-tab Firestore, then attaches emulators", async () => {
  configure();
  vi.stubEnv("NEXT_PUBLIC_APPCHECK_DEBUG", "true");
  vi.stubEnv("NEXT_PUBLIC_USE_EMULATORS", "true");
  vi.stubEnv("NEXT_PUBLIC_FIREBASE_PROJECT_ID", "demo-client-test");
  const { getFirebase, firebaseApp, appCheckReady } = await import("../client");
  const { appCheck, auth, db } = getFirebase();
  expect(await appCheckReady).toBe(appCheck);
  expect(self).not.toHaveProperty("FIREBASE_APPCHECK_DEBUG_TOKEN");
  expect(calls.localProvider).toHaveBeenCalledOnce();
  expect(calls.provider).not.toHaveBeenCalled();
  expect(calls.app).toHaveBeenCalledBefore(calls.appCheck);
  expect(calls.appCheck).toHaveBeenCalledBefore(calls.auth);
  expect(calls.appCheck).toHaveBeenCalledBefore(calls.db);
  expect(calls.auth).toHaveBeenCalledWith(firebaseApp, {
    persistence: "local",
    popupRedirectResolver: "popup",
  });
  expect(calls.cache).toHaveBeenCalledWith({ tabManager: "multi-tab" });
  expect(calls.db).toHaveBeenCalledWith(firebaseApp, {
    localCache: "persistent",
  });
  expect(calls.authEmulator).toHaveBeenCalledWith(
    auth,
    "http://127.0.0.1:9099",
  );
  expect(calls.dbEmulator).toHaveBeenCalledWith(db, "127.0.0.1", 8080);
});

it("uses the configured Enterprise provider outside debug mode", async () => {
  configure();
  vi.stubEnv("NEXT_PUBLIC_APPCHECK_DEBUG", "false");
  vi.stubEnv("NEXT_PUBLIC_USE_EMULATORS", "false");
  vi.stubEnv("NEXT_PUBLIC_RECAPTCHA_ENTERPRISE_SITE_KEY", "fixture");
  const { appCheckReady } = await import("../client");
  await appCheckReady;
  expect(calls.provider).toHaveBeenCalledWith("fixture");
  expect(self).not.toHaveProperty("FIREBASE_APPCHECK_DEBUG_TOKEN");
  expect(calls.authEmulator).not.toHaveBeenCalled();
  expect(calls.dbEmulator).not.toHaveBeenCalled();
});

 it("rejects an emulator shortcut for a non-demo project before initializing Firebase", async()=>{
  configure(); vi.stubEnv("NEXT_PUBLIC_USE_EMULATORS","true");
  const {firebaseError}=await import("../client");
  expect(firebaseError?.message).toContain("demo-");
  expect(calls.app).not.toHaveBeenCalled();
});
