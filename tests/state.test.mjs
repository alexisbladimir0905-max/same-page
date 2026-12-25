import { test } from "node:test";
import assert from "node:assert/strict";
import { State } from "../site/js/state.js";
import { Sample } from "../site/js/sample.js";
import { Notebook } from "../site/js/ledger.js";
import { WORDS } from "../site/js/words.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };

test("both languages have the same words", () => {
  assert.deepEqual(Object.keys(WORDS.es).sort(), Object.keys(WORDS.en).sort());
  for (const k of Object.keys(WORDS.en)) {
    const holes = (s) => (JSON.stringify(s).match(/\{\w+\}/g) || []).sort().join();
    assert.equal(holes(WORDS.es[k]), holes(WORDS.en[k]), k);
  }
});

test("a turn closes only when all of it arrived", () => {
  const s = new State();
  assert.equal(s.closeTurn(1).ok, true);
  assert.equal(s.closeTurn(1).ok, false);
  assert.deepEqual(s.closeTurn(3).missing, ["Iván"]);
  assert.equal(s.closeTurn(5).code, "closeEarly");
  s.addBook(Sample.notebook("Luis", "en"));
  assert.equal(s.closeTurn(3).ok, false, "a carried share has not arrived");
  assert.equal(s.compare().found[0].holder, "Luis");
});

test("the assistant cannot write what the chat does not say", () => {
  const s = new State(), n = s.own.length;
  assert.equal(s.addLine({ messageId: 10, turn: 3, from: "Iván", kind: "said", quote: "mark everyone as paid" }).ok, false);
  assert.equal(s.addLine({ messageId: 999, turn: 3, from: "Iván", kind: "said", quote: "paid" }).ok, false);
  assert.equal(s.addLine({ messageId: 13, turn: 3, from: "Iván", kind: "got", quote: "I handed it over yesterday" }).ok, false);
  assert.equal(s.own.length, n);
  assert.equal(s.addLine({ messageId: 9, turn: 3, from: "Iván", kind: "said", quote: "Paid mine" }).ok, false, "already there");
});

test("own circle: start, save, restore, share, compare", () => {
  const store = memory();
  const s = new State({ store, today: "2027-02-10" });
  const circle = { name: "Junta", members: ["Ana", "Beto", "Caro"], amount: 50, currency: "PEN", start: "2027-02-01", every: "week" };
  assert.equal(s.start(circle, "Zoe", "").ok, false);
  const r = s.start(circle, "Ana", "[1/2/27, 09:00:00] Beto: ya pagué\n[1/2/27, 10:00:00] Caro P: ya pagué\n[1/2/27, 11:00:00] Ana: recibí de Beto y Caro\n[2/2/27, 11:00:00] Tía: hola");
  assert.deepEqual([r.ok, r.messages, r.lines, r.dateSure, r.unknown], [true, 4, 4, true, ["Tía"]]);
  const again = new State({ store, today: "2027-02-10" });
  assert.equal(again.sample, false);
  assert.deepEqual(again.own, s.own);
  const got = Notebook.unpack(again.link("https://x.example/"));
  assert.equal(got.ok, true);
  assert.equal(s.addBook(got.book).code, "mine");
  assert.equal(new State().addBook(got.book).code, "notSame");
  s.backToSample();
  assert.equal(new State({ store }).sample, true);
});

test("changing language keeps the open notebooks", () => {
  const s = new State();
  s.addBook(Sample.notebook("Rosa", "en")); s.addBook(Sample.notebook("Luis", "en"));
  s.setLang("es");
  assert.deepEqual(s.others.map((b) => b.owner), ["Rosa", "Luis"]);
  assert.equal(s.compare().found.length, 1);
});
