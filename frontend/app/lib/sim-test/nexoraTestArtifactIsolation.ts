/**
 * Temporary output for tests that serialize evidence.
 * The directory is never a tracked repository path, and initialization failure
 * does not fall back to one.
 */

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REPOSITORY_ROOT = resolve(fileURLToPath(new URL("../../../../", import.meta.url)));

export function repositoryRootForTestArtifacts(): string {
  return REPOSITORY_ROOT;
}

export function assertIsolatedTestArtifactDirectory(directory: string): string {
  const resolved = resolve(directory);
  const fromRoot = relative(REPOSITORY_ROOT, resolved);
  const insideRepository = fromRoot === "" || (!fromRoot.startsWith("..") && !isAbsolute(fromRoot));
  if (!isAbsolute(resolved) || insideRepository) {
    throw new Error(
      `Test artifact directory ${resolved} is inside the repository. Refusing to write.`,
    );
  }
  return resolved;
}

export function createIsolatedTestArtifactDirectory(owner: string): string {
  const safeOwner = owner.replace(/[^a-z0-9-]/gi, "-").replace(/-+/g, "-").slice(0, 48) || "test";
  let created: string;
  try {
    created = mkdtempSync(join(tmpdir(), `nexora-${safeOwner}-`));
  } catch (cause) {
    throw new Error(
      `Isolated test output could not be created for ${safeOwner}. Repository paths are not a fallback.`,
      { cause },
    );
  }
  return assertIsolatedTestArtifactDirectory(created);
}
