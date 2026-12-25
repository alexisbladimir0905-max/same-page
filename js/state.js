// What this notebook holds, and every operation on it. The page's buttons and the
// assistant's actions call the same methods, so there is one set of rules.
import { Ledger, Notebook } from "./ledger.js";
import { Chat } from "./chat.js";
import { Sample } from "./sample.js";

const KEY = "same-page-notebook-1";

export class State extends EventTarget {
  constructor({ lang = "en", store = null, today = null } = {}) {
    super();
    this.store = store;
    this.lang = lang;
    this.realToday = today || new Date().toISOString().slice(0, 10);
    this.version = 0;
    if (!this.restore()) this.loadSample();
  }

  changed() {
    this.version++;
    this.save();
    this.dispatchEvent(new Event("change"));
  }

  get today() { return this.sample ? Sample.TODAY : this.realToday; }
  get currentTurn() { return Ledger.turnOn(this.circle, this.today); }
  /** Lines from every open notebook together. */
  get entries() { return this.allBooks().flatMap((b) => b.entries.map((e) => ({ ...e, book: b.owner }))); }

  loadSample() {
    this.sample = true;
    this.circle = Sample.circle(this.lang);
    this.owner = Sample.OWNER;
    this.messages = Sample.messages(this.lang);
    this.others = [];
    this.closed = [];
    this.own = this.readLines();
  }

  readLines() {
    const { proposals, look } = Chat.read(this.circle, this.messages);
    this.look = look;
    let lines = [];
    for (const p of proposals) {
      const r = Ledger.checkEntry(this.circle, p, this.message(p.id));
      if (r.ok) lines = Ledger.add(lines, { ...r.entry, messageId: p.id, reader: "code" });
    }
    return lines;
  }

  message(id) { return this.messages.find((m) => m.id === id); }
  book() { return { owner: this.owner, circle: this.circle, entries: this.own }; }
  allBooks() { return [this.book(), ...this.others]; }

  setLang(lang) {
    this.lang = lang === "es" ? "es" : "en";
    if (this.sample) {
      const open = this.others.map((b) => b.owner);
      this.loadSample();
      this.others = open.map((o) => Sample.notebook(o, this.lang));
    }
    this.changed();
  }

  /** Start a notebook from the visitor's own circle and chat. */
  start(circle, owner, chatText) {
    const c = Ledger.checkCircle(circle);
    if (!c.ok) return c;
    const who = Ledger.findMember(c.circle, owner);
    if (!who) return { ok: false, reason: "The notebook's owner must be one of the people in the circle." };
    let parsed = { messages: [], dateSure: true, dateOrder: "dmy" };
    if (String(chatText || "").trim()) {
      parsed = Chat.parse(chatText, c.circle);
      if (!parsed.ok) return parsed;
    }
    const people = Chat.people(c.circle, parsed.messages);
    const names = new Map(people.map((p) => [p.author, p.member]));
    this.sample = false;
    this.circle = c.circle;
    this.owner = who;
    this.messages = parsed.messages.map((m) => ({ ...m, author: names.get(m.author) || m.author }));
    this.others = [];
    this.closed = [];
    this.own = this.readLines();
    this.changed();
    return { ok: true, messages: this.messages.length, lines: this.own.length, dateSure: parsed.dateSure, dateOrder: parsed.dateOrder, unknown: people.filter((p) => !p.member).map((p) => p.author) };
  }

  backToSample() { this.loadSample(); this.changed(); return { ok: true }; }

  /** Write one line that rests on a message in the chat. */
  addLine({ messageId, turn, from, kind, quote }) {
    if (this.closed.includes(Number(turn))) return { ok: false, reason: `Turn ${turn} is closed.` };
    const r = Ledger.checkEntry(this.circle, { turn, from, kind, quote }, this.message(messageId));
    if (!r.ok) return r;
    const next = Ledger.add(this.own, { ...r.entry, messageId, reader: "assistant" });
    if (next === this.own) return { ok: false, reason: "That line is already in the notebook." };
    this.own = next;
    this.changed();
    return { ok: true, line: r.entry, turn: this.turnView(r.entry.turn) };
  }

  removeLine(index) {
    const line = this.own[index];
    if (!line) return { ok: false, reason: "There is no such line." };
    if (this.closed.includes(line.turn)) return { ok: false, reason: `Turn ${line.turn} is closed.` };
    this.own = this.own.filter((_, i) => i !== index);
    this.changed();
    return { ok: true, line };
  }

  restoreLine(line) { this.own = Ledger.add(this.own, line); this.changed(); return { ok: true }; }

  /** Lay another person's notebook next to this one. */
  addBook(book) {
    if (Ledger.key(book.owner) === Ledger.key(this.owner)) return { ok: false, code: "mine", reason: "That is this notebook's own owner." };
    if (!Notebook.sameCircle(this.circle, book.circle)) return { ok: false, code: "notSame", reason: "That notebook is about a different circle." };
    this.others = [...this.others.filter((b) => b.owner !== book.owner), book];
    this.changed();
    return { ok: true, owner: book.owner, lines: book.entries.length, comparison: this.compare() };
  }

  closeBook(owner) { this.others = this.others.filter((b) => b.owner !== owner); this.changed(); return { ok: true }; }

  compare() { return Ledger.compare(this.circle, this.allBooks(), this.currentTurn); }
  turnView(turn) { return Ledger.turn(this.circle, this.entries, turn); }

  /** A turn closes only when every share is written down as received. */
  checkClose(turn) {
    if (!Number.isInteger(turn) || turn < 1 || turn > this.circle.members.length) return { ok: false, reason: `Turns go from 1 to ${this.circle.members.length}.` };
    if (this.closed.includes(turn)) return { ok: false, reason: `Turn ${turn} is already closed.` };
    if (turn > this.currentTurn) return { ok: false, code: "closeEarly", turn, reason: `Turn ${turn} has not come yet.` };
    const v = this.turnView(turn);
    const missing = v.shares.filter((s) => s.state !== "got").map((s) => s.from);
    if (missing.length) return { ok: false, code: "closeNo", turn, missing, reason: `Turn ${turn} cannot be closed: ${missing.join(", ")} still open.` };
    return { ok: true, turn, receiver: v.receiver, pot: v.pot };
  }

  closeTurn(turn) {
    const c = this.checkClose(turn);
    if (!c.ok) return c;
    this.closed = [...this.closed, turn];
    this.changed();
    return c;
  }

  swap(a, b) {
    const r = Ledger.swap(this.circle, a, b, this.currentTurn);
    if (!r.ok) return r;
    const touched = new Set(r.moved.map((m) => r.circle.members.indexOf(m.member) + 1));
    if (this.entries.some((e) => touched.has(e.turn))) return { ok: false, reason: "One of those turns already has payments written down." };
    this.circle = r.circle;
    this.others = [];
    this.changed();
    return { ok: true, moved: r.moved };
  }

  link(base) { return `${base.split("#")[0]}#book=${Notebook.pack(this.book())}`; }

  save() {
    if (!this.store) return;
    try {
      if (this.sample) this.store.removeItem(KEY);
      else this.store.setItem(KEY, JSON.stringify({ circle: this.circle, owner: this.owner, messages: this.messages, look: this.look, own: this.own, others: this.others, closed: this.closed }));
    } catch { /* A full or blocked store only means the notebook is not kept. */ }
  }

  restore() {
    try {
      const d = JSON.parse(this.store?.getItem(KEY) || "null");
      if (!d || !Ledger.checkCircle(d.circle).ok) return false;
      Object.assign(this, d, { sample: false });
      return true;
    } catch { return false; }
  }
}
