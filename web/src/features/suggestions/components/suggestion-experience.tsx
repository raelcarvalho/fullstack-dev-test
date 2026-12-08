"use client";

import { useEffect, useState, type SubmitEvent } from "react";
import { useSuggestions, type SuggestionRequest } from "../hooks/use-suggestions";
import { dictionaries } from "../i18n";
import type { FieldErrors, FieldName, Language, SuggestionInput } from "../types";
import { LanguageSwitcher } from "./language-switcher";
import { SuggestionForm } from "./suggestion-form";
import { SuggestionResults } from "./suggestion-results";

const fields: readonly FieldName[] = ["occasion", "relationship"];
const initialInput: Pick<SuggestionInput, FieldName> = { occasion: "", relationship: "" };

function validate(input: Pick<SuggestionInput, FieldName>): FieldErrors {
  const errors: FieldErrors = {};
  for (const field of fields) {
    if (!input[field].trim()) errors[field] = "required";
    else if (/\p{Cc}/u.test(input[field])) errors[field] = "controlCharacters";
  }
  return errors;
}

type SuggestionExperienceProps = {
  request?: SuggestionRequest;
  initialLanguage?: Language;
};

export function SuggestionExperience({ request, initialLanguage = "en" }: SuggestionExperienceProps) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [input, setInput] = useState(initialInput);
  const [errors, setErrors] = useState<FieldErrors>({});
  const { status, submit, retry } = useSuggestions(request);
  const loading = status.name === "loading";
  const t = dictionaries[language];

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t.title;
  }, [language, t.title]);

  function updateInput(field: FieldName, value: string) {
    setInput((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const nextErrors = validate(input);
    setErrors(nextErrors);
    const firstInvalid = fields.find((field) => nextErrors[field]);
    if (firstInvalid) {
      const element = event.currentTarget.elements.namedItem(firstInvalid);
      if (element instanceof HTMLInputElement) element.focus();
      return;
    }
    void submit({ occasion: input.occasion.trim(), relationship: input.relationship.trim(), language });
  }

  return (
    <>
      <header className="mb-10 flex flex-col gap-6 sm:mb-14 sm:flex-row sm:items-start sm:justify-between">
        <div className="max-w-2xl">
          <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.4px] text-smash-primary">{t.eyebrow}</p>
          <h1 className="font-display text-4xl font-bold leading-[1.1] tracking-[-0.5px] text-smash-brand-ink sm:text-5xl">{t.title}</h1>
          <p className="mt-5 text-lg leading-8 text-smash-muted">{t.subtitle}</p>
        </div>
        <LanguageSwitcher language={language} onChange={setLanguage} />
      </header>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:gap-12">
        <section className="self-start rounded-smash-lg border border-smash-hairline bg-white p-6 shadow-smash-2 sm:p-8">
          <p className="mb-6 text-sm leading-6 text-smash-muted">{t.intro}</p>
          <SuggestionForm t={t} input={input} errors={errors} loading={loading} onInput={updateInput} onSubmit={handleSubmit} />
        </section>
        <div className="min-w-0"><SuggestionResults t={t} status={status} onRetry={retry} /></div>
      </div>
    </>
  );
}
