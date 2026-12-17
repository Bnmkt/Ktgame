import { quizFailure } from "./ambiences.js";
import { quizRoleIds } from "./permissions.js";

export const quizAvatarRoleOptions = {
  ktgaRoles: [{ id: "admin", name: "Administrateur KTGA" }, { id: "editor", name: "Éditeur KTGA" }],
  quizRoles: [{ id: "creator", name: "Créateur KT Quiz" }, { id: "moderator", name: "Modérateur KT Quiz" }, { id: "administrator", name: "Administrateur KT Quiz" }]
};
export function normalizeAvatarConditions(value, categories) {
  if (value === undefined) return { categoryXp: [], ktgaRoles: [], quizRoles: [] };
  if (!value || typeof value !== "object" || Array.isArray(value) || Object.keys(value).some(key => !["categoryXp", "ktgaRoles", "quizRoles"].includes(key))) quizFailure("Conditions d’avatar invalides.");
  const result = {};
  for (const [key, allowed] of [["ktgaRoles", ["admin", "editor"]], ["quizRoles", quizRoleIds]]) {
    const roles = value[key] ?? [];
    if (!Array.isArray(roles) || roles.length > allowed.length || roles.some(role => !allowed.includes(role))) quizFailure("Rôle requis invalide.");
    result[key] = [...new Set(roles)];
  }
  const xp = value.categoryXp ?? [];
  if (!Array.isArray(xp) || xp.length > 100) quizFailure("Conditions d’XP invalides.");
  result.categoryXp = xp.map(row => {
    if (!row || !categories.some(category => category.id === row.categoryId) || !Number.isSafeInteger(row.minXp) || row.minXp < 1 || row.minXp > 1000000000) quizFailure("Choisis une catégorie existante et un minimum d’XP entier positif.");
    return { categoryId: row.categoryId, minXp: row.minXp };
  });
  if (new Set(result.categoryXp.map(row => row.categoryId)).size !== result.categoryXp.length) quizFailure("Une seule condition d’XP par catégorie est autorisée.");
  return result;
}
export const hasAvatarConditions = conditions => ["categoryXp", "ktgaRoles", "quizRoles"].some(key => conditions?.[key]?.length);
export function avatarEligibility(avatar, { user, themes, roles, categories }) {
  const conditions = avatar.conditions ?? {}, requirements = [];
  for (const row of conditions.categoryXp ?? []) {
    const current = Number(themes[row.categoryId]) || 0;
    requirements.push({ met: current >= row.minXp, label: `${categories.find(category => category.id === row.categoryId)?.name ?? "Catégorie indisponible"} : ${current} / ${row.minXp} XP` });
  }
  for (const key of ["ktgaRoles", "quizRoles"]) if (conditions[key]?.length) {
    const met = conditions[key].some(role => key === "ktgaRoles" ? Boolean(user[role]) : roles.includes(role));
    requirements.push({ met, label: conditions[key].map(role => quizAvatarRoleOptions[key].find(row => row.id === role)?.name ?? role).join(" ou ") });
  }
  return { unlocked: requirements.every(row => row.met), requirements };
}
