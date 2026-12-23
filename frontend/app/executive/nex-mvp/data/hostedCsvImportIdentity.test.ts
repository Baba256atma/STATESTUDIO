import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  csvCanonicalSourceContextId,
  csvCanonicalSourceContextIdFromImport,
  parseCsvDeterministically,
  prepareCsvRealDataImport,
  suggestCsvColumnMappings,
} from "../../../lib/data-reality/csvRealDataVerticalSlice.ts";
import { interpretCsvSemantics } from "../../../lib/data-reality/csvSemanticUnderstanding.ts";
import {
  getCsvRealDataImport,
  installAuthoritativeWorkspaceCsv,
  listCsvRealDataImports,
  resetCsvRealDataImportStoreForTests,
} from "../../../lib/data-reality/csvRealDataImportStore.ts";
import { MANUFACTURING_REPLACEMENT_CSV } from "../../../lib/nexo-family/nexoFamilyBusinessFixtures.ts";

const here = dirname(fileURLToPath(import.meta.url));
const flow = readFileSync(join(here, "NexoraCsvRealDataImportFlow.tsx"), "utf8");

test("hosted CSV review keeps the server Dataset identity through validation and accept lookup", () => {
  assert.match(flow, /sourceContextId: review\.prepared\.sourceContextId/);
  assert.match(flow, /flow\.input\.sourceContextId \?\? flow\.prepared\?\.sourceContextId/);
  assert.match(flow, /listCsvRealDataImports\(props\.workspaceId\)\.find\(\(entry\) => entry\.importId === flow\.prepared\?\.importId\)/);
});

test("re-preparing a hosted CSV without the server source identity falls back to the filename", () => {
  const workspaceId = "ws_aaaaaaaaaaaaaaaaaa";
  const importId = "pnd_bbbbbbbbbbbbbbbbbb";
  const fileName = "nem-host-05-production.csv";
  const importedAt = "2026-11-16T00:00:00.000Z";
  const parse = parseCsvDeterministically(MANUFACTURING_REPLACEMENT_CSV);
  const mapping = interpretCsvSemantics({
    input: {
      workspaceId,
      fileName,
      fileSize: MANUFACTURING_REPLACEMENT_CSV.length,
      csvText: MANUFACTURING_REPLACEMENT_CSV,
      importId,
      importedAt,
    },
    parse,
    structural: suggestCsvColumnMappings(parse.columns, importId),
  });
  const hostedIdentity = csvCanonicalSourceContextIdFromImport(workspaceId, importId);
  const filenameIdentity = csvCanonicalSourceContextId(workspaceId, fileName);
  const withoutIdentity = prepareCsvRealDataImport({
    workspaceId,
    fileName,
    fileSize: MANUFACTURING_REPLACEMENT_CSV.length,
    csvText: MANUFACTURING_REPLACEMENT_CSV,
    importId,
    importedAt,
  }, mapping);
  const withIdentity = prepareCsvRealDataImport({
    workspaceId,
    fileName,
    fileSize: MANUFACTURING_REPLACEMENT_CSV.length,
    csvText: MANUFACTURING_REPLACEMENT_CSV,
    importId,
    importedAt,
    sourceContextId: hostedIdentity,
  }, mapping);

  assert.equal(withoutIdentity.sourceContextId, filenameIdentity);
  assert.notEqual(withoutIdentity.sourceContextId, hostedIdentity);
  assert.equal(withIdentity.sourceContextId, hostedIdentity);
  assert.equal(withIdentity.ready, true);

  resetCsvRealDataImportStoreForTests();
  installAuthoritativeWorkspaceCsv([{
    workspaceId,
    sourceContextId: hostedIdentity,
    importId,
    committedAt: importedAt,
    prepared: withIdentity,
  }]);
  assert.equal(getCsvRealDataImport(workspaceId, withoutIdentity.sourceContextId), null);
  assert.equal(getCsvRealDataImport(workspaceId, hostedIdentity)?.importId, importId);
  assert.equal(listCsvRealDataImports(workspaceId).find((entry) => entry.importId === importId)?.sourceContextId, hostedIdentity);
});
