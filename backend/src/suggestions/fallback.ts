import { normalizeText } from "./normalize.js";
import type { SuggestionInput, SuggestionLanguage } from "./suggestion.types.js";

type Occasion =
  | "birthday"
  | "wedding"
  | "thankYou"
  | "congratulations"
  | "getWell"
  | "anniversary"
  | "holiday"
  | "general";

type Tone = "personal" | "professional";

type MessageSet = readonly [string, string, string];

type MessageCatalog = Readonly<Record<Occasion, Readonly<Record<Tone, MessageSet>>>>;

const OCCASION_KEYWORDS: readonly (readonly [Occasion, readonly string[]])[] = [
  ["anniversary", ["anniversary", "bodas", "aniversario de casamento", "aniversario de namoro"]],
  ["birthday", ["birthday", "bday", "b-day", "aniversario", "niver"]],
  ["wedding", ["wedding", "marriage", "married", "casamento", "matrimonio"]],
  ["getWell", ["get well", "recovery", "feel better", "surgery", "melhoras", "recuperacao", "cirurgia"]],
  ["thankYou", ["thank", "thanks", "gratitude", "appreciation", "obrigad", "agradec", "gratidao"]],
  ["holiday", ["holiday", "christmas", "new year", "season", "hanukkah", "diwali", "eid", "natal", "ano novo", "festas", "pascoa"]],
  [
    "congratulations",
    [
      "congrat", "graduation", "promotion", "new job", "achievement", "engagement", "new baby", "retirement",
      "parabens", "formatura", "promocao", "novo emprego", "conquista", "noivado", "bebe", "aposentadoria",
    ],
  ],
];

const PERSONAL_RELATIONSHIP_KEYWORDS: readonly string[] = [
  "friend", "bestie", "partner", "spouse", "wife", "husband", "boyfriend", "girlfriend", "fiance",
  "parent", "mom", "mother", "mum", "dad", "father", "family", "sister", "brother", "sibling",
  "son", "daughter", "grandma", "grandmother", "grandpa", "grandfather", "aunt", "uncle", "cousin",
  "amig", "namorad", "noiv", "espos", "marido", "mulher", "companheir", "mae", "pai", "famil",
  "irma", "irmao", "filh", "avo", "tia", "tio", "prim", "madrinha", "padrinho",
];

