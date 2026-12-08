"use client";

import { useState } from "react";
import type { Dictionary } from "../i18n";

type CopyStatus = "idle" | "success" | "error";

export function MessageCard({ t, message, index }: { t: Dictionary; message: string; index: number }) {
  const [copyStatus, setCopyStatus] = useState<CopyStatus>("idle");

  async function copyMessage() {
    try {
      await navigator.clipboard.writeText(message);
      setCopyStatus("success");
    } catch {
      setCopyStatus("error");
    }
  }

  return (
    <article className="rounded-smash-lg border border-smash-hairline bg-white p-6 shadow-smash-1">
      <div className="flex items-center justify-between gap-4">
        <span className="text-[11px] font-semibold uppercase tracking-[0.4px] text-smash-primary">{t.option(index + 1)}</span>
        <button
          type="button"
          onClick={() => { void copyMessage(); }}
          className="rounded-full border border-smash-hairline px-3.5 py-1.5 text-sm font-medium text-smash-brand-ink transition-colors duration-200 hover:border-smash-primary hover:text-smash-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-smash-accent-light motion-reduce:transition-none"
        >
          {t.copy}
        </button>
      </div>
      <p className="mt-4 whitespace-pre-wrap text-base leading-7 text-smash-ink">{message}</p>
      <p className={`mt-3 min-h-5 text-sm font-medium ${copyStatus === "error" ? "text-smash-error-ink" : "text-smash-success-ink"}`} aria-live="polite">
        {copyStatus === "success" ? t.copied : copyStatus === "error" ? t.copyFailed : ""}
      </p>
    </article>
  );
}
