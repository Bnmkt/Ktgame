import { quizFormats, quizPowers, quizAnswerKind } from "../../../client/src/features/quiz/catalog.js";

export const defaultQuizRules = {
  totalQuestions: 20, rounds: 4, preparationMs: 8000, correctionMs: 6000, themeSelectionMs: 20000,
  offlineGraceMs: 600000, draftMs: 25000, offeredCards: 8, inventorySize: 4,
  speedWeight: 0.1, allowNegative: false, powersEnabled: true,
  durations: { qcm: 20000, boolean: 20000, visual: 20000, multiple: 20000, free: 30000, order: 30000 },
  powers: Object.fromEntries(quizPowers.map(power => [power.id, {
    enabled: true, name: power.name, description: "", mediaId: "", formats: quizFormats.map(format => format.id),
    ...({ sabotage: { ratio: 0.3 }, shuffle: { intervalMs: 3000 }, curse: { ratio: 0.5 }, counter: { points: 25 },
      "extra-time": { milliseconds: 5000 }, streak: { points: 10 }, "catch-up": { ratio: 0.1 }, focus: { ratio: 0.2 },
      duel: { points: 50 }, bounty: { points: 75 } }[power.id] ?? {})
  }]))
};

const fail = label => { throw Object.assign(new Error(`Réglage Quiz invalide : ${label}.`), { status: 400 }); };
const isObject = value => value && typeof value === "object" && !Array.isArray(value);
const numeric = (value, label, min, max, integer = true) => {
  if (typeof value !== "number" || !Number.isFinite(value) || integer && !Number.isSafeInteger(value) || value < min || value > max) fail(label);
  return value;
};
const ranges = {
  totalQuestions: [1, 200], rounds: [1, 20], preparationMs: [1000, 120000], correctionMs: [1000, 120000],
  themeSelectionMs: [1000, 120000], offlineGraceMs: [1000, 3600000], draftMs: [1000, 120000],
  offeredCards: [1, 15], inventorySize: [1, 15], speedWeight: [0, 1, false]
};

export function normalizeQuizRules(input = {}, previous = defaultQuizRules, { player = false } = {}) {
  if (!isObject(input)) fail("configuration");
  const next = structuredClone(previous);
  for (const [key, range] of Object.entries(ranges)) if (Object.hasOwn(input, key)) next[key] = numeric(input[key], key, ...range);
  for (const key of ["allowNegative", "powersEnabled"]) {
    if (!Object.hasOwn(input, key)) continue;
    if (typeof input[key] !== "boolean") fail(key);
    next[key] = input[key];
  }
  if (input.durations !== undefined) {
    if (!isObject(input.durations)) fail("durées");
    for (const format of quizFormats) if (Object.hasOwn(input.durations, format.id)) next.durations[format.id] = numeric(input.durations[format.id], format.name, 5000, 180000);
  }
  if (input.powers !== undefined) {
    if (!isObject(input.powers)) fail("pouvoirs");
    for (const [id, patch] of Object.entries(input.powers)) {
      if (!quizPowers.some(power => power.id === id) || !isObject(patch)) fail("pouvoir");
      const power = next.powers[id];
      for (const key of ["name", "description", "mediaId"]) if (Object.hasOwn(patch, key)) {
        if (player) continue;
        if (typeof patch[key] !== "string" || key === "name" && !patch[key].trim()) fail(key);
        power[key] = patch[key].trim().slice(0, key === "description" ? 2000 : 120);
      }
      if (Object.hasOwn(patch, "enabled")) { if (typeof patch.enabled !== "boolean") fail(id); power.enabled = patch.enabled; }
      if (patch.formats !== undefined) {
        if (!Array.isArray(patch.formats) || patch.formats.some(value => !quizFormats.some(format => format.id === value))) fail("formats du pouvoir");
        power.formats = [...new Set(patch.formats)];
      }
      for (const key of ["ratio", "points", "milliseconds", "intervalMs"]) if (Object.hasOwn(patch, key)) {
        if (!Object.hasOwn(power, key)) fail("valeur du pouvoir");
        power[key] = key === "ratio" ? numeric(patch[key], id, 0, 1, false) : numeric(patch[key], id, key === "intervalMs" ? 500 : 0, key.endsWith("Ms") || key === "milliseconds" ? 60000 : 1000000);
      }
    }
  }
  if (next.inventorySize > next.offeredCards || next.rounds > next.totalQuestions) fail("répartition");
  return next;
}

export function quizPowerCompatible(id, question, rules) {
  const power = rules.powers[id];
  return Boolean(rules.powersEnabled !== false && power?.enabled && power.formats.includes(question.format) && (id !== "shuffle" || ["qcm", "multiple"].includes(quizAnswerKind(question))));
}

export function distributeQuizQuestions(total, rounds) {
  numeric(total, "questions", 1, 200); numeric(rounds, "manches", 1, Math.min(20, total));
  return Array.from({ length: rounds }, (_, index) => Math.floor(total / rounds) + Number(index < total % rounds));
}