const ENGLISH_MESSAGES: MessageCatalog = {
  birthday: {
    personal: [
      "Happy birthday! Wishing you a wonderful day and another year of great memories together.",
      "Hope your special day is filled with laughter, happiness and good surprises.",
      "So glad to have you in my life. Wishing you an amazing year ahead!",
    ],
    professional: [
      "Happy birthday! Wishing you a wonderful day and a great year ahead.",
      "Hope your birthday is filled with good moments and well-deserved celebration.",
      "Warm wishes on your birthday. May the year ahead bring you success and happiness.",
    ],
  },
  wedding: {
    personal: [
      "Congratulations on your wedding! Wishing you a lifetime of love, laughter and adventure together.",
      "So happy to celebrate this day with you. May your life together be full of joy.",
      "Here's to a beautiful beginning and many happy years ahead. Congratulations!",
    ],
    professional: [
      "Congratulations on your wedding! Wishing you both every happiness.",
      "Warm wishes on your special day and for the life you are building together.",
      "May your marriage be filled with joy, kindness and wonderful memories. Congratulations!",
    ],
  },
  thankYou: {
    personal: [
      "Thank you for everything. Your kindness means more than words can say.",
      "I'm so grateful for you. Thank you for always being there.",
      "A little gift to say a big thank you. You truly made a difference.",
    ],
    professional: [
      "Thank you for your help and support. It is truly appreciated.",
      "A small token of thanks for everything you have done. I'm very grateful.",
      "Thank you for your generosity and hard work. It made a real difference.",
    ],
  },
  congratulations: {
    personal: [
      "Congratulations! I'm so proud of you and excited for what comes next.",
      "You did it! Wishing you all the best as you celebrate this wonderful moment.",
      "Cheers to you and this amazing achievement. You deserve every bit of it!",
    ],
    professional: [
      "Congratulations on this well-deserved achievement. Wishing you continued success.",
      "Great news worth celebrating. Congratulations and best wishes for what comes next.",
      "Your hard work has paid off. Congratulations on this milestone!",
    ],
  },
  getWell: {
    personal: [
      "Sending lots of love and wishing you a speedy recovery. Feel better soon!",
      "Thinking of you and hoping each day brings you more strength and comfort.",
      "Get well soon! Can't wait to see you back on your feet.",
    ],
    professional: [
      "Wishing you a smooth and speedy recovery. Take good care of yourself.",
      "Sending warm wishes for your recovery. Hope you feel better soon.",
      "Thinking of you and wishing you rest, comfort and good health.",
    ],
  },
  anniversary: {
    personal: [
      "Happy anniversary! Here's to all the memories made and the many more to come.",
      "Celebrating you today and every day. Wishing you a wonderful anniversary.",
      "Another year of joy worth celebrating. Happy anniversary!",
    ],
    professional: [
      "Happy anniversary! Wishing you continued happiness in the year ahead.",
      "Congratulations on this milestone. Here's to many more happy years.",
      "Warm wishes on your anniversary and for all that lies ahead.",
    ],
  },
  holiday: {
    personal: [
      "Wishing you a joyful holiday season filled with warmth and happy moments.",
      "Happy holidays! Hope this season brings you rest, laughter and good company.",
      "Sending warm wishes for the holidays and a bright year ahead.",
    ],
    professional: [
      "Happy holidays! Wishing you a peaceful season and a successful year ahead.",
      "Warm wishes for a restful holiday season and a great new year.",
      "Season's greetings and best wishes for the year to come.",
    ],
  },
  general: {
    personal: [
      "Thinking of you and sending warm wishes your way.",
      "A little something to brighten your day. Hope it makes you smile.",
      "Wishing you happiness today and always.",
    ],
    professional: [
      "Sending warm wishes and best regards.",
      "A small gift with kind wishes. Hope it brightens your day.",
      "Wishing you all the best, today and always.",
    ],
  },
};

