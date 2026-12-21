/**
 * Manager-facing Data status projection for /executive.
 *
 * Reuses RDI / Data Reality source truth. Does not create a second
 * Data Reality state machine.
 */

import type { NexoraDatasetSource } from "@/app/lib/data-reality/dataRealityContracts";

export const nexoraMVPExecutiveDataStatusIdentity =
  "MVP:1/NexoraExecutiveDataStatusProjection" as const;

export type NexoraExecutiveDataStatusKind =
  | "local"
  | "imported"
  | "live"
  | "limited"
  | "stale";

export type NexoraExecutiveDataStatus = Readonly<{
  kind: NexoraExecutiveDataStatusKind;
  label: string;
}>;

export type ProjectNexoraExecutiveDataStatusInput = Readonly<{
  /** True only when an explicit validated RDI dataset is active. */
  readonly usesActiveDataSource: boolean;
  readonly datasetSource?: NexoraDatasetSource | null;
  readonly liveObservationActive: boolean;
  readonly csvImportActive: boolean;
  readonly hasUnresolvedReality: boolean;
  readonly stale?: boolean;
}>;

export function projectNexoraExecutiveDataStatus(
  input: ProjectNexoraExecutiveDataStatusInput,
): NexoraExecutiveDataStatus {
  if (input.stale === true && input.usesActiveDataSource) {
    return Object.freeze({ kind: "stale", label: "Stale" });
  }

  if (input.liveObservationActive && input.usesActiveDataSource) {
    if (input.hasUnresolvedReality) {
      return Object.freeze({ kind: "limited", label: "Limited" });
    }
    return Object.freeze({ kind: "live", label: "Live" });
  }

  if (
    input.csvImportActive &&
    input.usesActiveDataSource &&
    (input.datasetSource === "csv" || input.datasetSource == null)
  ) {
    if (input.hasUnresolvedReality) {
      return Object.freeze({ kind: "limited", label: "Limited" });
    }
    return Object.freeze({ kind: "imported", label: "Imported" });
  }

  if (input.usesActiveDataSource && input.datasetSource === "csv") {
    return Object.freeze({ kind: "imported", label: "Imported" });
  }

  if (
    input.usesActiveDataSource &&
    (input.datasetSource === "api" || input.datasetSource === "database")
  ) {
    return Object.freeze({ kind: "live", label: "Live" });
  }

  if (input.hasUnresolvedReality && input.usesActiveDataSource) {
    return Object.freeze({ kind: "limited", label: "Limited" });
  }

  return Object.freeze({ kind: "local", label: "Local" });
}

export type NexoraExecutiveStorageStatusKind =
  | NexoraExecutiveDataStatusKind
  | "hosted"
  | "connecting"
  | "unavailable"
  | "session-expired"
  | "checking";

export type NexoraExecutiveStorageStatus = Readonly<{
  kind: NexoraExecutiveStorageStatusKind;
  label: string;
  title: string;
}>;

export function projectNexoraExecutiveStorageStatus(input: {
  readonly hostedWorkspace: boolean;
  readonly hydrating: boolean;
  readonly sessionExpired: boolean;
  readonly connectionUnavailable: boolean;
  readonly datasetStatus: NexoraExecutiveDataStatus;
}): NexoraExecutiveStorageStatus {
  if (!input.hostedWorkspace) {
    return Object.freeze({
      kind: input.datasetStatus.kind,
      label: input.datasetStatus.label,
      title: input.datasetStatus.kind === "imported"
        ? "An imported dataset is active."
        : input.datasetStatus.kind === "live"
          ? "A live data source is active. This does not confirm that every record is hosted."
          : input.datasetStatus.kind === "limited"
            ? "Data is available with unresolved items."
            : input.datasetStatus.kind === "stale"
              ? "The active data source needs review."
              : "Data is stored in this browser.",
    });
  }
  if (input.sessionExpired) {
    return Object.freeze({
      kind: "session-expired",
      label: "Session expired",
      title: "Hosted workspace. Sign in again to continue. Some features are stored in this browser.",
    });
  }
  if (input.hydrating) {
    return Object.freeze({
      kind: "checking",
      label: "Checking storage",
      title: "Checking where this workspace is stored.",
    });
  }
  if (input.connectionUnavailable) {
    return Object.freeze({
      kind: "unavailable",
      label: "Connection unavailable",
      title: "Hosted workspace. The database connection is unavailable. Some features are stored in this browser.",
    });
  }
  return Object.freeze({
    kind: "hosted",
    label: "Hosted",
    title: "Hosted workspace. Some features are stored in this browser.",
  });
}
