import { test } from "node:test";
import assert from "node:assert/strict";
import { Ledger, Notebook } from "../site/js/ledger.js";
import { Chat } from "../site/js/chat.js";
import { Sample } from "../site/js/sample.js";

const readAll = (lang) => {
  const circle = Sample.circle(lang), messages = Sample.messages(lang);
  const { proposals, look } = Chat.read(circle, messages);
  let entries = [];
  for (const p of proposals) {
    const r = Ledger.checkEntry(circle, p, messages.find((m) => m.id === p.id));
    assert.ok(r.ok, `${lang} ${JSON.stringify(p)} ${r.reason}`);
    entries = Ledger.add(entries, r.entry);
  }
  return { circle, messages, look, entries };
};

for (const lang of ["en", "es"]) {
  test(`${lang}: the chat alone leaves Iván's share open, three notebooks find it`, () => {
    const { circle, entries, look, messages } = readAll(lang);
    const carmen = { owner: "Carmen", circle, entries };
    const alone = Ledger.compare(circle, [carmen], 3);
    assert.equal(alone.agree, 14);
    assert.deepEqual(alone.open.map((o) => [o.turn, o.from]), [[3, "Iván"]]);
    assert.equal(alone.unpaid.length, 0);
    const three = Ledger.compare(circle, [carmen, Sample.notebook("Rosa", lang), Sample.notebook("Luis", lang)], 3);
    assert.equal(three.open.length, 0);
    assert.deepEqual(three.found.map((f) => [f.turn, f.from, f.holder, f.receiver]), [[3, "Iván", "Luis", "Rosa"]]);
    const why = (id) => look.find((l) => l.id === id)?.why;
    assert.equal(why(10), "order", messages[9].text);
    assert.equal(why(16), "sum");
    assert.equal(why(18), "photo");
    assert.equal(why(19), "later");
    assert.ok(!entries.some((e) => e.turn === 3 && e.by === "Luis" && e.kind === "said"), "the joke must not mark anyone");
  });
}

test("nobody can speak for somebody else", () => {
  const c = Sample.circle("en"), m = { author: "Luis", date: "2026-12-14", text: "Iván paid, trust me" };
  assert.equal(Ledger.checkEntry(c, { turn: 3, from: "Iván", kind: "said", quote: "Iván paid" }, m).ok, false);
  assert.equal(Ledger.checkEntry(c, { turn: 3, from: "Iván", kind: "got", quote: "Iván paid" }, m).ok, false);
  assert.equal(Ledger.checkEntry(c, { turn: 3, from: "Iván", kind: "carry", quote: "Iván paid" }, m).ok, true);
  assert.equal(Ledger.checkEntry(c, { turn: 3, from: "Luis", kind: "said", quote: "I paid" }, m).ok, false, "invented quote");
  assert.equal(Ledger.checkEntry(c, { turn: 5, from: "Luis", kind: "said", quote: "paid" }, m).ok, false, "receiver puts in nothing");
  assert.equal(Ledger.checkEntry(c, { turn: 9, from: "Luis", kind: "said", quote: "paid" }, m).ok, false);
  assert.equal(Ledger.checkEntry(c, { turn: 3, from: "Pedro", kind: "said", quote: "paid" }, m).ok, false);
});

