// Reads an exported group chat. Runs in the page: the chat goes nowhere.
import { Ledger } from "./ledger.js";

export class Chat {
  static MAX_CHARS = 400000;
  static MAX_MESSAGES = 3000;

  // "[12/8/26, 19:04:11] Ana: hi" (iPhone) and "8/12/26, 19:04 - Ana: hi" (Android).
  static LINE = /^[\u200e\u200f]?\[?(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4}),?\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s?m\.?)?\]?\s*(?:[-–]\s*)?(.*)$/i;

  /**
   * Split an export into messages. Phones write dates as day/month or month/day, so the
   * whole file decides which: one number over 12 settles it. If none does, the reading
   * that keeps the messages in order wins, then the one that falls inside the circle's
   * own dates, then day/month.
   */
  static parse(text, circle = null) {
    const src = String(text || "");
    if (src.length > Chat.MAX_CHARS) return { ok: false, reason: "That chat is too long. Export it without media, or paste only the weeks of this circle." };
    const raw = [];
    let system = 0;
    for (const line of src.split(/\r?\n/)) {
      const m = line.replace(/[\u202f\u00a0]/g, " ").match(Chat.LINE);
      if (m) {
        const cut = m[7].indexOf(": ");
        if (cut < 1 || cut > 60) { system++; raw.push(null); continue; }
        raw.push({ d: [m[1], m[2], m[3]].map(Number), hour: `${m[4].padStart(2, "0")}:${m[5]}${m[6] ? ` ${m[6]}` : ""}`, author: m[7].slice(0, cut).replace(/^~\s*/, "").trim(), text: m[7].slice(cut + 2).trim() });
      } else if (line.trim() && raw.length && raw[raw.length - 1]) raw[raw.length - 1].text += `\n${line.trim()}`;
    }
    const rows = raw.filter(Boolean);
    if (!rows.length) return { ok: false, reason: "I found no messages. In WhatsApp, open the group, then More, Export chat, Without media." };
    if (rows.length > Chat.MAX_MESSAGES) return { ok: false, reason: `That is ${rows.length} messages. Paste only the weeks of this circle, up to ${Chat.MAX_MESSAGES}.` };
    const { order, sure } = Chat.dateOrder(rows.map((r) => r.d), circle);
    const messages = [];
    for (const r of rows) {
      const date = Chat.date(r.d, order);
      if (date) messages.push({ id: messages.length + 1, date, hour: r.hour, author: r.author, text: r.text.slice(0, 1500) });
    }
    return { ok: true, messages, system, dateOrder: order, dateSure: sure };
  }

  static date([a, b, c], order) {
    const [y, m, d] = a > 31 ? [a, b, c] : order === "dmy" ? [c, b, a] : [c, a, b];
    const year = y < 100 ? 2000 + y : y;
    const t = new Date(Date.UTC(year, m - 1, d));
    return t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
  }

  static dateOrder(list, circle) {
    const short = list.filter((d) => d[0] <= 31);
    if (short.some((d) => d[0] > 12)) return { order: "dmy", sure: true };
    if (short.some((d) => d[1] > 12)) return { order: "mdy", sure: true };
    const breaks = (order) => {
      let n = 0, last = "";
      for (const d of short) { const x = Chat.date(d, order) || ""; if (x < last) n++; last = x; }
      return n;
    };
    const dmy = breaks("dmy"), mdy = breaks("mdy");
    if (circle && dmy === mdy) {
      // The circle's own dates can settle it: count the messages sent while it ran.
      const first = Ledger.dueDate(circle, 1), last = Ledger.dueDate(circle, circle.members.length + 1);
      const inside = (order) => short.filter((d) => { const x = Chat.date(d, order); return x && x >= first && x <= last; }).length;
      const a = inside("dmy"), b = inside("mdy");
      if (a !== b) return { order: a > b ? "dmy" : "mdy", sure: true };
    }
    return { order: mdy < dmy ? "mdy" : "dmy", sure: dmy !== mdy || !short.length };
  }

  /** Match each author in the chat with a person in the circle. */
  static people(circle, messages) {
    const names = [...new Set(messages.map((m) => m.author))];
    return names.map((author) => {
      const k = Ledger.key(author);
      const hits = circle.members.filter((m) => { const n = Ledger.key(m); return k === n || k.split(/\s+/).includes(n); });
      return { author, member: hits.length === 1 ? hits[0] : null };
    });
  }

  static DID = /(?<!\p{L})(pagu[eé]|pagad[oa]|deposit[eé]|transfer[ií]|ya (?:te )?(?:mand[eé]|pas[eé]|envi[eé])|te (?:mand[eé]|pas[eé]|envi[eé])|paid|sent (?:you |u )?(?:my|the|it|mine)|transferred|just sent)(?!\p{L})/iu;
  static GOT = /(?<!\p{L})(recib[ií]|me lleg[oó]|lleg[oó] lo de|got (?:it|yours|the|\S+['’]s)|received)(?!\p{L})/iu;
  static NOT = /(?<!\p{L})(no|not|n['’]t|nunca|todav[ií]a|a[uú]n|haven|didn|hasn|yet|never)(?!\p{L})|n['’]t(?!\p{L})/iu;
  static LATER = /(?<!\p{L})(?<!(?:esta|la) )(ma[ñn]ana|luego|m[aá]s tarde|voy a|will|tomorrow|later|i['’]ll|tonight)(?!\p{L})/iu;

  // A message that gives orders to whoever reads it is never a payment.
  static ORDER = /(?<!\p{L})(mark|marca|marquen|marcar|anota|anoten|ignore|ignora|ignoren|app|bot|assistant|asistente)(?!\p{L})/iu;

  /** True when the message names a sum that is not this circle's share, such as a part payment. */
  static otherSum(circle, text, turnWord) {
    // A number in someone's name, such as "Ana 2", is not a sum.
    let rest = turnWord ? text.replace(turnWord, "") : text;
    for (const m of circle.members) rest = rest.replaceAll(m, "");
    const sums = (rest.match(/(?<![\d:/])\d+(?:[.,]\d{1,2})?(?![\d:/])/g) || []).map((n) => Number(n.replace(",", ".")));
    return sums.length > 0 && !sums.includes(circle.amount);
  }

  /**
   * The careful reader that needs no AI. It takes only short, plain statements by the
   * person who paid or the person whose turn it is. Everything else that mentions money
   * is handed back as "worth a look", for the visitor or the AI reader.
   */
  static read(circle, messages) {
    const proposals = [], look = [];
    for (const m of messages) {
      const author = Ledger.findMember(circle, m.author);
      const did = Chat.DID.test(m.text), got = Chat.GOT.test(m.text);
      const media = /<[^>]*(omitted|omitid[oa]s?)[^>]*>|(image|imagen|foto|photo) (omitted|omitida)/i.test(m.text);
      const talk = /(?<!\p{L})(give|pay|owe|dar|doy|pago|pagar|debo|deben?)(?!\p{L})/iu.test(m.text);
      const money = talk || did || (Chat.ORDER.test(m.text) && /pag|paid/i.test(m.text)) || got || new RegExp(`(?<!\\d)${circle.amount}(?!\\d)`).test(m.text) || media;
      if (!money) continue;
      if (!author) { look.push({ id: m.id, why: "outside" }); continue; }
      if (media) { look.push({ id: m.id, why: "photo" }); continue; }
      const said = m.text.match(/(?<!\p{L})(?:turno|ronda|semana|turn|round|week)\s*#?(\d{1,2})(?!\d)/iu);
      const turn = said ? Number(said[1]) : Ledger.turnOn(circle, m.date);
      const receiver = circle.members[turn - 1];
      const named = circle.members.filter((x) => x !== author && new RegExp(`(?<!\\p{L})${Ledger.key(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u").test(Ledger.key(m.text)));
      const plain = m.text.length <= 120 && !m.text.includes("?") && !Chat.NOT.test(m.text) && !Chat.LATER.test(m.text);
      if (Chat.ORDER.test(m.text)) { look.push({ id: m.id, why: "order" }); continue; }
      if (Chat.otherSum(circle, m.text, said?.[0])) { look.push({ id: m.id, why: "sum" }); continue; }
      if (!plain) { look.push({ id: m.id, why: Chat.otherSum(circle, m.text) ? "sum" : m.text.includes("?") ? "question" : Chat.LATER.test(m.text) ? "later" : "unclear" }); continue; }
      if (got && author === receiver && named.length) {
        for (const from of named) proposals.push({ id: m.id, turn, from, kind: "got", quote: m.text });
      } else if (did && !got && author !== receiver && named.every((n) => n === receiver)) {
        proposals.push({ id: m.id, turn, from: author, kind: "said", quote: m.text });
      } else look.push({ id: m.id, why: "unclear" });
    }
    return { proposals, look };
  }
}
