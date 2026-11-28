"use client";

import dynamic from "next/dynamic";

// The board owns browser-only audio, camera, IndexedDB and Firebase services.
const CommunicationApp = dynamic(() => import("../src/bootstrap"), {
  ssr: false,
  loading: () => <p role="status">Opening your communication board…</p>,
});

export default function Client() {
  return <CommunicationApp />;
}
