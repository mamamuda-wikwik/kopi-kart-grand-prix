// Kopi Kart Grand Prix — make.fun hand-in entrypoint.
// Copies game/ and screenshots/ into the output directory and writes
// dossier.json with the kit library, byte for byte as the gate rebuilds
// it. Runs on Node 22 with the standard library only, twice identically.
// The game itself: 8 karts, 3 laps, item crates, drift turbos, boost
// pads and a finish arch, drawn and sounded entirely in code.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));

// The grader mounts a writable /output; outside it, MAKEFUN_OUTPUT_DIR
// stands in. The last-resort fallback is the OS temp dir, which is
// writable even when the working directory is "/" and read-only.
function outputDir(): string {
  const fromEnv = process.env.MAKEFUN_OUTPUT_DIR;
  if (fromEnv && fromEnv.length > 0) return fromEnv;
  if (existsSync("/output")) return "/output";
  return join(tmpdir(), "kopi-kart-grand-prix-output");
}

function copyTree(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true, dereference: false });
}

function main(): void {
  const out = outputDir();
  mkdirSync(out, { recursive: true });

  copyTree(join(here, "game"), join(out, "game"));
  copyTree(join(here, "screenshots"), join(out, "screenshots"));

  const dossier = buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 256 * 1024 },
    game_max_files: 993,
    game_max_bytes: 48 * 1024 * 1024,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(out, "dossier.json"), dossier);
  console.log(`kopi-kart-grand-prix: wrote game, screenshots and dossier.json (${dossier.length} bytes) to ${out}`);
}

main();
