export const quizReactionSeeds = [
  ['bravo', 'Bravo', 'Bravo', '👏'], ['well-played', 'Bien joué', 'Well played', '🏆'], ['thanks', 'Merci', 'Thank you', '💛'], ['incredible', 'Incroyable', 'Incredible', '🤩'],
  ['laugh', 'Mort de rire', 'Laughing', '😂'], ['rage', 'Rage', 'Rage', '😤'], ['surprise', 'Surprise', 'Surprise', '😲'], ['sad', 'Tristesse', 'Sadness', '😢'],
  ['thinking', 'Réflexion', 'Thinking', '🤔'], ['suspect', 'Suspect', 'Suspicious', '🧐'], ['oops', 'Oups', 'Oops', '😅'], ['sorry', 'Désolé', 'Sorry', '🙏'],
  ['easy', 'Trop facile', 'Too easy', '😎'], ['help', 'Au secours', 'Help', '🆘'], ['revenge', 'Vengeance', 'Revenge', '⚡'], ['applause', 'Applaudissements', 'Applause', '🎉'],
].map(([id, name, english, symbol]) => ({ id, name, translations: { en: english }, symbol, character: 'milo', mediaId: '', soundId: '', enabled: true, cooldownMs: 3000, conditions: {}, requiredItemId: '' }));

export function quizReactionsAllowed(room) {
  if (!room || (room.reactionsEnabled ?? room.rules?.reactionsEnabled ?? room.configuration?.rules?.reactionsEnabled) === false) return false;
  if (room.pause?.startedAt != null) return true;
  if (['waiting', 'finished', 'cancelled'].includes(room.status)) return true;
  return room.status === 'playing' && (room.phase !== 'question' || ['correction', 'complete'].includes(room.session?.phase));
}
