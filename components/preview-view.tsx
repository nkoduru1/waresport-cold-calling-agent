"use client";

import { useEffect } from "react";

export default function PreviewView({ token }: { token: string }) {
  useEffect(() => {
    async function track() {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", track);
      try {
        const key = "waresport-preview-viewer";
        const viewer = localStorage.getItem(key) || crypto.randomUUID();
        localStorage.setItem(key, viewer);
        await fetch("/preview/" + token + "/view", {
          method: "POST", headers: { "X-Waresport-Preview-Viewer": viewer }, keepalive: true,
        });
      } catch {
        // The preview remains readable when browser storage or the network is unavailable.
      }
    }
    document.addEventListener("visibilitychange", track);
    void track();
    return () => document.removeEventListener("visibilitychange", track);
  }, [token]);
  return null;
}
