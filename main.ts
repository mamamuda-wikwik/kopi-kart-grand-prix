// Kopi Kart Grand Prix — hand-in entrypoint for the make.fun kart bounty.
//
// Running `node main.ts` stages the playable game and its screenshots
// into the output folder, then asks the vendored kit library to build
// dossier.json from exactly what was staged. Node standard library only,
// no install step, and two runs in a row produce identical bytes.
//
// The game staged here: eight karts, three laps around a highland coffee
// circuit, item crates, drift turbos, boost pads and a finish arch —
// every sprite drawn in code, every sound synthesised in the browser.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));

// Where the hand-in lands. The grader provides a writable /output mount;
// MAKEFUN_OUTPUT_DIR overrides it for local runs. The final fallback is a
// folder inside the OS temp directory — writable even when the process
// starts at "/" with a read-only working directory and no environment.
function pickOutputDir(): string {
  const requested = process.env.MAKEFUN_OUTPUT_DIR;
  if (requested && requested.trim().length > 0) return requested;
  if (existsSync("/output")) return "/output";
  return join(tmpdir(), "kopi-kart-grand-prix-handin");
}

function stageTree(sourceName: string, outDir: string): void {
  const destination = join(outDir, sourceName);
  mkdirSync(destination, { recursive: true });
  cpSync(join(repoRoot, sourceName), destination, {
    recursive: true,
    dereference: false,
  });
}

function run(): void {
  const outDir = pickOutputDir();
  mkdirSync(outDir, { recursive: true });

  stageTree("game", outDir);
  stageTree("screenshots", outDir);

  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 256 * 1024 },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log(
    `kopi-kart-grand-prix: staged game + screenshots, dossier.json is ${dossier.length} bytes, in ${outDir}`,
  );
}

run();
