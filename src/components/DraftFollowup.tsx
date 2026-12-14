"use client";

import { useRef, useState } from "react";
import type { PurchaseOrder } from "../logic/types";

type Status = "idle" | "loading" | "ready" | "unavailable";

interface Props {
  po: PurchaseOrder;
  currentVersion: number;
}

const CLIENT_TIMEOUT_MS = 20_000;

export default function DraftFollowup({ po, currentVersion }: Props) {
  const [status, setStatus] = useState<Status>("idle");
  const [note, setNote] = useState("");
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  const requestId = useRef(0);

  async function draft() {
    const id = ++requestId.current;
    setStatus("loading");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);
    try {
      const res = await fetch("/api/draft-followup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ po }),
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as { note?: string };
      if (!data.note) throw new Error("empty");
      if (id !== requestId.current) return;
      setNote(data.note);
      setDraftVersion(po.version);
      setStatus("ready");
    } catch {
      if (id !== requestId.current) return;
      setStatus("unavailable");
    } finally {
      clearTimeout(timer);
    }
  }

  const draftIsStale = status === "ready" && draftVersion !== null && draftVersion !== currentVersion;

  return (
    <section className="block" aria-label="Follow-up">
      <div className="block-head">
        <h3>Follow-up</h3>
        <button type="button" onClick={draft} disabled={status === "loading"}>
          {status === "loading" ? "Drafting..." : status === "idle" ? "Draft follow-up" : "Redraft"}
        </button>
      </div>

      {status === "idle" && (
        <p className="muted">Drafts a note on what to check and what to do next.</p>
      )}

      {status === "unavailable" && (
        <p className="notice notice-warn" role="status">
          Draft unavailable. The review above still works. Try again, or write the note yourself.
        </p>
      )}

      {draftIsStale && (
        <p className="notice notice-warn" role="status">
          This draft was written for v{draftVersion}. v{currentVersion} is now current. Redraft it
          from v{currentVersion}.
        </p>
      )}

      {status === "ready" && (
        <label className="note">
          <span className="muted">Editable note for v{draftVersion}</span>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={8} />
        </label>
      )}
    </section>
  );
}
