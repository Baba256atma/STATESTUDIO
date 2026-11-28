/**
 * Next rewrites tsconfig.json when distDir is not the default `.next`.
 * A custom Render measurement directory must not leave that rewrite behind.
 */

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CONFIG_FILES = ["tsconfig.json", "next-env.d.ts"];

export function captureFrontendConfig(root) {
  return CONFIG_FILES.map((name) => {
    const file = join(root, name);
    return { file, bytes: existsSync(file) ? readFileSync(file) : null };
  });
}

export function restoreFrontendConfig(captured) {
  for (const entry of captured) {
    if (entry.bytes) writeFileSync(entry.file, entry.bytes);
  }
}
