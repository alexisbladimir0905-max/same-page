// Draws the circle: one notebook per person around the pot.
const COLORS = ["#ffb81c", "#ff8a5c", "#f4d9ff", "#9ee6c3", "#8fd0ff", "#ffe48a", "#ffb3c9", "#c9e27a"];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

export class Table {
  /** One turn as an SVG string. `view` is Ledger.turn(), `found` the share being carried, if any. */
  static draw({ circle, view, found, money, t, label }) {
    const n = circle.members.length, W = 640, H = 540, cx = 320, cy = 268;
    const rx = 242, ry = 196, small = n > 8, bw = small ? 66 : 122, bh = small ? 46 : 66;
    const pos = circle.members.map((_, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / n; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
    const at = (name) => pos[circle.members.indexOf(name)];
    const state = new Map(view.shares.map((s) => [s.from, s.state]));
    const color = { got: "#fff", carry: "#8fd0ff", said: "#ff9dbd", none: "rgba(255,255,255,.34)" };
    let paths = "", coins = "", seats = "";
    // Where a line from the seat at `a` towards `b` leaves the notebook, plus a small gap.
    const out = (a, b, gap = 9) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, k = Math.min((bw / 2) / (Math.abs(dx) || 1e-6), (bh / 2) / (Math.abs(dy) || 1e-6)); return [a[0] + dx * k + (dx / d) * gap, a[1] + dy * k + (dy / d) * gap]; };
    const edge = (a, b, ra, rb) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / d, uy = (b[1] - a[1]) / d; return [[a[0] + ux * ra, a[1] + uy * ra], [b[0] - ux * rb, b[1] - uy * rb]]; };
    const coin = ([x, y], ring = "#8a5a00") => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="17" fill="#ffd257" stroke="${ring}" stroke-width="2.5"/><text text-anchor="middle" y="5.5" font-size="15" font-weight="700" fill="#3a2600">${esc(circle.amount)}</text></g>`;
    for (const s of view.shares) {
      const p = at(s.from), a = out(p, [cx, cy]), b = edge([cx, cy], p, Math.abs(p[0] - cx) < 40 ? 62 : 92, 0)[0];
      const carried = found && found.from === s.from;
      if (carried) {
        const h = at(found.holder), r = at(view.receiver);
        const bend = (u, v) => { const m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2], k = 0.18; return `M${u.map((x) => x.toFixed(1)).join(" ")}Q${(m[0] + (m[0] - cx) * k).toFixed(1)} ${(m[1] + (m[1] - cy) * k).toFixed(1)} ${v.map((x) => x.toFixed(1)).join(" ")}`; };
        const [u, v, w, z] = [out(p, h), out(h, p), out(h, r), out(r, h)];
        paths += `<path d="${bend(u, v)}" fill="none" stroke="#8fd0ff" stroke-width="5" stroke-linecap="round"/><path class="walk" d="${bend(w, z)}" fill="none" stroke="#8fd0ff" stroke-width="5" stroke-linecap="round"/>`;
        coins += coin([h[0] + bw / 2 - 4, h[1] - bh / 2 + 2], "#1f6fb2");
        continue;
      }
      const dash = s.state === "none" ? ' stroke-dasharray="2 10"' : s.state === "said" ? ' stroke-dasharray="12 9"' : "";
      paths += `<path class="path" d="M${a.map((x) => x.toFixed(1)).join(" ")}L${b.map((x) => x.toFixed(1)).join(" ")}" stroke="${color[s.state]}" stroke-width="${s.state === "got" ? 5 : 4}" stroke-linecap="round"${dash}/>`;
      if (s.state === "said") coins += `<g transform="translate(${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)})"><circle r="16" fill="#fff" stroke="#c8235f" stroke-width="3"/><text text-anchor="middle" y="7" font-size="20" font-weight="700" fill="#c8235f">?</text></g>`;
    }
    circle.members.forEach((m, i) => {
      const [x, y] = pos[i], rec = m === view.receiver, st = rec ? "receiver" : state.get(m) || "none", c = COLORS[i % COLORS.length];
      const fs = small ? 13 : 17, name = m.length > (small ? 8 : 11) ? `${m.slice(0, small ? 7 : 10)}…` : m;
      seats += `<g class="seat" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((i * 37) % 9) - 4})">
<rect x="${-bw / 2 + 3}" y="${-bh / 2 + 5}" width="${bw}" height="${bh}" rx="7" fill="rgba(5,38,28,.42)"/>
<rect x="${-bw / 2}" y="${-bh / 2}" width="${bw}" height="${bh}" rx="7" fill="${c}"${rec ? ' stroke="#fff" stroke-width="4"' : ""}/>
<path d="M${-bw / 2 + 11} ${-bh / 2}V${bh / 2}" stroke="rgba(16,41,31,.32)" stroke-width="2"/>
<text x="6" y="${small ? 0 : -2}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="#10291f">${esc(name)}</text>
<text x="6" y="${small ? 14 : 18}" text-anchor="middle" font-size="${small ? 11 : 13.5}" font-weight="500" fill="#10291f">${esc(small ? "" : t(`s_${st}`))}</text></g>`;
    });
    const full = view.pot ? view.arrived / view.pot : 0, top = 41 - 72 * full;
    // A cooking pot: in Spanish the pot of a circle is "la olla".
    const pot = `<g transform="translate(${cx} ${cy})"><ellipse cx="4" cy="50" rx="78" ry="16" fill="rgba(5,38,28,.4)"/>
<path d="M-82-16h-14a9 9 0 0 0 0 18h14M82-16h14a9 9 0 0 1 0 18H82" fill="none" stroke="#dfe9e4" stroke-width="8"/>
<clipPath id="belly"><path d="M-74-34H74V22a26 26 0 0 1-26 26H-48A26 26 0 0 1-74 22Z"/></clipPath>
<path d="M-74-34H74V22a26 26 0 0 1-26 26H-48A26 26 0 0 1-74 22Z" fill="#fff"/><g clip-path="url(#belly)"><rect x="-80" y="${top.toFixed(1)}" width="160" height="100" fill="#ffd257"/></g>
<rect x="-80" y="-42" width="160" height="12" rx="6" fill="#dfe9e4"/>
<text text-anchor="middle" y="6" font-size="30" font-weight="750" fill="#10291f" style="font-family:Brico">${esc(money(view.arrived))}</text><text text-anchor="middle" y="28" font-size="15" font-weight="600" fill="#10291f">/ ${esc(money(view.pot))}</text></g>`;
    return `<svg viewBox="0 30 ${W} ${H - 50}" role="img" aria-label="${esc(label)}">${paths}${pot}${seats}${coins}</svg>`;
  }
}
