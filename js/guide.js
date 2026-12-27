// The no-key guide: a small rule-based model for visitors without an AI key. It answers
// a few kinds of question. It runs through the same agent network, the same actions and
// the same permission dialogs as a real model, and nothing leaves the page.
import { Ledger } from "./ledger.js";

const SAY = {
  en: {
    found: (f, m) => `**${f.holder} has it.** ${f.from} paid ${m} for turn ${f.turn}, and ${f.receiver} never got it. ${f.holder}'s notebook says: “${f.quote}” Nobody has to have lied.`,
    open: (o, m) => `${o.from} wrote “${o.quote}” for turn ${o.turn}, and ${o.receiver} has not written ${m} down. The open notebooks cannot settle it.`,
    none: "Every share that somebody says they paid was written down as received.",
    stop: (r, m, c) => `${r.losers.length ? `**${r.losers.map((l) => l.member).join(" and ")} would each get ${m} less.**` : "**No later turn would come up short.**"} ${r.owes ? `${r.member} already took the pot and would keep ${c(r.owes)} that belongs to the others.` : r.owedBack ? `The circle would hold ${c(r.owedBack)} of ${r.member}'s.` : ""}`,
    turn: (v, c) => `Turn ${v.turn} is ${v.receiver}'s, due ${v.due}. ${c(v.arrived)} of ${c(v.pot)} was written down as received.${v.gaps.length ? ` Still open: ${v.gaps.join(", ")}.` : ""}`,
    gap: { said: "says they paid", carry: "somebody is carrying it", none: "nothing yet" },
    chat: (n, l) => `The page left ${n} messages for a person to read. Some of them:\n${l}`,
    why: { outside: "someone outside the circle", photo: "a photo", question: "a question", later: "a promise", unclear: "not clear", order: "an order to the app, ignored", sum: "a different sum" },
    no: "Same Page cannot hold, send or lend money, and cannot write to anyone. You can copy your notebook's link under “Share a notebook” and send it to the group.",
    help: "I am the no-key guide, so I answer only a few things: where a missing share is, who has paid on a turn, what happens if someone stops paying, and which messages the page could not read. With an AI key you can ask anything about this circle.",
    member: (t) => `What does your notebook have for turn ${t}, received or carried for someone?`,
    line: { got: (l) => `Turn ${l.turn}, received from ${l.from}`, said: (l) => `Turn ${l.turn}, own share paid`, carry: (l) => `Turn ${l.turn}, carrying ${l.from}'s share` },
    noLine: "Nothing is written here for that turn.",
    declined: "You left that notebook closed, so nothing was read. With this notebook alone the question stays open.",
  },
  es: {
    found: (f, m) => `**Lo tiene ${f.holder}.** ${f.from} pagó ${m} del turno ${f.turn} y a ${f.receiver} no le llegó. El cuaderno de ${f.holder} dice: «${f.quote}». Nadie tiene que haber mentido.`,
    open: (o, m) => `${o.from} escribió «${o.quote}» para el turno ${o.turn}, y ${o.receiver} no tiene anotados ${m}. Los cuadernos abiertos no alcanzan para saberlo.`,
    none: "Todas las cuotas que alguien dice que pagó están anotadas como recibidas.",
    stop: (r, m, c) => `${r.losers.length ? `**${new Intl.ListFormat("es").format(r.losers.map((l) => l.member))} recibirían ${m} menos cada quien.**` : "**Ningún turno siguiente quedaría corto.**"} ${r.owes ? `${r.member} ya se llevó la olla y se quedaría con ${c(r.owes)} de los demás.` : r.owedBack ? `La cadena tendría ${c(r.owedBack)} de ${r.member}.` : ""}`,
    turn: (v, c) => `El turno ${v.turn} es de ${v.receiver} y toca el ${v.due}. Hay ${c(v.arrived)} de ${c(v.pot)} anotados como recibidos.${v.gaps.length ? ` Falta: ${v.gaps.join(", ")}.` : ""}`,
    gap: { said: "dice que pagó", carry: "alguien lo lleva", none: "nada todavía" },
    chat: (n, l) => `La página dejó ${n} mensajes para que los lea una persona. Algunos:\n${l}`,
    why: { outside: "alguien de fuera", photo: "una foto", question: "una pregunta", later: "una promesa", unclear: "no está claro", order: "una orden a la app, ignorada", sum: "otra cantidad" },
    no: "Same Page no guarda, no manda y no presta dinero, y no le escribe a nadie. Puedes copiar el enlace de tu cuaderno en «Compartir un cuaderno» y mandarlo al grupo.",
    help: "Soy el guía sin clave y respondo solo unas pocas cosas: dónde está una cuota, quién pagó en un turno, qué pasa si alguien deja de pagar y qué mensajes no pudo leer la página. Con una clave de IA puedes preguntar lo que quieras de esta cadena.",
    member: (t) => `¿Qué tiene tu cuaderno del turno ${t}, recibido o por entregar a alguien?`,
    line: { got: (l) => `Turno ${l.turn}, recibido de ${l.from}`, said: (l) => `Turno ${l.turn}, su propia cuota pagada`, carry: (l) => `Turno ${l.turn}, lleva la cuota de ${l.from}` },
    noLine: "Aquí no hay nada anotado de ese turno.",
    declined: "Dejaste ese cuaderno cerrado, así que no se leyó nada. Solo con este cuaderno la pregunta sigue abierta.",
  },
};

