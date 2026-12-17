import { randomUUID } from 'node:crypto';
import { quizReactionSeeds, quizReactionsAllowed } from '../../../client/src/features/quiz/quiz-reactions.js';
import { normalizeAvatarConditions, avatarEligibility } from './avatar-conditions.js';
import { quizInventory } from './shop.js';
import { quizFailure } from './ambiences.js';

export function attachQuizReactions(db, transaction, audit, dependencies) {
  const catalogue = () => JSON.parse(db.prepare("SELECT value FROM quiz_meta WHERE key='reactions-v1'").get()?.value ?? JSON.stringify({ revision: 0, items: quizReactionSeeds }));
  function view(user) {
    const inventory = quizInventory(user), context = { user, themes: dependencies.profile(user.id).themes ?? {}, categories: dependencies.categories(), roles: dependencies.roles(user.id) };
    return catalogue().items.filter(row => row.enabled).map(row => ({ ...row, unlocked: avatarEligibility(row, context).unlocked && (!row.requiredItemId || inventory.owned.some(item => item.id === row.requiredItemId)) }));
  }
  return {
    reactionCatalogue: catalogue, reactionsFor: view,
    saveReactions(input, actor, mediaExists) {
      return transaction(() => {
        if (!input || input.revision !== catalogue().revision) quizFailure('Les réactions ont changé. Recharge le catalogue.', 409);
        if (!Array.isArray(input.items) || input.items.length > 100) quizFailure('Catalogue de réactions invalide.');
        const text = (value, max) => { if (typeof value !== 'string' || value.length > max || /[\u0000-\u001f]/.test(value)) quizFailure('Texte de réaction invalide.'); return value.trim(); };
        const items = input.items.map(row => {
          if (!row || !/^[a-zA-Z0-9-]{1,80}$/.test(row.id) || typeof row.enabled !== 'boolean' || !Number.isSafeInteger(row.cooldownMs) || row.cooldownMs < 1000 || row.cooldownMs > 60000 || !['milo', 'midnight', 'jacky', 'nixie', 'lucky'].includes(row.character)) quizFailure('Réaction invalide.');
          const name = text(row.name, 80), mediaId = text(row.mediaId ?? '', 120), soundId = text(row.soundId ?? '', 80), requiredItemId = text(row.requiredItemId ?? '', 80);
          if (!name || mediaId && (!/^[a-f0-9]{64}\.(png|jpg|webp|gif)$/.test(mediaId) || !mediaExists(mediaId))) quizFailure('Illustration de réaction indisponible.');
          if (soundId && !db.prepare("SELECT 1 FROM quiz_presentation_media WHERE id=? AND mime LIKE 'audio/%'").get(soundId)) quizFailure('Son de réaction indisponible.');
          if (requiredItemId && !dependencies.shopCatalogue().items.some(item => item.id === requiredItemId)) quizFailure('Récompense ou article requis indisponible.');
          return { id: row.id, name, translations: { en: text(row.translations?.en ?? '', 80) }, symbol: text(row.symbol ?? '', 16), character: row.character, mediaId, soundId, requiredItemId, enabled: row.enabled, cooldownMs: row.cooldownMs, conditions: normalizeAvatarConditions(row.conditions, dependencies.categories()) };
        });
        if (new Set(items.map(row => row.id)).size !== items.length) quizFailure('Identifiants de réactions dupliqués.');
        const result = { revision: input.revision + 1, items };
        db.prepare("INSERT INTO quiz_meta VALUES('reactions-v1',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(result));
        audit(actor, 'reactions.updated', 'catalogue'); return result;
      });
    },
    sendReaction(room, user, input, at) {
      if (!room.players.some(row => row.id === user.id && !row.abandoned)) quizFailure('Seuls les participants peuvent réagir.', 403);
      if (typeof input.requestId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(input.requestId)) quizFailure('Identifiant de réaction invalide.');
      const receiptKey = `reaction:${user.id}:${input.requestId}`;
      if (Object.hasOwn(room.receipts, receiptKey)) return null;
      const previous = room.reactionReceipts?.[user.id];
      if (previous?.requestId === input.requestId) return null;
      if (!quizReactionsAllowed(room)) quizFailure('Les réactions sont suspendues pendant les réponses.', 409);
      const reaction = view(user).find(row => row.id === input.reactionId);
      if (!reaction?.unlocked) quizFailure('Cette réaction n’est pas disponible.', 403);
      if (previous && at < previous.availableAt) quizFailure('Attends avant de réagir de nouveau.', 429);
      room.receipts[receiptKey] = at;
      for (const key of Object.keys(room.receipts).slice(0, -256)) delete room.receipts[key];
      room.reactionReceipts ??= {};
      room.reactionReceipts[user.id] = { requestId: input.requestId, availableAt: at + Math.max(room.rules?.reactionCooldownMs ?? room.configuration?.rules?.reactionCooldownMs ?? 3000, reaction.cooldownMs) };
      const { id, name, translations, symbol, character, mediaId, soundId } = reaction;
      return { id: randomUUID(), playerId: user.id, at, until: at + 2500, reaction: { id, name, translations, symbol, character, mediaId, soundId } };
    },
  };
}
