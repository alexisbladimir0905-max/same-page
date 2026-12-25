// Luis's side of the example circle, read from this page's own published notebook.
import { Ledger, Notebook } from "../../js/ledger.js";

export class MemberNotebook {
  static async read(lang = "en") {
    const res = await fetch(new URL(`./notebook.${lang === "es" ? "es" : "en"}.txt`, import.meta.url));
    if (!res.ok) throw new Error(`The notebook answered ${res.status}.`);
    const r = Notebook.unpack((await res.text()).trim());
    if (!r.ok) throw new Error(r.reason);
    const c = r.book.circle;
    return { example: true, owner: r.book.owner, circle: { ...c, turns: c.members.map((m, i) => ({ turn: i + 1, receives: m, due: Ledger.dueDate(c, i + 1) })) }, lines: r.book.entries };
  }

  static action(extra = {}) {
    return {
      name: "get_notebook", effect: "read",
      description: "Read Luis's notebook: the circle, its turns, and each line with its turn, whose share it is, what kind of line, the date and the words. Changes nothing.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => MemberNotebook.read(),
      ...extra,
    };
  }
}