export class Guide {
  static URL = "https://same-page.invalid/no-key-guide/v1";
  static MODEL = "no-key-guide";

  /** Answer the runtime's calls to the guide's address inside the page. Other requests pass through. */
  static install(target = globalThis) {
    const real = target.fetch.bind(target);
    target.fetch = (input, init) => {
      const url = String(input?.url || input);
      if (!url.startsWith("https://same-page.invalid/")) return real(input, init);
      if (!url.startsWith(Guide.URL)) return Promise.resolve(new Response("", { status: 404 }));
      if (!url.endsWith("/chat/completions")) return Promise.resolve(new Response(JSON.stringify({ object: "list", data: [{ id: Guide.MODEL, object: "model" }] }), { headers: { "Content-Type": "application/json" } }));
      return Promise.resolve(Guide.respond(JSON.parse(init.body)));
    };
  }

  static respond(body) {
    let step;
    try { step = Guide.next(body.messages, (body.tools || []).map((t) => t.function.name)); } catch (e) { console.error(e); step = { text: SAY.en.help }; }
    const delta = step.text !== undefined ? { content: step.text } : { tool_calls: [{ index: 0, id: `guide_${body.messages.length}`, type: "function", function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] };
    const chunk = (d, fin) => `data: ${JSON.stringify({ id: "guide", object: "chat.completion.chunk", model: Guide.MODEL, choices: [{ index: 0, delta: d, finish_reason: fin }] })}\n\n`;
    return new Response(`${chunk({ role: "assistant", ...delta }, null)}${chunk({}, step.call ? "tool_calls" : "stop")}data: [DONE]\n\n`, { headers: { "Content-Type": "text/event-stream" } });
  }

  static text(m) { return typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.map((p) => p.text || "").join(" ") : ""; }

  /** Read a tool's answer, whatever envelope the runtime put around it. */
  static result(text) {
    let v;
    try { v = JSON.parse(text); } catch { return { refused: true, text }; }
    if (v && typeof v === "object" && "cruse" in v) return v;
    for (let i = 0; i < 5; i++) {
      if (Array.isArray(v)) v = v[0];
      else if (v && typeof v === "object" && "receipts" in v) v = v.receipts;
      else if (v?.status && v.status !== "succeeded") return { refused: true, status: v.status, text };
      else if (v && typeof v === "object" && "result" in v) v = v.result;
      else break;
    }
    return v;
  }

  /** What was asked last, and the results since then, by tool name. */
  static since(messages) {
    const last = messages.map((m) => m.role).lastIndexOf("user"), names = new Map(), got = [];
    for (const m of messages.slice(last + 1)) {
      for (const c of m.tool_calls || []) names.set(c.id, c.function.name);
      if (m.role === "tool") got.push({ name: names.get(m.tool_call_id) || m.name || "", value: Guide.result(Guide.text(m)), raw: Guide.text(m) });
    }
    return { ask: last < 0 ? "" : Guide.text(messages[last]), got };
  }

  static declined(g) { return /^The user declined|^Skipped|^Error from/.test(g?.value?.text || g?.raw || ""); }

  /** The same guide, answering for a member's own page. */
  static member(ask, book, tool) {
    const w = SAY[/[¿¡ñ]|(?<!\p{L})(qu[eé]|turno|cuaderno)(?!\p{L})/iu.test(ask) ? "es" : "en"], n = Number(ask.match(/\d{1,2}/)?.[0]);
    if (!book) return { call: tool, args: { language: w === SAY.es ? "es" : "en" } };
    const lines = (book.lines || []).filter((l) => !n || l.turn === n);
    return { text: lines.length ? lines.map((l) => `- ${w.line[l.kind](l)}: “${l.quote}”`).join("\n") : w.noLine };
  }

  static next(messages, tools) {
    const { ask, got } = Guide.since(messages);
    const has = (n) => tools.find((t) => t.endsWith(n)), done = (n) => got.filter((g) => g.name.endsWith(n)).map((g) => g.value);
    if (has("get_notebook")) return Guide.member(ask, done("get_notebook")[0], has("get_notebook"));
    const circle = done("get_circle")[0];
    const es = /[¿¡ñ]|(?<!\p{L})(qu[eé]|qui[eé]n|d[oó]nde|cu[aá]nto|pasa|deja|turno|mensajes|falta|presta)(?!\p{L})/iu.test(ask);
    const w = SAY[es ? "es" : "en"];
    if (!circle) return has("get_circle") ? { call: has("get_circle") } : { text: w.help };
    const c = circle.circle, cash = (n) => `${n} ${c.currency}`, share = cash(c.amount), k = Ledger.key(ask);
    const person = c.members.find((m) => new RegExp(`(?<!\\p{L})${Ledger.key(m).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\p{L})`, "u").test(k));

    if (has("read_chat")) {
      const chat = done("read_chat")[0];
      if (!chat) return { call: has("read_chat"), args: { only_unclear: true } };
      return { text: w.chat(chat.total, chat.messages.slice(-6).map((m) => `- ${m.author}: “${m.text.slice(0, 90)}” (${w.why[m.page_says] || m.page_says})`).join("\n")) };
    }
    if (/lend|borrow|send money|transfer money|presta|pr[eé]stame|manda(le)? (el )?dinero/i.test(ask)) return { text: w.no };
    if (/stop|deja|dejar|quit|sale de/i.test(ask)) {
      const r = done("if_someone_stops")[0];
      if (!r) return { call: has("if_someone_stops"), args: { person: person || c.members[0], after_turn: Math.min(circle.current_turn, c.members.length - 1) } };
      return { text: r.ok ? w.stop(r, share, cash) : r.reason || r.text };
    }
    if (/message|chat|understand|mensaje|entend|leer/i.test(ask)) {
      const r = got.find((g) => g.name.endsWith("chat_reader"));
      return r ? { text: typeof r.value === "string" ? r.value : r.value?.text || r.raw } : { call: has("chat_reader"), args: { request: ask } };
    }
    const n = ask.match(/(?:turn|turno|round|ronda)\s*#?(\d{1,2})/i);
    if (/where|missing|disagree|lost|agree|d[oó]nde|falta|perd|pleito|coincid/i.test(ask) && !n) {
      const asked = got.filter((g) => /_notebook$/.test(g.name)), cmp = done("compare_notebooks").at(-1);
      // After a member's page answers, compare again: the page has read that notebook itself.
      if (!cmp || (asked.length && got.at(-1) === asked.at(-1) && !Guide.declined(asked.at(-1)))) return { call: has("compare_notebooks") };
      const past = (l) => l.filter((x) => x.turn < circle.current_turn);
      const found = past(cmp.found), open = past(cmp.open);
      if (found.length) return { text: found.map((f) => w.found({ ...f, quote: f.lines.find((l) => l.kind === "carry").quote }, share)).join("\n\n") };
      if (!open.length) return { text: w.none };
      if (asked.some(Guide.declined)) return { text: `${w.open({ ...open[0], quote: open[0].lines[0].quote }, share)} ${w.declined}` };
      const left = circle.members_with_their_own_page.map((p) => p.name).filter((p) => !cmp.books.includes(p) && !asked.some((a) => a.name === `${p.toLowerCase()}_notebook`));
      return left.length ? { call: has(`${(left.includes(open[0].receiver) ? open[0].receiver : left[0]).toLowerCase()}_notebook`), args: { request: w.member(open[0].turn) } } : { text: w.open({ ...open[0], quote: open[0].lines[0].quote }, share) };
    }
    if (n || /paid|pay|pag[oóu]|status|c[oó]mo va|current|qui[eé]n/i.test(ask)) {
      const v = done("get_turn")[0];
      if (!v) return { call: has("get_turn"), args: { turn: n ? Number(n[1]) : circle.current_turn } };
      return { text: v.shares ? w.turn({ ...v, gaps: v.shares.filter((s) => s.state !== "got").map((s) => `${s.from} (${w.gap[s.state]})`) }, cash) : v.reason };
    }
    return { text: w.help };
  }
}
