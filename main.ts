// Kopi Kart Grand Prix — make.fun entry builder (Node stdlib only)
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const outputDir =
  process.env.MAKEFUN_OUTPUT_DIR ||
  (existsSync("/output") ? "/output" : join(tmpdir(), "kopi-kart-grand-prix-output"));

mkdirSync(outputDir, { recursive: true });
mkdirSync(join(outputDir, "screenshots"), { recursive: true });
mkdirSync(join(outputDir, "game"), { recursive: true });
for (const name of ["game", "screenshots"]) {
  const src = join(root, name);
  if (existsSync(src)) cpSync(src, join(outputDir, name), { recursive: true });
}

const dossier = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);
console.log(`Kopi Kart Grand Prix staged -> ${outputDir}`);
console.log(`dossier.json written (${Buffer.byteLength(String(dossier))} bytes)`);
