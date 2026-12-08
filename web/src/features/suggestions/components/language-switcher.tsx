"use client";

import { dictionaries } from "../i18n";
import { LANGUAGES, type Language } from "../types";

const SHORT_LABELS: Record<Language, string> = { en: "EN", "pt-BR": "PT-BR" };

type LanguageSwitcherProps = {
  language: Language;
  onChange: (language: Language) => void;
};

export function LanguageSwitcher({ language, onChange }: LanguageSwitcherProps) {
  return (
    <div role="group" aria-label={dictionaries[language].languageSwitcher} className="inline-flex shrink-0 self-start rounded-full border border-smash-hairline bg-white p-1 shadow-smash-1">
      {LANGUAGES.map((option) => (
        <button
          key={option}
          type="button"
          lang={option}
          aria-pressed={option === language}
          aria-label={dictionaries[option].languageName}
          onClick={() => { onChange(option); }}
          className="rounded-full px-3.5 py-1.5 text-sm font-semibold text-smash-muted transition-colors duration-200 hover:text-smash-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-smash-accent-light aria-pressed:bg-smash-primary aria-pressed:text-smash-on-primary motion-reduce:transition-none"
        >
          {SHORT_LABELS[option]}
        </button>
      ))}
    </div>
  );
}
