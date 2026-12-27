// The page: draws the state and passes every click to it.
import { Ledger, Notebook } from "./ledger.js";
import { State } from "./state.js";
import { Sample } from "./sample.js";
import { Table } from "./table.js";
import { WORDS } from "./words.js";
import { MEMBERS } from "./members.js";

const $ = (s, el = document) => el.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
const dot = (state) => { const d = el("i", { className: `dot ${state}` }); d.setAttribute("aria-hidden", "true"); return d; };

export class App {
  static page = null;
  static PARTNERS = Object.keys(MEMBERS);

  constructor() {
    let store = null, saved = null;
    try { store = window.localStorage; saved = store.getItem("same-page-lang"); } catch { /* private mode */ }
    const ask = new URLSearchParams(location.search).get("lang");
    this.langStore = store;
    this.always = new Set();
    this.state = new State({ lang: (ask || saved || "en") === "es" ? "es" : "en", store });
    this.turn = this.state.sample ? 3 : this.state.currentTurn;
    this.state.addEventListener("change", () => this.render());
    this.wire();
    this.words();
    this.render();
    this.follow();
    const m = location.hash.match(/^#book=(.+)/);
    if (m) this.takeLink(m[1], true);
  }

  t(key, vars = {}) {
    const path = key.split(".");
    let s = WORDS[this.state.lang];
    for (const p of path) s = s?.[p];
    return String(s ?? key).replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
  }
  money(n) { return new Intl.NumberFormat(this.state.lang === "es" ? "es-EC" : "en-US", { style: "currency", currency: this.state.circle.currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n); }
  date(d, long = true) { return new Intl.DateTimeFormat(this.state.lang === "es" ? "es" : "en", { day: "numeric", month: long ? "long" : "short", timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`)); }
  names(list) { return new Intl.ListFormat(this.state.lang, { type: "conjunction" }).format(list); }

  words() {
    document.documentElement.lang = this.state.lang;
    document.title = this.t("title");
    for (const n of document.querySelectorAll("[data-t]")) n.textContent = this.t(n.dataset.t);
    const b = $("#lang"); b.textContent = this.t("langLabel"); b.lang = this.state.lang === "es" ? "en" : "es";
    $("#prev").setAttribute("aria-label", this.t("prev")); $("#next").setAttribute("aria-label", this.t("next"));
    $("#how").replaceChildren(...WORDS[this.state.lang].how.map((h) => el("li", { textContent: h })));
    if (this.ask) this.ready(this.ask.ask, this.ask.guided);
    $("#key").replaceChildren(...["got", "carry", "said", "none", "receiver"].map((s) => el("li", {}, dot(s), this.t(`s_${s}`))));
  }

  wire() {
    $("#lang").onclick = () => { this.state.setLang(this.state.lang === "es" ? "en" : "es"); try { this.langStore?.setItem("same-page-lang", this.state.lang); } catch { /* not kept */ } this.words(); this.render(); this.follow(); };
    $("#prev").onclick = () => this.go(this.turn - 1);
    $("#next").onclick = () => this.go(this.turn + 1);
    $("#see").onclick = () => this.toggleSample();
    for (const id of ["stop", "swap"]) $(`#${id}`).addEventListener("change", () => this.whatIf());
    $("#swap").onsubmit = (e) => { e.preventDefault(); const f = e.target, r = this.state.swap(f.a.value, f.b.value); $("output", f).textContent = r.ok ? r.moved.map((m) => this.t("swapMoved", { member: m.member, from: this.date(m.from), to: this.date(m.to) })).join(" ") : r.reason; };
    $("#start").onsubmit = (e) => { e.preventDefault(); this.start(e.target); };
    $("#back").onclick = () => { this.state.backToSample(); this.turn = 3; this.render(); scrollTo(0, 0); };
    $("#copy").onclick = () => this.copy();
    $("#paste").onsubmit = (e) => { e.preventDefault(); this.takeLink(e.target.link.value); };
    addEventListener("hashchange", () => { const m = location.hash.match(/^#book=(.+)/); if (m) this.takeLink(m[1], true); });
  }

  /** Bring the chat and the notebook to the turn on the table. They scroll inside their own boxes. */
  follow() {
    for (const [box, first] of [["#chat", "#chat li.now"], ["#lines", `#lines [data-turn="${this.turn}"]`]]) {
      const b = $(box), n = $(first);
      b.scrollTop = n ? n.offsetTop - b.offsetTop - 4 : b.scrollHeight;
    }
  }

  go(turn) { this.turn = Math.min(Math.max(1, turn), this.state.circle.members.length); this.render(); this.follow(); return this.state.turnView(this.turn); }

  /** The visitor said yes on the card that names this member's address, so read the notebook published there. */
  async visited(host, always = false) {
    const who = App.PARTNERS.find((p) => new URL(MEMBERS[p].page).host === host);
    if (!who || !this.state.sample) return;
    if (always) this.always.add(who);
    await this.openNotebook(who);
  }

  /** "Always allow" shows no second card, so read again what the visitor closed since. */
  async compareAllowed() {
    for (const p of this.always) await this.openNotebook(p);
    return this.compare();
  }

  /** Compare the open notebooks and put the first gap on the table. */
  compare() {
    const cmp = this.state.compare(), gap = [...cmp.found, ...cmp.open].filter((x) => x.turn < this.state.currentTurn).sort((a, b) => a.turn - b.turn)[0];
    if (gap) this.go(gap.turn);
    return cmp;
  }

  /** Ask before reading what somebody keeps on their own page. Resolves true or false. */
  consent(name) {
    return new Promise((done) => {
      const d = el("dialog", { className: "ask" });
      d.setAttribute("aria-labelledby", "ask-h");
      const yes = el("button", { className: "btn main", textContent: this.t("consentY"), onclick: () => d.close("yes") });
      const no = el("button", { className: "btn line", textContent: this.t("consentN"), onclick: () => d.close("no") });
      d.append(el("h2", { id: "ask-h", textContent: this.t("consentT", { name }) }), el("p", { textContent: this.t("consentS", { name, host: new URL(MEMBERS[name].page).host }) }), el("div", { className: "acts" }, yes, no));
      d.addEventListener("close", () => { d.remove(); done(d.returnValue === "yes"); });
      document.body.append(d); d.showModal();
    });
  }

  /** Read a member's notebook from their own page. Only the example's people publish one here. */
  async openNotebook(name) {
    const who = Ledger.findMember(this.state.circle, name);
    if (!who) return { ok: false, reason: `${name} is not in this circle.` };
    if (this.state.others.some((b) => b.owner === who)) return { ok: true, already: true, owner: who, comparison: this.state.compare() };
    if (!this.state.sample || !App.PARTNERS.includes(who)) return { ok: false, reason: `${who} has not shared a notebook. Ask ${who} for its link and paste it under "Share a notebook".` };
    const base = MEMBERS[who].page;
    let res;
    try { res = await fetch(new URL(`notebook.${this.state.lang}.txt`, base), { credentials: "omit" }); } catch { res = null; }
    if (!res?.ok) return { ok: false, reason: `${who}'s page did not answer.` };
    const r = Notebook.unpack((await res.text()).trim());
    if (!r.ok) return r;
    // A page speaks only for the person who keeps it.
    if (r.book.owner !== who) return { ok: false, reason: `${who}'s page gave a notebook in somebody else's name, so it was left out.` };
    return this.state.addBook(r.book);
  }

  async toggleSample() {
    if (this.state.others.length) { for (const b of [...this.state.others]) this.state.closeBook(b.owner); return; }
    this.go(3);
    for (const p of App.PARTNERS) if (await this.consent(p)) { const r = await this.openNotebook(p); if (!r.ok) this.say("#share-msg", r.reason, true); }
    $(".verdict").scrollIntoView({ block: "nearest" });
  }

  say(sel, text, bad = false) { const n = $(sel); n.textContent = text; n.classList.toggle("bad", bad); }

  start(f) {
    const r = this.state.start({ name: f.name.value, members: f.members.value.split("\n").map((s) => s.trim()).filter(Boolean), amount: f.amount.value.replace(",", "."), currency: f.currency.value.toUpperCase(), start: f.elements.start.value, every: f.every.value, receiverPays: f.rp.checked }, f.owner.value, f.chat.value);
    if (!r.ok) return this.say("#start-msg", r.reason, true);
    this.turn = this.state.currentTurn; this.render();
    const parts = [this.t("started", { n: r.messages, m: r.lines })];
    if (!r.dateSure) parts.push(this.t("dateGuess", { order: r.dateOrder === "dmy" ? "31/12" : "12/31" }));
    if (r.unknown.length) parts.push(this.t("unknown", { names: this.names(r.unknown) }));
    this.say("#start-msg", parts.join(" "));
  }

  async copy() {
    const link = this.state.link(location.href.split("#")[0]);
    try { await navigator.clipboard.writeText(link); this.say("#share-msg", this.t("shared")); } catch { this.say("#share-msg", `${this.t("shareManual")} ${link}`); }
  }

  takeLink(text, fromAddress = false) {
    if (fromAddress) history.replaceState(null, "", location.pathname + location.search);
    const u = Notebook.unpack(text);
    if (!u.ok) return this.say("#share-msg", u.reason, true);
    let r = this.state.addBook(u.book);
    // A new phone has only the example, so the shared circle becomes its circle.
    if (!r.ok && r.code === "notSame" && this.state.sample) {
      const c = u.book.circle, me = c.members.find((m) => m !== u.book.owner);
      this.state.start(c, me, ""); this.turn = this.state.currentTurn; r = this.state.addBook(u.book);
    }
    this.render();
    this.say("#share-msg", r.ok ? `${this.t("opened", { name: u.book.owner })}${u.leftOut ? ` ${this.t("leftOut")}` : ""}` : this.t(r.code || "notSame"), !r.ok);
    if (fromAddress && r.ok) $("#compare").scrollIntoView();
  }

  render() {
    const s = this.state, c = s.circle;
    this.turn = Math.min(this.turn, c.members.length);
    const view = s.turnView(this.turn), cmp = s.compare(), found = cmp.found.find((f) => f.turn === this.turn), open = cmp.open.find((f) => f.turn === this.turn);
    const label = `${this.t("turn", { n: this.turn, all: c.members.length })}. ${this.t("takes", { name: view.receiver })}. ${view.shares.map((x) => `${x.from}: ${this.t(`s_${x.state}`)}`).join(". ")}`;
    $("#table").innerHTML = Table.draw({ circle: c, view, found, money: (n) => this.money(n), t: (k) => this.t(k), label });
    $("#turn-now").replaceChildren(this.t("turn", { n: this.turn, all: c.members.length }), el("small", { textContent: `${this.t("takes", { name: view.receiver })}, ${this.t("dueOn", { date: this.date(view.due) })}` }));
    $("#prev").disabled = this.turn === 1; $("#next").disabled = this.turn === c.members.length;
    $("#see").hidden = !s.sample; $("#see").textContent = this.t(s.others.length ? "seen" : "see"); $("#invented").hidden = !s.sample; $("#back").hidden = s.sample;
    this.verdict(view, found, open);
    this.chat(); this.lines(); this.grid(cmp); this.pick(); this.whatIf();
  }

  verdict(view, found, open) {
    const s = this.state, box = $("#verdict"), v = (cls, h, p) => { box.className = cls; box.replaceChildren(el("h2", { textContent: h }), el("p", { textContent: p })); };
    const missing = view.shares.filter((x) => x.state !== "got").map((x) => x.from);
    if (this.turn > s.currentTurn) v("wait", this.t("futureTitle", { turn: this.turn }), this.t("futureText", { receiver: view.receiver, pot: this.money(view.pot), date: this.date(view.due) }));
    else if (found) v("found", this.t("foundTitle", { holder: found.holder }), this.t("foundText", { ...found, quote: found.lines.find((l) => l.kind === "carry").quote }));
    else if (open && this.turn < s.currentTurn) v("open", this.t("openTitle", { turn: this.turn }), this.t("openText", { ...open, quote: open.lines[0].quote }));
    else if (missing.length) v("wait", this.t("waitTitle", { turn: this.turn }), this.t("waitText", { names: this.names(missing) }));
    else {
      v("fine", this.t(s.closed.includes(this.turn) ? "closed" : "fineTitle", { turn: this.turn, n: this.turn }), this.t("fineText", { receiver: view.receiver }));
      if (!s.closed.includes(this.turn)) box.append(el("button", { className: "btn line", type: "button", textContent: this.t("closeDo", { n: this.turn }), onclick: () => s.closeTurn(this.turn) }));
    }
  }

  chat() {
    const s = this.state, used = new Map(s.own.filter((e) => e.messageId).map((e) => [e.messageId, e])), look = new Map(s.look.map((l) => [l.id, l.why]));
    $("#chat").replaceChildren(...s.messages.map((m) => {
      const e = used.get(m.id), why = look.get(m.id), li = el("li", { className: `${m.author === s.owner ? "mine" : ""}${Ledger.turnOn(s.circle, m.date) === this.turn ? " now" : ""}` });
      const say = el("p", { className: "say" });
      if (e) { const i = m.text.indexOf(e.quote); say.append(m.text.slice(0, i), el("mark", { textContent: e.quote }), m.text.slice(i + e.quote.length)); } else say.textContent = m.text;
      li.append(el("p", { className: "who" }, m.author, el("time", { dateTime: m.date, textContent: this.date(m.date, false) })), say);
      if (!e && why) li.append(el("p", { className: `why ${why}`, textContent: this.t(`look.${why}`) }));
      return li;
    }));
  }

  lines() {
    const s = this.state, out = [];
    $("#book-h").textContent = this.t("bookH", { name: s.owner });
    for (let t = 1; t <= s.circle.members.length; t++) {
      const list = s.own.map((e, i) => ({ e, i })).filter((x) => x.e.turn === t);
      if (!list.length) continue;
      const head = el("li", { className: "t", textContent: `${this.t("col")} ${t}, ${Ledger.receiver(s.circle, t)}` });
      head.dataset.turn = t; out.push(head);
      let last = "";
      for (const { e, i } of list) {
        const same = last === e.quote; last = e.quote;
        const text = this.t({ got: "lineGot", said: "lineSaid", carry: "lineCarry" }[e.kind], e);
        const x = el("button", { className: "x", type: "button", textContent: "×", onclick: () => { const r = s.removeLine(i); if (r.ok) this.offerUndo(r.line); } });
        x.setAttribute("aria-label", `${this.t("remove")}: ${text}`);
        out.push(el("li", { className: "l" }, dot(e.kind), el("span", {}, text, same ? null : el("span", { className: "q", textContent: e.quote.length > 90 ? `${e.quote.slice(0, 88)}…` : e.quote })), s.closed.includes(t) ? el("span") : x));
      }
    }
    $("#lines").replaceChildren(...(out.length ? out : [el("li", { className: "t", textContent: this.t("noLines") })]));
  }

  offerUndo(line) { const u = $("#undo"); u.hidden = false; u.replaceChildren(el("button", { type: "button", textContent: this.t("undo"), onclick: () => { this.state.restoreLine(line); u.hidden = true; } })); }

  grid(cmp) {
    const s = this.state, c = s.circle, entries = s.entries, head = el("tr", {}, el("th", { textContent: this.t("col") }), ...c.members.map((m) => el("th", { scope: "col", textContent: m })));
    const rows = c.members.map((rec, i) => {
      const t = i + 1, b = el("button", { type: "button", onclick: () => { this.go(t); $(".hero").scrollIntoView({ block: "start" }); } }, `${t}. ${rec}`, el("small", { textContent: this.date(Ledger.dueDate(c, t), false) }));
      const tr = el("tr", { className: t === this.turn ? "now" : "" }, el("th", { scope: "row" }, b));
      for (const m of c.members) {
        const receives = m === rec && !c.receiverPays, st = receives ? "receiver" : Ledger.cell(entries, t, m).state;
        const hit = t < s.currentTurn && (cmp.found.some((f) => f.turn === t && f.from === m) || cmp.open.some((f) => f.turn === t && f.from === m));
        const td = el("td", { className: hit ? `hit ${st}` : "" }, dot(st)); td.setAttribute("aria-label", `${m}: ${this.t(`s_${st}`)}`); tr.append(td);
      }
      return tr;
    });
    $("#grid").replaceChildren(el("thead", {}, head), el("tbody", {}, ...rows));
    const names = s.allBooks().map((b) => b.owner), items = [el("span", { textContent: names.length === 1 ? this.t("cmpOnly", { name: names[0] }) : this.t("cmpBooks", { names: this.names(names) }) })];
    if (s.sample) for (const p of App.PARTNERS) {
      if (!names.includes(p)) items.push(el("button", { className: "btn line", type: "button", textContent: this.t("open1", { name: p }), onclick: async () => { if (await this.consent(p)) await this.openNotebook(p); } }));
      items.push(el("a", { className: "lk", href: `${MEMBERS[p].page}${s.lang === "es" ? "?lang=es" : ""}`, textContent: this.t("visit", { name: p }) }));
    }
    $("#books").replaceChildren(...items);
  }

  pick() {
    const c = this.state.circle, fill = (sel, list, keep) => { const v = sel.value; sel.replaceChildren(...list.map((x) => el("option", { value: x, textContent: x }))); sel.value = list.map(String).includes(v) ? v : keep; };
    const st = $("#stop"), sw = $("#swap"), m = c.members, now = Math.min(this.state.currentTurn, m.length - 1);
    fill(st.who, m, m[0]); fill(st.when, m.slice(0, -1).map((_, i) => i + 1), now);
    fill(sw.a, m, m[m.length - 2]); fill(sw.b, m, m[m.length - 1]);
  }

  whatIf() {
    const f = $("#stop"), r = Ledger.ifStops(this.state.circle, f.who.value, Number(f.when.value)), o = $("output", f);
    if (!r.ok) { o.textContent = r.reason; return; }
    const a = r.losers.length ? this.t("stopLose", { names: this.names(r.losers.map((l) => l.member)), amount: this.money(this.state.circle.amount) }) : this.t("stopNone");
    const b = r.owes ? this.t("stopOwes", { member: r.member, amount: this.money(r.owes) }) : r.owedBack ? this.t("stopBack", { member: r.member, amount: this.money(r.owedBack) }) : "";
    o.replaceChildren(el("b", { textContent: a }), ` ${b}`);
  }

  /** Show ready questions once the assistant can answer. site.js calls it. */
  ready(ask, guided) {
    this.ask = { ask, guided };
    const status = $("#assistant-status");
    if (guided) status.textContent = this.t("guideOn");
    $("#try").replaceChildren(...WORDS[this.state.lang].try.map((q) => el("button", { type: "button", className: "ask-one", textContent: q, onclick: () => ask(q) })));
  }

  /** The facts the assistant may read. Dates, sums and states come from the code above. */
  facts() {
    const s = this.state, c = s.circle;
    return {
      example: s.sample, language: s.lang, version: s.version, today: s.today, notebook_owner: s.owner,
      circle: { ...c, pot: Ledger.pot(c), turns: c.members.map((m, i) => ({ turn: i + 1, receives: m, due: Ledger.dueDate(c, i + 1), closed: s.closed.includes(i + 1) })) },
      current_turn: s.currentTurn, turn_on_screen: this.turn, open_notebooks: s.allBooks().map((b) => b.owner),
      members_with_their_own_page: s.sample ? App.PARTNERS.map((p) => ({ name: p, page: MEMBERS[p].page, notebook_open: s.others.some((b) => b.owner === p) })) : [],
      states: { got: "the receiver wrote it down", carry: "a third person has it", said: "only the payer says so", none: "nothing written" },
    };
  }
}

if (typeof document !== "undefined") { App.page = new App(); document.documentElement.classList.add("ready"); }
