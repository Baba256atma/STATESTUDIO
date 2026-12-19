import { NextResponse } from "next/server";

import type { HostedManagementOutcome } from "./hostedManagementPersistence.ts";

export function hostedManagementFailure(outcome: Exclude<HostedManagementOutcome, "AUTHORIZED">): NextResponse {
  if (outcome === "NOT_AUTHENTICATED") return NextResponse.json({ error: "authentication_required" }, { status: 401 });
  if (outcome === "UNAVAILABLE" || outcome === "SCHEMA_UNAVAILABLE") {
    return NextResponse.json({ error: outcome === "SCHEMA_UNAVAILABLE" ? "management_schema_unavailable" : "workspace_unavailable" }, { status: 503 });
  }
  if (outcome === "INVALID") return NextResponse.json({ error: "invalid_workspace" }, { status: 400 });
  if (outcome === "CONFLICT") return NextResponse.json({ error: "revision_conflict" }, { status: 409 });
  if (outcome === "DECK_NOT_FOUND") return NextResponse.json({ error: "deck_not_found" }, { status: 404 });
  if (outcome === "DATASET_NOT_FOUND") return NextResponse.json({ error: "dataset_not_found" }, { status: 404 });
  if (outcome === "OBJECT_NOT_FOUND") return NextResponse.json({ error: "object_not_found" }, { status: 404 });
  return NextResponse.json({ error: "workspace_not_found" }, { status: 404 });
}
