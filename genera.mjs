// Escribe los sitios de Rosa y Luis: cuaderno, página, red y puente.
import { mkdirSync, writeFileSync } from "node:fs";
import { Sample } from "./site/js/sample.js";
import { Notebook } from "./site/js/ledger.js";
for (const who of ["Rosa", "Luis"]) {
  const dir = `site/members/${who.toLowerCase()}`;
  mkdirSync(dir, { recursive: true });
  for (const lang of ["en", "es"]) writeFileSync(`${dir}/notebook.${lang}.txt`, `${Notebook.pack(Sample.notebook(who, lang))}\n`);
}
console.log("cuadernos listos");
