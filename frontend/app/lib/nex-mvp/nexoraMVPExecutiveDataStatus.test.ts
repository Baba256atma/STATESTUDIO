import assert from "node:assert/strict";
import test from "node:test";

import { projectNexoraExecutiveDataStatus, projectNexoraExecutiveStorageStatus } from "./nexoraMVPExecutiveDataStatus.ts";

test("default /executive demo data is Local, not Live", () => {
  const status = projectNexoraExecutiveDataStatus({
    usesActiveDataSource: false,
    liveObservationActive: false,
    csvImportActive: false,
    hasUnresolvedReality: true,
  });
  assert.equal(status.kind, "local");
  assert.equal(status.label, "Local");
});

test("validated CSV import is Imported", () => {
  const status = projectNexoraExecutiveDataStatus({
    usesActiveDataSource: true,
    datasetSource: "csv",
    liveObservationActive: false,
    csvImportActive: true,
    hasUnresolvedReality: false,
  });
  assert.equal(status.kind, "imported");
  assert.equal(status.label, "Imported");
});

test("live connected observation is Live", () => {
  const status = projectNexoraExecutiveDataStatus({
    usesActiveDataSource: true,
    datasetSource: "api",
    liveObservationActive: true,
    csvImportActive: false,
    hasUnresolvedReality: false,
  });
  assert.equal(status.kind, "live");
  assert.equal(status.label, "Live");
});

test("stale active source is Stale", () => {
  const status = projectNexoraExecutiveDataStatus({
    usesActiveDataSource: true,
    datasetSource: "api",
    liveObservationActive: true,
    csvImportActive: false,
    hasUnresolvedReality: false,
    stale: true,
  });
  assert.equal(status.kind, "stale");
  assert.equal(status.label, "Stale");
});

test("unresolved live source is Limited", () => {
  const status = projectNexoraExecutiveDataStatus({
    usesActiveDataSource: true,
    datasetSource: "api",
    liveObservationActive: true,
    csvImportActive: false,
    hasUnresolvedReality: true,
  });
  assert.equal(status.kind, "limited");
  assert.equal(status.label, "Limited");
});

test("hosted workspace storage is Hosted and does not fall back to Local", () => {
  const local = projectNexoraExecutiveDataStatus({
    usesActiveDataSource: false,
    liveObservationActive: false,
    csvImportActive: false,
    hasUnresolvedReality: false,
  });
  const hosted = projectNexoraExecutiveStorageStatus({
    hostedWorkspace: true,
    hydrating: false,
    sessionExpired: false,
    connectionUnavailable: false,
    datasetStatus: local,
  });
  assert.equal(hosted.kind, "hosted");
  assert.equal(hosted.label, "Hosted");
  assert.match(hosted.title, /Hosted workspace/);
  const interrupted = projectNexoraExecutiveStorageStatus({
    hostedWorkspace: true,
    hydrating: false,
    sessionExpired: false,
    connectionUnavailable: true,
    datasetStatus: local,
  });
  assert.equal(interrupted.label, "Connection unavailable");
  assert.notEqual(interrupted.label, "Local");
  const expired = projectNexoraExecutiveStorageStatus({
    hostedWorkspace: true,
    hydrating: false,
    sessionExpired: true,
    connectionUnavailable: false,
    datasetStatus: local,
  });
  assert.equal(expired.label, "Session expired");
  const localOnly = projectNexoraExecutiveStorageStatus({
    hostedWorkspace: false,
    hydrating: false,
    sessionExpired: false,
    connectionUnavailable: false,
    datasetStatus: local,
  });
  assert.equal(localOnly.label, "Local");
});
