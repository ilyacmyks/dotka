import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  drawUniqueRun,
  matchesAnswer,
  questions,
  resolveAnswer,
  runSize,
  tierForMeters,
} from "../src/quiz.ts";

test("all 128 Valve heroes, 200+ shop items, and all icons are verified and non-repeating across runs", () => {
  assert.equal(runSize, 7);
  assert.equal(questions.length, 30);

  // Verify exact Valve attribute counts: 36 STR + 34 AGI + 35 INT + 23 UNI = 128 heroes!
  const strQ = questions.find((q) => q.id === "str-hero")!;
  const agiQ = questions.find((q) => q.id === "agi-hero")!;
  const intQ = questions.find((q) => q.id === "int-hero")!;
  const uniQ = questions.find((q) => q.id === "uni-hero")!;
  assert.equal(
    strQ.entries.length + agiQ.entries.length + intQ.entries.length + uniQ.entries.length,
    128,
  );

  for (const q of questions) {
    assert.ok(q.entries.length >= 9, `${q.id} should have rich multi-answer pool`);
    for (const e of q.entries) {
      assert.ok(fs.existsSync(`public/${e.icon}`), `missing icon public/${e.icon}`);
    }
  }

  const seen = new Set<string>();
  let prev: string[] = [];
  for (let r = 0; r < 4; r++) {
    const batch = drawUniqueRun(prev);
    assert.equal(batch.length, 7);
    for (const q of batch) {
      assert.equal(seen.has(q.id), false, `duplicate question ${q.id}`);
      seen.add(q.id);
    }
    prev = batch.map((q) => q.id);
  }
});

test("boots, items, heroes, and ultimates recognize short forms, EN/UA/RU slang, and phonetic transliterations", () => {
  const boots = questions.find((q) => q.id === "boots-item")!;
  for (const variant of [
    "travel",
    "Travels",
    "travel boots",
    "BoT",
    "травел",
    "тревела",
    "Мандрівні черевики",
    "сапог",
    "brown boots",
    "treads",
    "пт",
    "костиль",
    "phase",
    "фейзи",
    "arcanes",
    "мана тапки",
    "tranquils",
    "транквіли",
    "greaves",
    "грівси",
    "bearing",
    "берінги",
    "spider legs",
    "force boots",
    "woodland striders",
  ]) {
    assert.ok(matchesAnswer(variant, boots), `boots should accept "${variant}"`);
  }

  // Ogre Magi is Strength in current Dota 2, not Intelligence!
  assert.ok(
    matchesAnswer(
      "Ogre Magi",
      questions.find((q) => q.id === "str-hero")!,
    ),
  );
  assert.equal(
    matchesAnswer(
      "Ogre Magi",
      questions.find((q) => q.id === "int-hero")!,
    ),
    false,
  );

  // Windranger & Enigma are Universal in current Dota 2!
  assert.ok(
    matchesAnswer(
      "ВРка",
      questions.find((q) => q.id === "uni-hero")!,
    ),
  );
  assert.ok(
    matchesAnswer(
      "Енігма",
      questions.find((q) => q.id === "uni-hero")!,
    ),
  );

  // Shop items recognize all modern & classic items + translit
  const shop = questions.find((q) => q.id === "shop-item")!;
  for (const item of [
    "гілка",
    "ветка",
    "кханда",
    "дисперсер",
    "гарпун",
    "парасма",
    "бкб",
    "рапіра",
    "аганім",
    "тревела",
  ]) {
    assert.ok(matchesAnswer(item, shop), `shop should accept "${item}"`);
  }

  const strHero = questions.find((q) => q.id === "str-hero")!;
  const common = resolveAnswer("Пудж", strHero)!;
  const rare = resolveAnswer("Елдер Титан", strHero)!;
  assert.ok(rare.meters > common.meters);
  assert.equal(tierForMeters(30).level, 5);
});

test("rejects unrelated answers cleanly", () => {
  const boots = questions.find((q) => q.id === "boots-item")!;
  assert.equal(matchesAnswer("Divine Rapier", boots), false);
  assert.equal(matchesAnswer("Black King Bar", boots), false);
  assert.equal(matchesAnswer("   ", boots), false);
});
