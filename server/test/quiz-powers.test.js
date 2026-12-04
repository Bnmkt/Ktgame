import assert from "node:assert/strict";
import test from "node:test";
import { defaultQuizRules, normalizeQuizRules, distributeQuizQuestions } from "../src/quiz/settings.js";
import { confirmQuizPower, resolveQuizPowers, scoreQuizPowerQuestion } from "../src/quiz/powers.js";
import { quizPowers } from "../../client/src/features/quiz/catalog.js";

const question = { format: "qcm", points: 100 }, normalDurationMs = 20000;
const players = () => ["a", "b", "c", "d"].map(id => ({ id, inventory: quizPowers.map(power => power.id), score: 1000, elapsedMs: 4000, accuracy: 1, seriesActive: false, seriesLength: 0 }));
const play = (playerId, powerId, targetId = "a") => ({ playerId, powerId, targetId });
const resolve = (plays, rows = players(), rules = defaultQuizRules) => resolveQuizPowers({ players: rows, plays, question, rules, normalDurationMs });
const score = (plays, rows = players(), rules = defaultQuizRules, multipliers = []) => scoreQuizPowerQuestion({ question, players: rows, rules, normalDurationMs, multipliers, effects: resolve(plays, rows, rules) });

test("power confirmation consumes exactly one card, locks its choice and enforces targets and silence", () => {
  const rows = players(), original = structuredClone(rows);
  const result = confirmQuizPower({ player: rows[0], powerId: "sabotage", targetId: "b", players: rows, question, rules: defaultQuizRules });
  assert.equal(result.inventory.includes("sabotage"), false); assert.deepEqual(rows, original);
  for (const patch of [{ targetId: "a" }, { targetId: "unknown" }, { existingPlay: result.play }, { player: { ...rows[0], silenced: true } }, { powerId: "unknown" }]) assert.throws(() => confirmQuizPower({ player: rows[0], powerId: "sabotage", targetId: "b", players: rows, question, rules: defaultQuizRules, ...patch }), { status: 400 });
  assert.throws(() => confirmQuizPower({ player: rows[0], powerId: "shuffle", targetId: "b", players: rows, question: { format: "free" }, rules: defaultQuizRules }), { status: 400 });
});

test("shield blocks all attacks of the first type and preserves other types", () => {
  const result = resolve([play("b", "sabotage"), play("c", "curse"), play("d", "sabotage"), play("a", "shield")]);
  assert.equal(result.a.durationMs, 20000); assert.equal(result.a.cursed, true);
  assert.deepEqual(result.a.attacks.map(row => row.blocked), [true, false, true]);
  assert.equal(result.a.shieldType, "sabotage");
});

test("purification prevents every negative attack, including next-question silence", () => {
  for (const id of ["sabotage", "shuffle", "silence", "curse"]) {
    const result = resolve([play("a", "purification"), play("b", id)]).a;
    assert.equal(result.durationMs, 20000); assert.equal(result.silenceNext, false);
    assert.equal(result.shuffled, false); assert.equal(result.cursed, false); assert.equal(result.attacks[0].blocked, true);
  }
});

test("sabotage does not stack; extra time follows sabotage with minimum and ceiling", () => {
  assert.equal(resolve([play("b", "sabotage"), play("c", "sabotage")]).a.durationMs, 14000);
  assert.equal(resolve([play("a", "extra-time"), play("b", "sabotage")]).a.durationMs, 19000);
  assert.equal(resolve([play("a", "extra-time")]).a.durationMs, 25000);
  const rules = normalizeQuizRules({ powers: { sabotage: { ratio: 1 } } });
  assert.equal(resolve([play("b", "sabotage")], players(), rules).a.durationMs, 5000);
});

test("counterattack penalizes each distinct attacker while their original effects remain", () => {
  const result = resolve([play("a", "counter"), play("b", "sabotage"), play("c", "silence"), play("d", "shuffle")]);
  assert.equal(result.a.durationMs, 14000); assert.equal(result.a.silenceNext, true); assert.equal(result.a.shuffled, true);
  for (const id of ["b", "c", "d"]) assert.equal(result[id].counterPenalty, 25);
});

