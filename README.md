# [PRODUCT_NAME]

A browser-based communication assistant for people who have difficulty speaking or selecting letters.

## Setup

Use Node.js 24.15 or later and npm. Install the dependencies and start the development server.

```sh
npm install
npm run dev
```

Open the local Vite URL. Each screen has a placeholder heading. The scaffold runs without Firebase credentials.

For local Firebase development, copy `.env.example` to `.env.local`, set `VITE_FIREBASE_PROJECT_ID=demo-communication-assistant` and `VITE_USE_EMULATORS=true`. The Firestore emulator requires Java 21 or later. Start Firestore and Auth in a separate terminal.

```sh
npm run emulators
```

## Development

| Command              | Purpose                                            |
| -------------------- | -------------------------------------------------- |
| `npm run dev`        | Start the development server                       |
| `npm run typecheck`  | Check TypeScript                                   |
| `npm run lint`       | Check code and accessibility rules                 |
| `npm test`           | Run the test suite once                            |
| `npm run test:watch` | Rerun tests as files change                        |
| `npm run build`      | Check types and build into `dist/`                 |
| `npm run preview`    | Serve the production build locally                 |
| `npm run emulators`  | Start Firestore on port 8080 and Auth on port 9099 |

The project uses GPL-3.0-or-later. See the [licence](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md).
