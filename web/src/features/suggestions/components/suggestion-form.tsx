"use client";

import type { SubmitEvent } from "react";
import type { Dictionary } from "../i18n";
import type { FieldErrorCode, FieldErrors, FieldName, SuggestionInput } from "../types";

type SuggestionFormProps = {
  t: Dictionary;
  input: Pick<SuggestionInput, FieldName>;
  errors: FieldErrors;
  loading: boolean;
  onInput: (field: FieldName, value: string) => void;
  onSubmit: (event: SubmitEvent<HTMLFormElement>) => void;
};

type FieldProps = {
  t: Dictionary;
  name: FieldName;
  value: string;
  error: FieldErrorCode | undefined;
  onInput: SuggestionFormProps["onInput"];
};

function Field({ t, name, value, error, onInput }: FieldProps) {
  const errorId = `${name}-error`;
  const field = t.fields[name];
  return (
    <div>
      <label htmlFor={name} className="text-sm font-semibold text-smash-brand-ink">{field.label}</label>
      <input
        id={name}
        name={name}
        value={value}
        maxLength={80}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onChange={(event) => { onInput(name, event.target.value); }}
        placeholder={field.placeholder}
        className="mt-2 w-full rounded-smash-sm border border-smash-hairline bg-white px-4 py-3 text-base text-smash-ink shadow-smash-1 outline-none transition-shadow duration-200 placeholder:text-smash-muted focus:border-smash-primary focus:ring-4 focus:ring-smash-accent-light/60 aria-[invalid=true]:border-smash-error motion-reduce:transition-none"
      />
      <div role="group" className="mt-3 flex flex-wrap gap-2" aria-label={field.presetGroup}>
        {field.presets.map((preset) => (
          <button
            key={preset}
            type="button"
            aria-label={t.presetLabel(preset)}
            aria-pressed={value === preset}
            onClick={() => { onInput(name, preset); }}
            className="rounded-full border border-transparent bg-smash-surface-soft px-3.5 py-1.5 text-sm font-medium text-smash-brand-ink transition-colors duration-200 hover:bg-smash-surface-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-smash-accent-light aria-pressed:border-smash-primary aria-pressed:bg-smash-surface-strong aria-pressed:text-smash-primary motion-reduce:transition-none"
          >
            {preset}
          </button>
        ))}
      </div>
      {error ? <p id={errorId} className="mt-2 text-sm font-medium text-smash-error-ink">{t.fieldErrors[error]}</p> : null}
    </div>
  );
}

export function SuggestionForm({ t, input, errors, loading, onInput, onSubmit }: SuggestionFormProps) {
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-7">
      <Field t={t} name="occasion" value={input.occasion} error={errors.occasion} onInput={onInput} />
      <Field t={t} name="relationship" value={input.relationship} error={errors.relationship} onInput={onInput} />
      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-full bg-smash-primary px-6 py-3.5 font-medium text-smash-on-primary shadow-smash-2 transition-colors duration-200 hover:bg-smash-primary-hover focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-smash-accent-light disabled:cursor-not-allowed disabled:bg-smash-primary-disabled disabled:text-smash-brand-ink disabled:shadow-none motion-reduce:transition-none"
      >
        {loading ? t.submitting : t.submit}
      </button>
    </form>
  );
}