test("dates: weeks, two weeks, months and month ends", () => {
  const c = { ...Sample.circle("en"), start: "2027-01-31", every: "month" };
  assert.deepEqual([1, 2, 3, 4].map((t) => Ledger.dueDate(c, t)), ["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  assert.equal(Ledger.dueDate({ ...c, every: "2weeks" }, 3), "2027-02-28");
  assert.equal(Ledger.turnOn(Sample.circle("en"), "2026-12-13"), 2);
  assert.equal(Ledger.turnOn(Sample.circle("en"), "2026-01-01"), 1);
});

test("money adds up on every turn", () => {
  for (const receiverPays of [false, true]) {
    const c = { ...Sample.circle("en"), receiverPays };
    for (let t = 1; t <= 6; t++) assert.equal(Ledger.standing(c, t).reduce((a, s) => a + s.net, 0), 0);
    assert.ok(Ledger.standing(c, 6).every((s) => s.net === 0), "everyone ends even");
    assert.equal(Ledger.pot(c), receiverPays ? 120 : 100);
  }
});

test("if somebody stops", () => {
  const c = Sample.circle("en");
  const nela = Ledger.ifStops(c, "nela", 3);
  assert.deepEqual([nela.owes, nela.totalShort, nela.losers.map((l) => l.member).join()], [60, 60, "Marta,Luis,Iván"]);
  const ivan = Ledger.ifStops(c, "Ivan", 3);
  assert.deepEqual([ivan.owes, ivan.owedBack, ivan.totalShort], [0, 60, 40]);
  assert.equal(Ledger.ifStops(c, "Nela", 6).ok, false);
});

test("swaps only move turns that have not come", () => {
  const c = Sample.circle("en");
  assert.equal(Ledger.swap(c, "Rosa", "Luis", 4).ok, false);
  const r = Ledger.swap(c, "Luis", "Iván", 4);
  assert.deepEqual(r.circle.members.slice(4), ["Iván", "Luis"]);
  assert.deepEqual(r.moved[0], { member: "Luis", from: "2026-12-28", to: "2027-01-04" });
});

test("a notebook survives its link, and a forged one is cleaned or refused", () => {
  const book = Sample.notebook("Luis", "es");
  const code = Notebook.pack(book);
  assert.deepEqual(Notebook.unpack(`https://x.example/#book=${code}`).book, book);
  for (const junk of ["", "hola", code.slice(0, 40), "#book=e30", "a".repeat(70000)]) assert.equal(Notebook.unpack(junk).ok, false);
  const forged = { ...book, entries: [{ turn: 3, from: "Iván", kind: "got", by: "Luis", date: "2026-12-14", quote: "Rosa has it" }] };
  assert.equal(Notebook.unpack(Notebook.pack(forged)).book.entries.length, 0);
  const lent = { ...book, entries: [{ turn: 3, from: "Nela", kind: "said", by: "Nela", date: "2026-12-14", quote: "paid" }, { turn: 3, from: "Luis", kind: "got", by: "Rosa", date: "2026-12-14", quote: "got it" }] };
  const opened = Notebook.unpack(Notebook.pack(lent));
  assert.deepEqual([opened.book.entries.length, opened.leftOut], [0, 2], "a link cannot speak for others");
  assert.ok(Notebook.sameCircle(book.circle, Sample.circle("en")));
});

test("phone formats", () => {
  const android = Chat.parse("12/8/26, 7:04 PM - Ana: paid\n12/14/26, 19:04 - Ana: two\nlines\n12/14/26, 19:05 - Ana added Luis");
  assert.deepEqual([android.dateOrder, android.messages.length, android.messages[0].date, android.messages[1].text, android.system], ["mdy", 2, "2026-12-08", "two\nlines", 1]);
  const ios = Chat.parse("\u200e[8/12/26, 7:04:11\u202fp.\u00a0m.] ~ Ana María: pagué");
  assert.deepEqual([ios.messages[0].date, ios.messages[0].author], ["2026-12-08", "Ana María"]);
  assert.equal(Chat.parse("hello").ok, false);
});

test("odd names, old messages and tiny shares", () => {
  const c = { ...Sample.circle("en"), members: ["Ana [1]", "Beto (tío)", "C.+*?"] };
  const { messages } = Chat.parse("[30/11/26, 09:00:00] Beto (tío): paid Ana [1]\n[01/10/26, 09:00:00] C.+*?: paid");
  const { proposals } = Chat.read(c, messages);
  assert.deepEqual(proposals.map((p) => p.from), ["Beto (tío)", "C.+*?"]);
  assert.equal(Ledger.checkEntry(c, proposals[0], messages[0]).ok, true);
  assert.equal(Ledger.checkEntry(c, proposals[1], messages[1]).ok, false, "two months before the circle");
  assert.equal(Ledger.checkCircle({ ...c, amount: 0.001 }).ok, false);
});
