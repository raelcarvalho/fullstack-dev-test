"use client";

import { useEffect, useRef } from "react";
import type { Dictionary } from "../i18n";
import type { SuggestionStatus } from "../types";
import { MessageCard } from "./message-card";

type SuggestionResultsProps = {
  t: Dictionary;
  status: SuggestionStatus;
  onRetry: () => void;
};

function announcement(t: Dictionary, status: SuggestionStatus): string {
  if (status.name === "loading") return t.loading;
  if (status.name === "success") return t.ready(status.result.suggestions.length);
  return "";
}

function errorText(t: Dictionary, status: Extract<SuggestionStatus, { name: "error" }>): string {
  return status.code === "RATE_LIMITED" ? t.rateLimited(status.retryAfterSeconds) : t.errors[status.code];
}

function ResultsBody({ t, status, onRetry }: SuggestionResultsProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const isSuccess = status.name === "success";

  useEffect(() => {
    if (isSuccess) headingRef.current?.focus();
  }, [isSuccess, status]);

  if (status.name === "idle") {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-smash-lg border border-dashed border-smash-hairline bg-smash-surface-soft p-8 text-center text-smash-muted">
        {t.emptyState}
      </div>
    );
  }
  if (status.name === "loading") {
    return (
      <div className="space-y-4">
        <p aria-hidden="true" className="font-medium text-smash-brand-ink">{t.loading}</p>
        {[0, 1, 2].map((item) => <div key={item} className="h-32 animate-pulse rounded-smash-lg bg-smash-surface-strong motion-reduce:animate-none" />)}
      </div>
    );
  }
  if (status.name === "error") {
    return (
      <div role="alert" className="rounded-smash-lg border border-smash-error/30 bg-smash-error-bg p-6 text-smash-error-ink">
        <h2 className="font-display text-lg font-medium">{t.errorTitle}</h2>
        <p className="mt-2 text-sm leading-6">{errorText(t, status)}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 rounded-full bg-smash-error-ink px-5 py-2 text-sm font-medium text-smash-on-primary transition-colors duration-200 hover:bg-smash-error focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-smash-error/40 motion-reduce:transition-none"
        >
          {t.tryAgain}
        </button>
      </div>
    );
  }

  const { result, submittedInput } = status;
  const notice =
    result.source === "cache"
      ? { text: t.cacheNotice, className: "border-smash-info-ink/20 bg-smash-info-bg text-smash-info-ink" }
      : result.source === "fallback"
        ? { text: t.fallbackNotice, className: "border-smash-warning-ink/20 bg-smash-warning-bg text-smash-warning-ink" }
        : null;

  return (
    <section aria-labelledby="results-heading" lang={submittedInput.language}>
      <h2 id="results-heading" ref={headingRef} tabIndex={-1} className="font-display text-[22px] font-medium tracking-[-0.2px] text-smash-brand-ink outline-none">
        {t.resultsHeading}
      </h2>
      <p className="mt-1 text-sm text-smash-muted">{t.createdFor(submittedInput.occasion, submittedInput.relationship)}</p>
      {notice ? <p className={`mt-4 rounded-smash-md border px-4 py-3 text-sm leading-6 ${notice.className}`}>{notice.text}</p> : null}
      <div className="mt-5 space-y-4">
        {result.suggestions.map((message, index) => <MessageCard key={`${String(index)}-${message}`} t={t} message={message} index={index} />)}
      </div>
    </section>
  );
}

export function SuggestionResults(props: SuggestionResultsProps) {
  return (
    <div aria-busy={props.status.name === "loading"}>
      <p role="status" className="sr-only">{announcement(props.t, props.status)}</p>
      <ResultsBody {...props} />
    </div>
  );
}