const PORTUGUESE_MESSAGES: MessageCatalog = {
  birthday: {
    personal: [
      "Feliz aniversário! Que seu dia seja incrível e que venham muitas outras memórias juntos.",
      "Que o seu dia especial seja cheio de risadas, alegria e boas surpresas.",
      "Que bom ter você na minha vida. Desejo um ano maravilhoso pela frente!",
    ],
    professional: [
      "Feliz aniversário! Desejo um dia maravilhoso e um ótimo ano pela frente.",
      "Que seu aniversário seja cheio de bons momentos e de uma comemoração merecida.",
      "Meus votos de feliz aniversário. Que o novo ano traga sucesso e felicidade.",
    ],
  },
  wedding: {
    personal: [
      "Parabéns pelo casamento! Desejo uma vida inteira de amor, risadas e aventuras juntos.",
      "Que alegria celebrar este dia com vocês. Que a vida a dois seja cheia de felicidade.",
      "Um brinde a um começo lindo e a muitos anos felizes. Parabéns!",
    ],
    professional: [
      "Parabéns pelo casamento! Desejo muita felicidade a vocês dois.",
      "Meus melhores votos neste dia especial e na vida que vocês estão construindo.",
      "Que o casamento de vocês seja cheio de alegria, carinho e lembranças lindas. Parabéns!",
    ],
  },
  thankYou: {
    personal: [
      "Obrigado por tudo. Seu carinho significa mais do que as palavras conseguem dizer.",
      "Sou muito grato por ter você. Obrigado por estar sempre presente.",
      "Um pequeno presente para um grande obrigado. Você fez toda a diferença.",
    ],
    professional: [
      "Obrigado pela ajuda e pelo apoio. Agradeço de verdade.",
      "Uma pequena lembrança para agradecer por tudo o que você fez.",
      "Obrigado pela generosidade e pela dedicação. Fez uma diferença real.",
    ],
  },
  congratulations: {
    personal: [
      "Parabéns! Estou muito orgulhoso de você e animado com o que vem por aí.",
      "Você conseguiu! Aproveite muito este momento maravilhoso.",
      "Um brinde a você e a essa conquista incrível. Você merece cada pedacinho dela!",
    ],
    professional: [
      "Parabéns por essa conquista merecida. Desejo sucesso contínuo.",
      "Uma ótima notícia para comemorar. Parabéns e muito sucesso na próxima etapa.",
      "Seu esforço foi recompensado. Parabéns por esse marco!",
    ],
  },
  getWell: {
    personal: [
      "Mando muito carinho e desejo uma recuperação rápida. Melhoras!",
      "Pensando em você e torcendo para que cada dia traga mais força e conforto.",
      "Melhoras! Mal posso esperar para te ver bem de novo.",
    ],
    professional: [
      "Desejo uma recuperação tranquila e rápida. Cuide-se bem.",
      "Meus melhores votos de recuperação. Espero que você se sinta melhor logo.",
      "Pensando em você e desejando descanso, conforto e saúde.",
    ],
  },
  anniversary: {
    personal: [
      "Feliz aniversário de união! Um brinde às memórias que já criamos e às muitas que virão.",
      "Celebrando você hoje e todos os dias. Desejo um aniversário maravilhoso.",
      "Mais um ano de alegria que merece ser comemorado. Felicidades!",
    ],
    professional: [
      "Felicidades nesta data especial! Desejo muita alegria no próximo ano.",
      "Parabéns por esse marco. Que venham muitos outros anos felizes.",
      "Meus melhores votos nesta data e para tudo o que está por vir.",
    ],
  },
  holiday: {
    personal: [
      "Desejo boas festas cheias de carinho e momentos felizes.",
      "Boas festas! Que esta época traga descanso, risadas e boas companhias.",
      "Mando votos calorosos de boas festas e de um ano novo brilhante.",
    ],
    professional: [
      "Boas festas! Desejo um fim de ano tranquilo e um próximo ano de sucesso.",
      "Votos de festas tranquilas e de um ótimo ano novo.",
      "Boas festas e os melhores votos para o ano que vem.",
    ],
  },
  general: {
    personal: [
      "Pensando em você e mandando os melhores votos.",
      "Um pequeno mimo para alegrar o seu dia. Espero que te faça sorrir.",
      "Desejo felicidade hoje e sempre.",
    ],
    professional: [
      "Envio meus votos de felicidade e um abraço.",
      "Um pequeno presente com votos sinceros. Espero que alegre o seu dia.",
      "Desejo tudo de bom, hoje e sempre.",
    ],
  },
};

const MESSAGES: Readonly<Record<SuggestionLanguage, MessageCatalog>> = {
  en: ENGLISH_MESSAGES,
  "pt-BR": PORTUGUESE_MESSAGES,
};

function toKeywordText(value: string): string {
  return normalizeText(value).normalize("NFD").replace(/\p{Mn}/gu, "");
}

function detectOccasion(occasion: string): Occasion {
  const normalized = toKeywordText(occasion);
  const match = OCCASION_KEYWORDS.find(([, keywords]) =>
    keywords.some((keyword) => normalized.includes(keyword)),
  );
  return match ? match[0] : "general";
}

function detectTone(relationship: string): Tone {
  const normalized = toKeywordText(relationship);
  const isPersonal = PERSONAL_RELATIONSHIP_KEYWORDS.some((keyword) => normalized.includes(keyword));
  return isPersonal ? "personal" : "professional";
}

export function getFallbackSuggestions(input: SuggestionInput): string[] {
  return [...MESSAGES[input.language][detectOccasion(input.occasion)][detectTone(input.relationship)]];
}
