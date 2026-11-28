const publicKeys = [
  "FIREBASE_API_KEY", "FIREBASE_AUTH_DOMAIN", "FIREBASE_PROJECT_ID",
  "FIREBASE_APP_ID", "FIREBASE_MESSAGING_SENDER_ID", "FIREBASE_STORAGE_BUCKET",
  "RECAPTCHA_ENTERPRISE_SITE_KEY", "APPCHECK_DEBUG", "USE_EMULATORS", "CLOUD_MODEL",
];

/** @type {import('next').NextConfig} */
export default {
  output: "export",
  agentRules: false,
  devIndicators: false,
  reactStrictMode: true,
  // Support existing local Firebase configuration during the migration.
  // Only explicitly listed public configuration enters the browser bundle.
  env: Object.fromEntries(publicKeys.map((key) => [
    "NEXT_PUBLIC_" + key,
    process.env["NEXT_PUBLIC_" + key] ?? process.env["VITE_" + key] ?? "",
  ])),
};