test("curse applies on error and absence but not a partial answer", () => {
  for (const [accuracy, expected] of [[1, 0], [0.5, 0], [0, 50]]) {
    const rows = players(); rows[0].accuracy = accuracy;
    assert.equal(score([play("b", "curse")], rows)[0].penaltyPoints, expected);
  }
});

test("streak starts with this card, persists on full success and ends on partial or absent answers", () => {
  const first = score([play("a", "streak")])[0]; assert.equal(first.bonusPoints, 10); assert.equal(first.seriesLength, 1);
  const rows = players(); Object.assign(rows[0], { seriesActive: true, seriesLength: 1 });
  assert.equal(score([], rows)[0].bonusPoints, 20);
  rows[0].accuracy = 0.5; const partial = score([], rows)[0];
  assert.equal(partial.bonusPoints, 0); assert.equal(partial.seriesActive, false);
  assert.equal(score([], players())[0].bonusPoints, 0);
});

test("catch-up freezes the initial standings and concentration requires complete accuracy", () => {
  const rows = players(); rows[0].score = 700;
  assert.equal(score([play("a", "catch-up")], rows)[0].bonusPoints, 30);
  rows[0].score = 0; assert.equal(score([play("a", "catch-up")], rows)[0].bonusPoints, 100);
  rows[0].accuracy = 0.5; assert.equal(score([play("a", "catch-up")], rows)[0].bonusPoints, 0);
  assert.equal(score([play("a", "focus")])[0].bonusPoints, 20);
  assert.equal(score([play("a", "focus")], rows)[0].bonusPoints, 0);
});

test("both risks require complete success, never multiply one another, and a failure loses B", () => {
  for (const [id, multiplier] of [["double", 2], ["all-in", 3]]) {
    assert.equal(score([play("a", id)], players(), defaultQuizRules, [2])[0].multipliedPoints, 98 * multiplier);
    const rows = players(); rows[0].accuracy = 0.5;
    const result = score([play("a", id)], rows)[0];
    assert.equal(result.delta, -100); assert.equal(result.multipliedPoints, 0);
  }
});

test("duels award the better result; bounty only rewards its caster; exact ties give no bonus", () => {
  const rows = players(); rows[1].elapsedMs = 2000;
  const duel = score([play("a", "duel", "b")], rows);
  assert.equal(duel[0].bonusPoints, 0); assert.equal(duel[1].bonusPoints, 50);
  assert.equal(score([play("a", "bounty", "b")], rows)[1].bonusPoints, 0);
  rows[0].elapsedMs = 1000;
  assert.equal(score([play("a", "bounty", "b")], rows)[0].bonusPoints, 75);
  assert.equal(score([play("a", "duel", "b")], players())[0].bonusPoints, 0);
  rows[0].accuracy = 0.5; assert.equal(score([play("a", "duel", "b")], rows)[1].bonusPoints, 50);
});

test("rules validate numeric limits, preserve defaults, isolate snapshots and divide rounds", () => {
  const rules = normalizeQuizRules({ durations: { qcm: 30000 }, powers: { focus: { ratio: 0.3 } } });
  assert.equal(rules.powers.focus.ratio, 0.3); assert.equal(defaultQuizRules.powers.focus.ratio, 0.2);
  assert.equal(rules.durations.free, 30000); assert.equal(defaultQuizRules.durations.qcm, 20000);
  for (const input of [{ inventorySize: 9 }, { offeredCards: 99 }, { rounds: 21 }, { speedWeight: 2 }, { powers: { focus: { ratio: -1 } } }, { powers: { unknown: {} } }, { powers: { shuffle: { intervalMs: 0 } } }, { durations: { qcm: 1 } }]) assert.throws(() => normalizeQuizRules(input), { status: 400 });
  assert.deepEqual(distributeQuizQuestions(22, 4), [6, 6, 5, 5]);
  assert.deepEqual(distributeQuizQuestions(20, 4), [5, 5, 5, 5]);
});
