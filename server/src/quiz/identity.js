import { quizFormats } from "../../../client/src/features/quiz/catalog.js";
import { quizEquipped, quizInventory } from "./shop.js";
import { normalizeAvatarConditions, hasAvatarConditions, avatarEligibility } from "./avatar-conditions.js";
import { randomUUID } from "node:crypto";
import { quizFailure } from "./ambiences.js";

const characters = ["milo", "midnight", "jacky", "nixie", "lucky"];
export const defaultQuizAvatars = characters.map((character, index) => ({ id: `builtin-${character}`, name: ["Milo", "Midnight", "Jacky", "Nixie", "Lucky"][index], character, mediaId: "", enabled: true }));
export function attachQuizIdentity(db, transaction, event, { categories, profile }) {
  db.exec("CREATE TABLE IF NOT EXISTS quiz_public_profiles(user_id TEXT PRIMARY KEY,data TEXT NOT NULL)");
  const catalogue = () => JSON.parse(db.prepare("SELECT value FROM quiz_meta WHERE key='avatar-catalogue-v1'").get()?.value ?? JSON.stringify({ revision: 0, items: defaultQuizAvatars }));
  const read = id => JSON.parse(db.prepare("SELECT data FROM quiz_public_profiles WHERE user_id=?").get(id)?.data ?? "{}");
  const available = user => {
    const context = { user, themes: profile(user.id).themes ?? {}, categories: categories(), roles: JSON.parse(db.prepare("SELECT roles FROM quiz_roles WHERE user_id=?").get(user.id)?.roles ?? "[]") };
    return [...catalogue().items.filter(row => row.enabled).map(row => ({ ...row, ...avatarEligibility(row, context) })), ...quizInventory(user).owned.filter(row => row.type === "avatar").map(row => ({ ...row, id: `shop-${row.id}`, enabled: true, unlocked: true, requirements: [] }))];
  };
  const identity = user => {
    const saved = read(user.id), items = available(user).filter(row => row.unlocked);
    const equipped = quizEquipped(user);
    const avatar = items.find(row => row.id === `shop-${equipped.avatar?.id}`) ?? items.find(row => row.id === saved.avatarId && row.enabled) ?? items.find(row => row.enabled) ?? defaultQuizAvatars[0];
    return { title: equipped.title?.title ?? "", nameplate: equipped.nameplate ? Object.fromEntries(["id","name","color","accent","mediaId"].map(key => [key,equipped.nameplate[key]])) : null, displayName: saved.displayName || user.profile?.displayName || user.pseudo || "Joueur", bio: saved.bio || "", sharedBio: user.profile?.bio || "", favoriteTopics: saved.favoriteTopics || "", favoriteFormats: saved.favoriteFormats || [], avatar: { id: avatar.id, character: avatar.character, mediaId: avatar.mediaId, name: avatar.name } };
  };
  return {
    quizStatisticsVisibility: id => read(id).statsVisibility ?? "public",
    saveQuizStatisticsPrivacy(user, input) {
      if (!user || user.guest || user.active === false) quizFailure("Un compte joueur actif est nécessaire.",403);
      if (!input || Object.keys(input).some(key=>key!=="visibility") || !["public","friends","private"].includes(input.visibility)) quizFailure("Confidentialité invalide.");
      const saved={...read(user.id),statsVisibility:input.visibility};
      transaction(()=>{db.prepare("INSERT INTO quiz_public_profiles VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data").run(user.id,JSON.stringify(saved));event(user.id,"statistics.privacy.updated",user.id,{visibility:input.visibility});});
      return {visibility:saved.statsVisibility};
    },
    avatarCatalogue: catalogue, quizIdentity: identity, availableQuizAvatars: available,
    saveQuizIdentity(user, input) {
      if (!user || user.guest || user.active === false) quizFailure("Un compte joueur actif est nécessaire.", 403);
      if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some(key => !["displayName", "bio", "avatarId", "favoriteTopics", "favoriteFormats"].includes(key))) quizFailure("Profil Quiz invalide.");
      const current = read(user.id);
      for (const [key, max] of [["displayName", 40], ["bio", 300], ["favoriteTopics", 140]]) if (Object.hasOwn(input, key)) {
        if (typeof input[key] !== "string" || input[key].length > max || /[\u0000-\u001f]/.test(input[key])) quizFailure("Texte de profil invalide.");
        current[key] = input[key].trim();
      }
      if (Object.hasOwn(input, "favoriteFormats")) {
        if (!Array.isArray(input.favoriteFormats) || input.favoriteFormats.length > quizFormats.length || input.favoriteFormats.some(id => !quizFormats.some(row => row.id === id)) || new Set(input.favoriteFormats).size !== input.favoriteFormats.length) quizFailure("Formats préférés invalides.");
        current.favoriteFormats = [...input.favoriteFormats];
      }
      if (Object.hasOwn(input, "avatarId")) {
        if (!available(user).some(row => row.id === input.avatarId && row.enabled)) quizFailure("Cet avatar n’est plus disponible.", 409);
        if (!available(user).some(row => row.id === input.avatarId && row.unlocked)) quizFailure("Les conditions de cet avatar ne sont pas encore remplies.", 403);
        current.avatarId = input.avatarId;
      }
      transaction(() => { db.prepare("INSERT INTO quiz_public_profiles VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data").run(user.id, JSON.stringify(current)); event(user.id, "profile.updated", user.id); });
      return identity(user);
    },
    saveAvatarCatalogue(input, actor, mediaExists) {
      if (!input || !Array.isArray(input.items) || input.items.length > 120 || input.revision !== catalogue().revision) quizFailure("Catalogue modifié : recharge la page.", 409);
      const items = input.items.map(row => {
        if (!row || typeof row.name !== "string" || !row.name.trim() || row.name.length > 80 || typeof row.enabled !== "boolean") quizFailure("Avatar invalide.");
        const id = row.id || randomUUID(), character = row.character || "", mediaId = row.mediaId || "";
        if (!/^[a-zA-Z0-9-]{1,80}$/.test(id) || (character && !characters.includes(character)) || (!character && !mediaId)) quizFailure("Illustration d’avatar invalide.");
        if (mediaId && (!/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(mediaId) || !mediaExists(mediaId))) quizFailure("Image indisponible dans la médiathèque.");
        return { id, name: row.name.trim(), character, mediaId, enabled: row.enabled, conditions: normalizeAvatarConditions(row.conditions, categories()) };
      });
      if (new Set(items.map(row => row.id)).size !== items.length || !items.some(row => row.enabled)) quizFailure("Conserve au moins un avatar actif et des identifiants uniques.");
      if (!items.some(row => row.enabled && !hasAvatarConditions(row.conditions))) quizFailure("Conserve au moins un avatar actif sans condition pour tous les joueurs.");
      return transaction(() => { const result = { revision: input.revision + 1, items }; db.prepare("INSERT INTO quiz_meta VALUES('avatar-catalogue-v1',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(result)); event(actor, "avatars.updated", "catalogue"); return result; });
    }
  };
}
