/**
 * NEM-HOST-06 — authenticated workspace business persistence.
 * Request identity fields are not ownership.
 */

import { NextResponse } from "next/server";

import { authorizeHostedDataRequest, ownershipShaped } from "./hostedManagerDataHttp.ts";
import {
  HostedBusinessError,
  readHostedBusinessSnapshot,
  replaceHostedBusinessSnapshot,
} from "./hostedBusinessPersistence.ts";

function failure(error: HostedBusinessError): NextResponse {
  const status = error.code === "data_store_unavailable" || error.code === "management_schema_unavailable"
    ? 503
    : error.code === "workspace_not_found"
      ? 404
      : error.code === "stale_revision"
        ? 409
        : 400;
  return NextResponse.json({ error: error.code }, { status });
}

export async function getHostedBusiness(workspaceId: string): Promise<NextResponse> {
  const refused = await authorizeHostedDataRequest(workspaceId);
  if (refused) return refused;
  try {
    return NextResponse.json(await readHostedBusinessSnapshot(workspaceId));
  } catch (error) {
    if (error instanceof HostedBusinessError) return failure(error);
    return NextResponse.json({ error: "data_store_unavailable" }, { status: 503 });
  }
}

export async function putHostedBusiness(workspaceId: string, body: unknown): Promise<NextResponse> {
  const refused = await authorizeHostedDataRequest(workspaceId);
  if (refused) return refused;
  if (ownershipShaped(body)) return NextResponse.json({ error: "invalid_record" }, { status: 400 });
  const record = body && typeof body === "object" ? body as {
    expectedRevision?: unknown;
    kpiSelections?: unknown;
    decisionDomain?: unknown;
    goalRelationships?: unknown;
    problems?: unknown;
  } : null;
  if (!record || typeof record.expectedRevision !== "number" || !Array.isArray(record.kpiSelections) || !Array.isArray(record.goalRelationships)) {
    return NextResponse.json({ error: "invalid_record" }, { status: 400 });
  }
  try {
    return NextResponse.json(await replaceHostedBusinessSnapshot(workspaceId, {
      expectedRevision: record.expectedRevision,
      kpiSelections: record.kpiSelections,
      decisionDomain: record.decisionDomain,
      goalRelationships: record.goalRelationships,
      problems: record.problems,
    }));
  } catch (error) {
    if (error instanceof HostedBusinessError) return failure(error);
    return NextResponse.json({ error: "data_store_unavailable" }, { status: 503 });
  }
}
