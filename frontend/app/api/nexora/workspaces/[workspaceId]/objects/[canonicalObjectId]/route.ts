import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import {
  hostedObjectBodyRejected,
  readAuthorizedHostedObject,
  updateAuthorizedHostedObject,
} from "@/app/lib/workspace-auth/hostedObjectCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; canonicalObjectId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId, canonicalObjectId } = await context.params;
  const loaded = await readAuthorizedHostedObject({
    principal,
    workspaceId,
    canonicalObjectId: decodeURIComponent(canonicalObjectId),
  });
  if (!loaded.ok) return hostedManagementFailure(loaded.outcome);
  return NextResponse.json({ object: loaded.value });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ workspaceId: string; canonicalObjectId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId, canonicalObjectId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return hostedManagementFailure("INVALID");
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || hostedObjectBodyRejected(body)) {
    return hostedManagementFailure("INVALID");
  }
  const record = body as { displayName?: unknown; description?: unknown; responsibility?: unknown; expectedRevision?: unknown };
  const updated = await updateAuthorizedHostedObject({
    principal,
    workspaceId,
    canonicalObjectId: decodeURIComponent(canonicalObjectId),
    displayName: record.displayName,
    description: record.description,
    responsibility: record.responsibility,
    expectedRevision: record.expectedRevision,
  });
  if (!updated.ok) return hostedManagementFailure(updated.outcome);
  return NextResponse.json({ object: updated.value });
}
