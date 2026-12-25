// The money rules of a savings circle. Pure code: no page, no model, no network.
// Every number the site or its assistant shows comes from here.

/** How sure a notebook is that one share reached the person whose turn it was. */
export const LEVEL = { none: 0, said: 1, carry: 2, got: 3 };

const DAY = 86400000;
const iso = (t) => new Date(t).toISOString().slice(0, 10);
const time = (d) => Date.parse(`${d}T00:00:00Z`);

export class Ledger {
  /** Check a circle's description. Returns {ok, reason, circle}. */
  static checkCircle(c) {
    const bad = (reason) => ({ ok: false, reason });
    if (!c || typeof c !== "object") return bad("There is no circle here.");
    const name = String(c.name || "").trim().slice(0, 60);
    const members = Array.isArray(c.members) ? c.members.map((m) => String(m).trim().slice(0, 24)) : [];
    if (!name) return bad("Give the circle a name.");
    if (members.length < 3 || members.length > 20) return bad("A circle needs 3 to 20 people.");
    if (members.some((m) => !m)) return bad("Every person needs a name.");
    if (new Set(members.map(Ledger.key)).size !== members.length) return bad("Two people have the same name. Add an initial to tell them apart.");
    const amount = Math.round(Number(c.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e9) return bad("The share must be more than zero.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.start || "") || Number.isNaN(time(c.start)) || iso(time(c.start)) !== c.start) return bad("The first turn needs a real date.");
    if (!["week", "2weeks", "month"].includes(c.every)) return bad("Turns come every week, every two weeks or every month.");
    const currency = /^[A-Z]{3}$/.test(c.currency || "") ? c.currency : "USD";
    return { ok: true, circle: { name, members, amount, start: c.start, every: c.every, currency, receiverPays: c.receiverPays === true } };
  }

  /** Lower case and no accents, so "Ivan" finds "Iván". */
  static key(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  static findMember(circle, name) {
    const k = Ledger.key(name);
    return circle.members.find((m) => Ledger.key(m) === k) || null;
  }

  /** The date each turn is due. Turn numbers start at 1. */
  static dueDate(circle, turn) {
    const start = new Date(time(circle.start));
    if (circle.every !== "month") return iso(start.getTime() + (turn - 1) * DAY * (circle.every === "week" ? 7 : 14));
    const y = start.getUTCFullYear(), m = start.getUTCMonth() + turn - 1;
    const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return iso(Date.UTC(y, m, Math.min(start.getUTCDate(), last)));
  }

  /** The turn a message sent on this date is about: the latest one due by then. */
  static turnOn(circle, date) {
    let turn = 1;
    for (let t = 1; t <= circle.members.length; t++) if (Ledger.dueDate(circle, t) <= date) turn = t;
    return turn;
  }

  static receiver(circle, turn) {
    return circle.members[turn - 1];
  }

  /** The people who put in a share on this turn. */
  static payers(circle, turn) {
    return circle.members.filter((m) => circle.receiverPays || m !== Ledger.receiver(circle, turn));
  }

  static pot(circle) {
    return circle.amount * (circle.members.length - (circle.receiverPays ? 0 : 1));
  }

  /**
   * Check one proposed line for a notebook. The message it rests on decides who may say
   * what, so no message can mark somebody else as paid by itself.
   */
  static checkEntry(circle, e, message) {
    const bad = (reason) => ({ ok: false, reason });
    const turn = Number(e.turn);
    if (!Number.isInteger(turn) || turn < 1 || turn > circle.members.length) return bad(`Turns go from 1 to ${circle.members.length}.`);
    const from = Ledger.findMember(circle, e.from);
    if (!from) return bad(`${e.from || "That person"} is not in this circle.`);
    const receiver = Ledger.receiver(circle, turn);
    if (!Ledger.payers(circle, turn).includes(from)) return bad(`${from} receives turn ${turn}, so ${from} puts in nothing.`);
    if (!["said", "carry", "got"].includes(e.kind)) return bad("A line is said, carry or got.");
    if (!message) return bad("There is no such message in the chat.");
    const quote = String(e.quote || "").trim();
    if (quote.length < 2 || !message.text.includes(quote)) return bad("The quote is not in that message, word for word.");
    const by = Ledger.findMember(circle, message.author);
    if (!by) return bad(`${message.author} is not in this circle.`);
    if (e.kind === "got" && by !== receiver) return bad(`Only ${receiver} can say that turn ${turn} arrived.`);
    if (e.kind === "said" && by !== from) return bad(`${by} cannot say that ${from} paid. Only ${from}, ${receiver} or the person carrying it can.`);
    if (e.kind === "carry" && (by === from || by === receiver)) return bad("The person carrying a share is neither the one who pays nor the one who receives.");
    // People do pay a few days early, but a message from long before is about something else.
    if (time(message.date) < time(circle.start) - 7 * DAY) return bad("That message is older than the circle.");
    return { ok: true, entry: { turn, from, kind: e.kind, by, date: message.date, quote } };
  }

  /** Add a checked line. The same line twice changes nothing. */
  static add(entries, e) {
    const same = (x) => x.turn === e.turn && x.from === e.from && x.kind === e.kind && x.by === e.by;
    return entries.some(same) ? entries : [...entries, e];
  }

  /** The strongest line there is for one share, and every line behind it. */
  static cell(entries, turn, from) {
    const lines = entries.filter((e) => e.turn === turn && e.from === from).sort((a, b) => LEVEL[b.kind] - LEVEL[a.kind]);
    return { state: lines[0]?.kind || "none", lines };
  }

  /** One turn in full: who has put in, who has not, and what is in the pot. */
  static turn(circle, entries, turn) {
    const shares = Ledger.payers(circle, turn).map((from) => ({ from, ...Ledger.cell(entries, turn, from) }));
    const arrived = shares.filter((s) => s.state === "got").length;
    return {
      turn, due: Ledger.dueDate(circle, turn), receiver: Ledger.receiver(circle, turn), shares,
      pot: Ledger.pot(circle), arrived: arrived * circle.amount, missing: Ledger.pot(circle) - arrived * circle.amount,
    };
  }

  /**
   * Lay several notebooks side by side. A share is open when somebody says it was paid
   * and the receiver has not written it down. If a third notebook shows who is carrying
   * it, the share is found.
   */
  static compare(circle, books, upTo = circle.members.length) {
    const all = books.flatMap((b) => b.entries.map((e) => ({ ...e, book: b.owner })));
    const found = [], open = [], unpaid = [];
    let agree = 0;
    for (let turn = 1; turn <= upTo; turn++) {
      const receiver = Ledger.receiver(circle, turn);
      for (const from of Ledger.payers(circle, turn)) {
        const { state, lines } = Ledger.cell(all, turn, from);
        const row = { turn, from, receiver, amount: circle.amount, lines };
        const held = lines.find((l) => l.kind === "carry");
        if (state === "got") agree++;
        else if (held) found.push({ ...row, holder: held.by });
        else if (state === "said") open.push(row);
        else unpaid.push(row);
      }
    }
    return { books: books.map((b) => b.owner), agree, found, open, unpaid };
  }

  /** What each person has put in and taken out by the end of this turn, if all of it is paid. */
  static standing(circle, turn) {
    return circle.members.map((m) => {
      let put = 0, took = 0;
      for (let t = 1; t <= turn; t++) {
        if (Ledger.payers(circle, t).includes(m)) put += circle.amount;
        if (Ledger.receiver(circle, t) === m) took += Ledger.pot(circle);
      }
      return { member: m, put, took, net: Math.round((took - put) * 100) / 100 };
    });
  }

  /** If one person stops paying after this turn, who loses and how much. */
  static ifStops(circle, name, afterTurn) {
    const member = Ledger.findMember(circle, name);
    if (!member) return { ok: false, reason: `${name} is not in this circle.` };
    if (!Number.isInteger(afterTurn) || afterTurn < 0 || afterTurn >= circle.members.length) return { ok: false, reason: `Choose a turn from 0 to ${circle.members.length - 1}.` };
    const own = circle.members.indexOf(member) + 1;
    const losers = [];
    for (let t = afterTurn + 1; t <= circle.members.length; t++) {
      if (t !== own && Ledger.payers(circle, t).includes(member)) losers.push({ member: Ledger.receiver(circle, t), turn: t, due: Ledger.dueDate(circle, t), short: circle.amount });
    }
    const now = Ledger.standing(circle, afterTurn).find((s) => s.member === member);
    return {
      ok: true, member, afterTurn, hadTheirTurn: own <= afterTurn, theirTurn: own, losers,
      totalShort: losers.length * circle.amount, net: now.net,
      owes: own <= afterTurn ? Math.max(0, now.net) : 0, owedBack: own > afterTurn ? now.put : 0,
    };
  }

  /** Change places. Only turns that have not come yet can move. */
  static swap(circle, a, b, currentTurn) {
    const x = Ledger.findMember(circle, a), y = Ledger.findMember(circle, b);
    if (!x || !y) return { ok: false, reason: `${!x ? a : b} is not in this circle.` };
    if (x === y) return { ok: false, reason: "Choose two different people." };
    const i = circle.members.indexOf(x), j = circle.members.indexOf(y);
    for (const [m, k] of [[x, i], [y, j]]) if (k + 1 <= currentTurn) return { ok: false, reason: `Turn ${k + 1} was ${m}'s and it has already come.` };
    const members = [...circle.members];
    [members[i], members[j]] = [y, x];
    const moved = [x, y].map((m) => ({ member: m, from: Ledger.dueDate(circle, circle.members.indexOf(m) + 1), to: Ledger.dueDate(circle, members.indexOf(m) + 1) }));
    return { ok: true, circle: { ...circle, members }, moved };
  }
}

/** A notebook as text that fits in a link. It travels after the "#", which browsers never send to a server. */
export class Notebook {
  static MAX = 60000;

  static pack(book) {
    const c = book.circle;
    const data = { v: 1, o: book.owner, c: [c.name, c.members, c.amount, c.start, c.every, c.currency, c.receiverPays ? 1 : 0],
      e: book.entries.map((e) => [e.turn, c.members.indexOf(e.from), e.kind[0], c.members.indexOf(e.by), e.date, e.quote]) };
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  /**
   * Read a notebook from a link or its code. Every line is checked again. A link can be
   * edited, so it counts only as its owner's word: lines that quote anybody else are left
   * out and counted in `leftOut`.
   */
  static unpack(text) {
    const bad = { ok: false, reason: "That is not a notebook link. Ask the person to copy it again." };
    const code = String(text || "").trim().split("#book=").pop();
    if (!code || code.length > Notebook.MAX || !/^[\w-]+$/.test(code)) return bad;
    try {
      const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
      const d = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0))));
      if (d.v !== 1 || !Array.isArray(d.c) || !Array.isArray(d.e) || d.e.length > 1200) return bad;
      const [name, members, amount, start, every, currency, rp] = d.c;
      const check = Ledger.checkCircle({ name, members, amount, start, every, currency, receiverPays: rp === 1 });
      if (!check.ok) return bad;
      const circle = check.circle, owner = Ledger.findMember(circle, d.o);
      if (!owner) return bad;
      let entries = [], leftOut = 0;
      for (const [turn, from, k, by, date, quote] of d.e) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
        const kind = { s: "said", c: "carry", g: "got" }[k];
        const message = { author: circle.members[by], date, text: String(quote).slice(0, 300) };
        const r = Ledger.checkEntry(circle, { turn, from: circle.members[from], kind, quote: message.text }, message);
        if (r.ok && r.entry.by === owner) entries = Ledger.add(entries, r.entry);
        else leftOut++;
      }
      return { ok: true, book: { owner, circle, entries }, leftOut };
    } catch {
      return bad;
    }
  }

  /** Two notebooks can be compared only if they describe the same circle. */
  static sameCircle(a, b) {
    return a.amount === b.amount && a.start === b.start && a.every === b.every && a.receiverPays === b.receiverPays
      && a.members.length === b.members.length && a.members.every((m, i) => Ledger.key(m) === Ledger.key(b.members[i]));
  }
}
