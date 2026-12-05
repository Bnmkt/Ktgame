import fs from "node:fs/promises";
import path from "node:path";

// Original, fixed KTGA content. No generation or external import is exposed to players.
export async function installQuizStarterContent(store, mediaLibrary, publicDirectory) {
  if (store.meta("starter-v1") || process.env.QUIZ_STARTER_CONTENT !== "1") return;
  const categories = [["quiz-maths", "Mathématiques"], ["quiz-logique", "Logique"], ["quiz-ktga", "L’univers KTGA"]];
  for (const [id, name] of categories) if (!store.categories().some(row => row.id === id)) store.saveCategory({ name }, "KTGA", id);
  const save = (key, row) => {
    const source = `Création originale KTGA — série de démarrage ${key}. Vérification : ${row.explanation}`;
    if (store.questions().some(question => question.source === source)) return;
    store.saveQuestion({ status: "published", difficulty: "easy", points: 100, verifiedAt: "2026-12-04", categoryId: "quiz-maths", ...row, source }, "KTGA");
  };
  const choices = values => values.map((value, index) => ({ id: `o${index}`, text: String(value) }));
  const qcm = (key, prompt, values, correct, explanation, categoryId = "quiz-maths") => save(key, { format: "qcm", prompt, options: choices(values), solution: { optionIds: [`o${correct}`] }, explanation, categoryId });
  for (const [a, b] of [[7, 8], [12, 9], [24, 16], [18, 7], [35, 15], [42, 18]]) qcm(`addition-${a}-${b}`, `Combien font ${a} + ${b} ?`, [a + b, a + b - 1, a + b + 2, a + b + 10], 0, `${a} + ${b} = ${a + b}.`);
  for (const [a, b] of [[6, 7], [8, 9], [12, 4], [9, 3], [5, 11], [7, 7]]) qcm(`produit-${a}-${b}`, `Quel est le produit de ${a} par ${b} ?`, [a * b + 1, a + b, a * b, a * b - 2], 2, `${a} × ${b} = ${a * b}.`);
  for (const [prompt, value, explanation] of [["Un nombre pair est divisible par deux.", true, "C’est la définition d’un entier pair."], ["Le nombre 1 est un nombre premier.", false, "Un nombre premier possède exactement deux diviseurs positifs distincts ; 1 n’en possède qu’un."], ["Un triangle possède quatre côtés.", false, "Un triangle possède trois côtés."], ["Un carré possède quatre angles droits.", true, "Un carré est un quadrilatère à quatre côtés égaux et quatre angles droits."], ["Le quart de 100 vaut 25.", true, "100 divisé par 4 vaut 25."], ["Le nombre 15 est un multiple de 4.", false, "Les multiples de 4 voisins sont 12 et 16."]]) save(`vrai-${prompt}`, { format: "boolean", prompt, solution: { value }, explanation });
  for (const [numbers, expected] of [[[9, 2, 7, 4], [2, 4, 7, 9]], [[15, 3, 10, 6], [3, 6, 10, 15]], [[100, 25, 50, 75], [25, 50, 75, 100]], [[8, 1, 16, 4], [1, 4, 8, 16]]]) save(`ordre-${numbers.join("-")}`, { format: "order", prompt: `Range ces nombres du plus petit au plus grand : ${numbers.join(", ")}.`, options: choices(numbers), solution: { optionIds: expected.map(value => `o${numbers.indexOf(value)}`) }, explanation: `L’ordre croissant est ${expected.join(", ")}.`, categoryId: "quiz-logique" });
  for (const [prompt, values, correct, explanation] of [["Sélectionne tous les nombres pairs.", [2, 3, 6, 9], [0, 2], "2 et 6 sont divisibles par deux."], ["Sélectionne tous les multiples de cinq.", [10, 12, 15, 22], [0, 2], "10 = 2 × 5 et 15 = 3 × 5."], ["Sélectionne tous les carrés parfaits.", [4, 6, 9, 12], [0, 2], "4 = 2² et 9 = 3²."], ["Sélectionne les nombres strictement supérieurs à dix.", [8, 10, 11, 14], [2, 3], "11 et 14 sont strictement supérieurs à 10."]]) save(`multiple-${prompt}`, { format: "multiple", prompt, options: choices(values), solution: { optionIds: correct.map(index => `o${index}`) }, explanation, categoryId: "quiz-logique" });
  for (const [prompt, reference, explanation] of [["Écris en chiffres le double de vingt et un.", "42", "21 × 2 = 42."], ["Combien de côtés possède un hexagone ? Réponds en chiffres.", "6", "Le préfixe hexa désigne six : un hexagone possède six côtés."], ["Quel nombre vient après 2, 4, 6, 8 dans la suite des entiers pairs ?", "10", "Chaque terme est augmenté de deux."], ["Combien de minutes contient une heure ? Réponds en chiffres.", "60", "Une heure se divise en soixante minutes."]]) save(`libre-${prompt}`, { format: "free", prompt, solution: { reference }, explanation, categoryId: "quiz-logique" });
  qcm("ktga-milo", "Quelle mascotte accompagne KT Quiz ?", ["Lucky", "Milo", "Jacky", "Nixie"], 1, "Milo est la tortue violette de KT Quiz.", "quiz-ktga");
  qcm("ktga-sans-mise", "Quel est le montant de la mise d’entrée dans KT Quiz ?", ["100 Jetons", "1 Koin", "Aucune mise", "Le choix de l’hôte"], 2, "KT Quiz se joue sans mise d’entrée.", "quiz-ktga");
  for (const [file, name, animal, answerMode] of [["milo-welcome-360.webp", "Milo", "une tortue", "qcm"], ["lucky-welcome-360.webp", "Lucky", "une chouette", "free"]]) {
    const image = await mediaLibrary.save(await fs.readFile(path.join(publicDirectory, "mascotte_assets", "ui", file)), "image/webp", `KT Quiz — ${name}`, "KTGA");
    save(`visuel-${name}`, { format: "visual", answerMode, categoryId: "quiz-ktga", mediaId: image.id,
      prompt: answerMode === "qcm" ? "Quelle mascotte KTGA apparaît sur cette image ?" : "Quel est le nom de cette mascotte KTGA ?",
      options: choices(["Milo", "Lucky", "Jacky", "Nixie"]), solution: answerMode === "qcm" ? { optionIds: ["o0"] } : { reference: name }, explanation: `${name} est ${animal} de l’univers KTGA.` });
  }
  store.setMeta("starter-v1", new Date().toISOString());
  store.updateSettings({ enabled: true }, "KTGA");
}
