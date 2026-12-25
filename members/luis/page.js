import { MemberNotebook } from "./notebook.js";
import { WORDS } from "../../js/words.js";

const lang = new URLSearchParams(location.search).get("lang") === "es" ? "es" : "en";
const T = {
  en: { h: "Luis keeps this page", p: "It holds one side of an invented savings circle. When another member asks, their page can read it, and nobody else's story is told here.", ah: "Ask Luis's page", ap: "It answers only from these lines, in your browser, with the AI key you choose. Your messages go to that provider.", home: "Back to Carmen's page" },
  es: { h: "Luis lleva esta página", p: "Tiene un solo lado de una cadena de ahorro inventada. Cuando otra persona lo pide, su página puede leerla. Aquí no se cuenta la historia de nadie más.", ah: "Pregúntale a la página de Luis", ap: "Responde solo con estas líneas, en tu navegador y con la clave de IA que elijas. Tus mensajes van a ese proveedor.", home: "Volver a la página de Carmen" },
}[lang];
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); n.className = cls; if (text) n.textContent = text; return n; };
const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");
document.documentElement.lang = lang;
for (const k of ["h", "p", "ah", "ap", "home"]) $(k).textContent = T[k];
if (lang === "es") $("home").href += "?lang=es";
const W = WORDS[lang], book = await MemberNotebook.read(lang);
$("book-h").textContent = fill(W.bookH, { name: book.owner });
let turn = 0;
for (const e of book.lines) {
  if (e.turn !== turn) { turn = e.turn; $("lines").append(el("li", "t", `${W.col} ${turn}, ${book.circle.members[turn - 1]}`)); }
  const li = el("li", "l"), text = el("span", "", fill({ got: W.lineGot, said: W.lineSaid, carry: W.lineCarry }[e.kind], e));
  text.append(el("span", "q", e.quote)); li.append(el("i", `dot ${e.kind}`), text); $("lines").append(li);
}
