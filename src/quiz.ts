import { VERIFIED_QUESTIONS } from "./quizCatalog.ts";

export type AnswerEntry = {
  id: string;
  name: string;
  icon: string;
  meters: number;
  share: string;
  aliases: readonly string[];
};

export type Question = {
  id: string;
  prompt: string;
  hint: string;
  entries: readonly AnswerEntry[];
  answers: string[];
};

export type TierInfo = {
  level: number;
  name: string;
  color: string;
  quip: string;
};

export const runSize = 7;
export const promptSeconds = 24;

export const questions: Question[] = VERIFIED_QUESTIONS.map((q) => ({
  id: q.id,
  prompt: q.prompt,
  hint: q.hint,
  entries: q.entries,
  answers: q.entries.flatMap((entry) => [...entry.aliases]),
}));

const DECK_STORAGE_KEY = "dota2_abyss_seen_ids_v3";
let memorySeenIds: string[] = [];

function readSeenIds(): string[] {
  try {
    if (typeof localStorage === "undefined") return memorySeenIds;
    const raw = localStorage.getItem(DECK_STORAGE_KEY);
    if (!raw) return memorySeenIds;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : memorySeenIds;
  } catch {
    return memorySeenIds;
  }
}

function writeSeenIds(ids: string[]) {
  memorySeenIds = ids;
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.setItem(DECK_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota / private mode
  }
}

function shuffleArray<T>(items: readonly T[], random = Math.random): T[] {
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export function newRun(source = questions, random = Math.random, excludeIds?: Set<string>) {
  const fresh = excludeIds?.size ? source.filter((q) => !excludeIds.has(q.id)) : source;
  if (fresh.length >= runSize) {
    return shuffleArray(fresh, random).slice(0, runSize);
  }
  const carry = shuffleArray(fresh, random);
  const rest = shuffleArray(
    source.filter((q) => !fresh.some((f) => f.id === q.id)),
    random,
  );
  return [...carry, ...rest].slice(0, runSize);
}

export function drawUniqueRun(lastRunIds: string[] = [], random = Math.random): Question[] {
  const validIds = new Set(questions.map((q) => q.id));
  const seen = readSeenIds().filter((id) => validIds.has(id));
  const seenSet = new Set(seen);
  const unseen = questions.filter((q) => !seenSet.has(q.id));

  if (unseen.length >= runSize) {
    const picked = shuffleArray(unseen, random).slice(0, runSize);
    writeSeenIds([...seen, ...picked.map((q) => q.id)]);
    return picked;
  }

  const firstPart = shuffleArray(unseen, random);
  const needed = runSize - firstPart.length;
  const blocked = new Set([...firstPart.map((q) => q.id), ...lastRunIds]);
  const refillPool = shuffleArray(
    questions.filter((q) => !blocked.has(q.id)),
    random,
  );
  const secondPart = refillPool.slice(0, needed);
  const result = [...firstPart, ...secondPart];
  writeSeenIds(result.map((q) => q.id));
  return result;
}

const STOP_WORDS = new Set([
  "of",
  "the",
  "and",
  "in",
  "to",
  "for",
  "boots",
  "boot",
  "item",
  "hero",
  "ability",
  "чоботи",
  "черевики",
  "сапоги",
  "сапог",
  "предмет",
  "герой",
  "здібність",
  "способность",
]);

const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[ґёъь]/g, (ch) => ({ ґ: "г", ё: "е", ъ: "", ь: "" })[ch] ?? ch)
    .replace(/^(?:це|это|відповідь|ответ|it is|answer is)\s*[:—-]?\s+/u, "")
    .replace(/[^\p{L}\p{N}]/gu, "");

const CYR_TO_LAT: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  ґ: "g",
  д: "d",
  е: "e",
  є: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  і: "i",
  ї: "i",
  й: "i",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ы: "i",
  э: "e",
  ю: "u",
  я: "ia",
  ь: "",
  ъ: "",
};

function toPhonetic(text: string): string {
  const lower = text.normalize("NFKD").toLowerCase().replace(/\p{M}/gu, "");
  let out = "";
  for (const ch of lower) {
    if (ch in CYR_TO_LAT) out += CYR_TO_LAT[ch];
    else if (/[a-z0-9]/.test(ch)) out += ch;
  }
  return out
    .replace(/ph/g, "f")
    .replace(/th/g, "t")
    .replace(/ck/g, "k")
    .replace(/qu/g, "kv")
    .replace(/w/g, "v")
    .replace(/x/g, "ks")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/y/g, "i")
    .replace(/oo/g, "u")
    .replace(/ee/g, "i")
    .replace(/ea/g, "i")
    .replace(/ou/g, "au")
    .replace(/[eaiou]/g, (v) => (v === "e" ? "a" : v))
    .replace(/(.)\1+/g, "$1");
}

function editDistance(a: string, b: string) {
  const grid = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  grid[0] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      grid[i][j] = Math.min(
        grid[i - 1][j] + 1,
        grid[i][j - 1] + 1,
        grid[i - 1][j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        grid[i][j] = Math.min(grid[i][j], grid[i - 2][j - 2] + 1);
      }
    }
  }
  return grid[a.length][b.length];
}

