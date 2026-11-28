"use client";

import { useEffect } from "react";
import { BrowserRouter } from "react-router-dom";
import OfflineApp from "./app/pwa/OfflineApp";
import { AccountSession } from "./firebase/AccountSession";

export default function Bootstrap() {
  useEffect(() => {
    // A previous production worker must not serve old assets over the dev server.
    if (process.env.NODE_ENV === "development" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.getRegistration("/").then((registration) => {
        if (registration?.active?.scriptURL === new URL("/sw.js", location.origin).href) {
          return registration.unregister();
        }
      }).catch(() => {});
    }
  }, []);
  return <BrowserRouter><AccountSession><OfflineApp /></AccountSession></BrowserRouter>;
}
