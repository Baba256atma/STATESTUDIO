import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  assertIsolatedTestArtifactDirectory,
  createIsolatedTestArtifactDirectory,
  repositoryRootForTestArtifacts,
} from "./nexoraTestArtifactIsolation.ts";

test("isolated test output is created outside the repository", () => {
  const directory = createIsolatedTestArtifactDirectory("isolation-contract");
  assert.equal(assertIsolatedTestArtifactDirectory(directory), directory);
  assert.equal(directory.startsWith(repositoryRootForTestArtifacts()), false);
});

test("a repository path is refused and is not a fallback", () => {
  assert.throws(
    () => assertIsolatedTestArtifactDirectory(repositoryRootForTestArtifacts()),
    /inside the repository/,
  );
  assert.throws(
    () => assertIsolatedTestArtifactDirectory(join(repositoryRootForTestArtifacts(), "frontend", "artifacts")),
    /inside the repository/,
  );
  const outside = mkdtempSync(join(tmpdir(), "nexora-isolation-guard-"));
  assert.equal(assertIsolatedTestArtifactDirectory(outside), outside);
});