export function resolveAnswer(input: string, question: Question): AnswerEntry | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const strippedPrefix = trimmed.replace(
    /^(?:герой|героїня|здібність|способность|ультимейт|предмет|артефакт|чоботи|сапоги|ability|hero|item)\s+/iu,
    "",
  );
  const strippedSuffix = strippedPrefix.replace(
    /\s+(?:ability|hero|item|boots|ультимейт|здібність|способность|предмет|чоботи|черевики|сапоги|сапог)$/iu,
    "",
  );

  const variants = [
    ...new Set(
      [normalize(trimmed), normalize(strippedPrefix), normalize(strippedSuffix)].filter(Boolean),
    ),
  ];
  if (!variants.length) return null;
  const phoneticVariants = [
    ...new Set(
      [toPhonetic(trimmed), toPhonetic(strippedPrefix), toPhonetic(strippedSuffix)].filter(
        (v) => v.length >= 3,
      ),
    ),
  ];

  // 1. Exact normalized alias match
  for (const entry of question.entries) {
    for (const alias of entry.aliases) {
      const target = normalize(alias);
      if (target && variants.includes(target)) return entry;
    }
  }

  // 2. Significant distinctive word match (e.g. "travel" -> "Boots of Travel", "skadi" -> "Eye of Skadi")
  const hasDigitInInput = /\d/.test(trimmed);
  for (const v of variants) {
    if (v.length < 4 || STOP_WORDS.has(v)) continue;
    const tokenMatches: AnswerEntry[] = [];
    for (const entry of question.entries) {
      if (!hasDigitInInput && /\d/.test(entry.name)) continue;
      const words = entry.name
        .toLowerCase()
        .split(/[^a-z0-9а-яіїєґё]+/i)
        .map((w) => normalize(w))
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
      if (
        words.some((w) => w === v || (v.endsWith("s") && w === v.slice(0, -1)) || `${w}s` === v)
      ) {
        tokenMatches.push(entry);
      }
    }
    if (tokenMatches.length === 1) return tokenMatches[0];
  }

  // 3. Exact phonetic skeleton match (handles arbitrary RU/UA <-> EN transliterations!)
  if (phoneticVariants.length > 0 && variants[0].length >= 4) {
    for (const entry of question.entries) {
      if (!hasDigitInInput && /\d/.test(entry.name)) continue;
      for (const alias of entry.aliases) {
        if (alias.length < 4) continue;
        const pTarget = toPhonetic(alias);
        if (pTarget.length >= 4 && phoneticVariants.includes(pTarget)) {
          return entry;
        }
      }
    }
  }

  // 4. Fuzzy edit-distance match on normalized & phonetic forms
  let best: { entry: AnswerEntry; dist: number } | null = null;
  for (const entry of question.entries) {
    for (const alias of entry.aliases) {
      const target = normalize(alias);
      const tolerance = target.length >= 10 ? 2 : target.length >= 5 ? 1 : 0;
      if (tolerance === 0) continue;
      for (const variant of variants) {
        if (Math.abs(variant.length - target.length) > tolerance) continue;
        const dist = editDistance(variant, target);
        if (dist <= tolerance && (!best || dist < best.dist)) {
          best = { entry, dist };
        }
      }
      if (alias.length >= 6 && variants[0].length >= 5) {
        const pTarget = toPhonetic(alias);
        const pTol = pTarget.length >= 9 ? 2 : pTarget.length >= 5 ? 1 : 0;
        if (pTol > 0) {
          for (const pv of phoneticVariants) {
            if (Math.abs(pv.length - pTarget.length) > pTol) continue;
            const dist = editDistance(pv, pTarget);
            if (dist <= pTol && (!best || dist < best.dist)) {
              best = { entry, dist };
            }
          }
        }
      }
    }
  }

  return best?.entry ?? null;
}

export function matchesAnswer(input: string, question: Question) {
  return resolveAnswer(input, question) !== null;
}

export function tierForMeters(meters: number): TierInfo {
  if (meters >= 28)
    return {
      level: 5,
      name: "ARCANA · ОДИН НА МІЛЬЙОН",
      color: "#ff6ae6",
      quip: "Неймовірна знахідка! Одиниці згадують цей варіант.",
    };
  if (meters >= 20)
    return {
      level: 4,
      name: "IMMORTAL",
      color: "#ffae42",
      quip: "Глибокі знання лору та мети Dota 2!",
    };
  if (meters >= 16)
    return {
      level: 3,
      name: "LEGENDARY",
      color: "#58e6ff",
      quip: "Рідкісний вибір — сокира пробиває стародавні плити.",
    };
  if (meters >= 12)
    return {
      level: 2,
      name: "MYTHICAL",
      color: "#b47cff",
      quip: "Неочевидна відповідь, спускаємося значно глибше!",
    };
  if (meters >= 8)
    return {
      level: 1,
      name: "RARE",
      color: "#79e27d",
      quip: "Добрий вибір — порода тріщить під ударом.",
    };
  if (meters > 0)
    return {
      level: 0,
      name: "COMMON",
      color: "#dcd2cb",
      quip: "Популярна відповідь — просуваємося вперед.",
    };
  return {
    level: -1,
    name: "БЕЗ ПРОСУВАННЯ",
    color: "#e36a55",
    quip: "Скеля витримала удар.",
  };
}
