import type { FieldErrorCode, FieldName, Language, SuggestionErrorCode } from "./types";

export type Dictionary = {
  languageName: string;
  languageSwitcher: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  intro: string;
  fields: Record<FieldName, { label: string; placeholder: string; presets: readonly string[]; presetGroup: string }>;
  presetLabel: (preset: string) => string;
  fieldErrors: Record<FieldErrorCode, string>;
  submit: string;
  submitting: string;
  emptyState: string;
  loading: string;
  ready: (count: number) => string;
  resultsHeading: string;
  createdFor: (occasion: string, relationship: string) => string;
  cacheNotice: string;
  fallbackNotice: string;
  errorTitle: string;
  errors: Record<Exclude<SuggestionErrorCode, "RATE_LIMITED">, string>;
  rateLimited: (retryAfterSeconds?: number) => string;
  tryAgain: string;
  option: (position: number) => string;
  copy: string;
  copied: string;
  copyFailed: string;
};

const english: Dictionary = {
  languageName: "English",
  languageSwitcher: "Language",
  eyebrow: "Gift card message studio",
  title: "Find the right words",
  subtitle: "Create thoughtful gift card messages for any occasion.",
  intro: "Tell us who the message is for and what you are celebrating.",
  fields: {
    occasion: { label: "Occasion", placeholder: "e.g. Birthday", presets: ["Birthday", "Wedding", "Thank you"], presetGroup: "Occasion suggestions" },
    relationship: { label: "Relationship", placeholder: "e.g. Friend", presets: ["Friend", "Colleague", "Parent"], presetGroup: "Relationship suggestions" },
  },
  presetLabel: (preset) => `${preset} preset`,
  fieldErrors: {
    required: "This field is required.",
    controlCharacters: "Control characters are not allowed.",
  },
  submit: "Generate messages",
  submitting: "Generating messages",
  emptyState: "Your messages will appear here.",
  loading: "Creating thoughtful messages…",
  ready: (count) => `${String(count)} messages ready.`,
  resultsHeading: "Your messages",
  createdFor: (occasion, relationship) => `Created for ${occasion} and ${relationship}`,
  cacheNotice: "These messages were served from cache.",
  fallbackNotice: "AI is unavailable or demo mode is active. Here are alternative messages.",
  errorTitle: "Something went wrong",
  errors: {
    TIMEOUT: "The request took too long. Please try again.",
    NETWORK_ERROR: "We could not reach the message service. Check your connection and try again.",
    INVALID_INPUT: "Please check the occasion and relationship, then try again.",
    INVALID_RESPONSE: "We received an unexpected response. Please try again.",
    REQUEST_FAILED: "We could not create messages right now. Please try again in a moment.",
  },
  rateLimited: (seconds) =>
    seconds === undefined
      ? "Too many requests. Please wait a moment, then try again."
      : `Too many requests. Please wait ${String(seconds)} seconds, then try again.`,
  tryAgain: "Try again",
  option: (position) => `Option ${String(position)}`,
  copy: "Copy message",
  copied: "Copied",
  copyFailed: "Could not copy",
};

const portuguese: Dictionary = {
  languageName: "Português (Brasil)",
  languageSwitcher: "Idioma",
  eyebrow: "Estúdio de mensagens para cartões-presente",
  title: "Encontre as palavras certas",
  subtitle: "Crie mensagens carinhosas para cartões-presente em qualquer ocasião.",
  intro: "Conte para quem é a mensagem e o que você está celebrando.",
  fields: {
    occasion: { label: "Ocasião", placeholder: "ex.: Aniversário", presets: ["Aniversário", "Casamento", "Agradecimento"], presetGroup: "Sugestões de ocasião" },
    relationship: { label: "Relação", placeholder: "ex.: Amigo", presets: ["Amigo", "Colega", "Família"], presetGroup: "Sugestões de relação" },
  },
  presetLabel: (preset) => `Sugestão ${preset}`,
  fieldErrors: {
    required: "Este campo é obrigatório.",
    controlCharacters: "Caracteres de controle não são permitidos.",
  },
  submit: "Gerar mensagens",
  submitting: "Gerando mensagens",
  emptyState: "Suas mensagens aparecerão aqui.",
  loading: "Criando mensagens carinhosas…",
  ready: (count) => `${String(count)} mensagens prontas.`,
  resultsHeading: "Suas mensagens",
  createdFor: (occasion, relationship) => `Criadas para ${occasion} e ${relationship}`,
  cacheNotice: "Estas mensagens vieram do cache.",
  fallbackNotice: "A IA está indisponível ou o modo demonstração está ativo. Aqui estão mensagens alternativas.",
  errorTitle: "Algo deu errado",
  errors: {
    TIMEOUT: "A solicitação demorou demais. Tente novamente.",
    NETWORK_ERROR: "Não conseguimos acessar o serviço de mensagens. Verifique sua conexão e tente novamente.",
    INVALID_INPUT: "Confira a ocasião e a relação e tente novamente.",
    INVALID_RESPONSE: "Recebemos uma resposta inesperada. Tente novamente.",
    REQUEST_FAILED: "Não foi possível criar as mensagens agora. Tente novamente em instantes.",
  },
  rateLimited: (seconds) =>
    seconds === undefined
      ? "Muitas solicitações. Aguarde um momento e tente novamente."
      : `Muitas solicitações. Aguarde ${String(seconds)} segundos e tente novamente.`,
  tryAgain: "Tentar novamente",
  option: (position) => `Opção ${String(position)}`,
  copy: "Copiar mensagem",
  copied: "Copiada",
  copyFailed: "Não foi possível copiar",
};

export const dictionaries: Record<Language, Dictionary> = {
  en: english,
  "pt-BR": portuguese,
};
