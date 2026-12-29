// Stops a release whose version has no entry at the top of the /versoes page.
import { readFileSync } from "node:fs";

const version = (process.argv[2] ?? "").replace(/^v/, "");
const file = new URL("../src/pages/versions/versions.ts", import.meta.url);
const list = readFileSync(file, "utf8").split("export const VERSIONS")[1] ?? "";
const latest = list.match(/version: "([^"]+)"/)?.[1];

if (!version || latest !== version) {
  console.error(
    `A versão ${version || "(vazia)"} não está no topo da página /versoes, que começa em ${latest}. ` +
      "Escreva as novidades em src/pages/versions/versions.ts, envie para a main e refaça a tag.",
  );
  process.exit(1);
}
console.log(`Novidades da versão ${version} encontradas.`);
