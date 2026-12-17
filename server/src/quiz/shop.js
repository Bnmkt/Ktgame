import { randomUUID } from "node:crypto";
import { quizFailure } from "./ambiences.js";
import { normalizeAvatarConditions, avatarEligibility } from "./avatar-conditions.js";

export const quizShopTypes = ["avatar", "nameplate", "title"];
export const quizInventory = user => user?.quizCosmetics ?? { owned: [], equipped: {} };
export function quizEquipped(user) {
  const inventory = quizInventory(user);
  return Object.fromEntries(quizShopTypes.map(type => [type, inventory.owned.find(row => row.id === inventory.equipped[type] && row.type === type) ?? null]));
}
export function normalizeQuizShop(input, previous, categories, mediaExists) {
  if (!input || input.revision !== previous.revision) quizFailure("La boutique a changé. Recharge les articles.", 409);
  if (!Array.isArray(input.items) || input.items.length > 200) quizFailure("Catalogue Quiz invalide.");
  const text = (value, max, required = false) => {
    if (typeof value !== "string" || value.length > max || /[\u0000-\u001f]/.test(value) || required && !value.trim()) quizFailure("Texte d’article invalide.");
    return value.trim();
  };
  const items = input.items.map(row => {
    if (!row || !quizShopTypes.includes(row.type) || typeof row.enabled !== "boolean" || !Number.isSafeInteger(row.price) || row.price < 0 || row.price > 10000000) quizFailure("Type, prix ou disponibilité invalide.");
    const id = row.id || randomUUID();
    if (!/^[a-zA-Z0-9-]{1,80}$/.test(id)) quizFailure("Identifiant d’article invalide.");
    if (previous.items.some(item => item.id === id && item.type !== row.type)) quizFailure("Le type d’un article existant ne peut pas changer.");
    const mediaId = row.mediaId || "", character = row.character || "milo";
    if (mediaId && (!/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(mediaId) || !mediaExists(mediaId))) quizFailure("Illustration indisponible.");
    if (!["milo", "midnight", "jacky", "nixie", "lucky"].includes(character)) quizFailure("Mascotte inconnue.");
    const colors = [row.color || "#192F67", row.accent || "#FFD276"];
    if (colors.some(color => typeof color !== "string" || !/^#[a-f0-9]{6}$/i.test(color))) quizFailure("Couleur de plaque invalide.");
    return { id, type: row.type, enabled: row.enabled, price: row.price, name: text(row.name, 80, true), description: text(row.description ?? "", 300),
      mediaId, character, color: colors[0], accent: colors[1], title: text(row.title ?? "", 40, row.type === "title"), conditions: normalizeAvatarConditions(row.conditions, categories) };
  });
  if (new Set(items.map(row => row.id)).size !== items.length) quizFailure("Identifiants d’articles dupliqués.");
  return { revision: previous.revision + 1, items };
}
export function quizShopView(catalogue, user, context) {
  const inventory = quizInventory(user);
  return { revision: catalogue.revision, balance: user.tokens, items: catalogue.items.filter(row => row.enabled).map(row => ({ ...row, ...avatarEligibility(row, { ...context, user }), owned: inventory.owned.some(item => item.id === row.id) })), inventory };
}
// The caller commits both this inventory and the common Jeton debit in one main-database transaction.
export function buyQuizItem(catalogue, user, input, context, debit) {
  if (!user || user.guest || user.active === false) quizFailure("Un compte actif est nécessaire.", 403);
  const owned = quizInventory(user).owned.find(row => row.id === input.itemId);
  if (owned) return owned;
  if (input.revision !== catalogue.revision) quizFailure("Le catalogue ou le prix a changé. Recharge la boutique.", 409);
  const item = catalogue.items.find(row => row.enabled && row.id === input.itemId);
  if (!item) quizFailure("Article Quiz indisponible.", 404);
  if (!avatarEligibility(item, { ...context, user }).unlocked) quizFailure("Les conditions de cet article ne sont pas remplies.", 403);
  if (!Number.isSafeInteger(user.tokens) || user.tokens < item.price) quizFailure("Jetons insuffisants.");
  debit(item.price, item.id);
  user.quizCosmetics ??= { owned: [], equipped: {} };
  const snapshot = { ...structuredClone(item), acquiredAt: new Date().toISOString() };
  user.quizCosmetics.owned.push(snapshot);
  return snapshot;
}
export function equipQuizItem(user, input) {
  if (!user || user.guest || user.active === false) quizFailure("Un compte actif est nécessaire.", 403);
  if (!quizShopTypes.includes(input.type)) quizFailure("Type d’équipement invalide.");
  user.quizCosmetics ??= { owned: [], equipped: {} };
  if (input.itemId !== "" && !user.quizCosmetics.owned.some(row => row.id === input.itemId && row.type === input.type)) quizFailure("Cet article ne t’appartient pas.", 403);
  user.quizCosmetics.equipped[input.type] = input.itemId;
  return quizInventory(user);
}

// Called inside the existing main-account transaction. Ownership itself is the durable receipt.
export function grantQuizCosmetic(user, grant) {
  if (!user || user.guest || user.active === false) return null;
  if (!grant || grant.userId !== user.id || !quizShopTypes.includes(grant.item?.type) || !grant.item.id) quizFailure("Récompense Quiz invalide.");
  user.quizCosmetics ??= { owned: [], equipped: {} };
  const previous = user.quizCosmetics.owned.find(item => item.id === grant.item.id);
  if (previous) return previous;
  const item = { ...structuredClone(grant.item), acquiredAt: new Date(grant.at).toISOString(), grantId: grant.id, distinctionId: grant.distinctionId };
  user.quizCosmetics.owned.push(item); return item;
}
