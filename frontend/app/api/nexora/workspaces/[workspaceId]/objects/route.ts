import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import {
  createAuthorizedHostedObject,
  hostedObjectBodyRejected,
  listAuthorizedHostedObjects,
} from "@/app/lib/workspace-auth/hostedObjectCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId } = await context.params;
  const listed = await listAuthorizedHostedObjects({ principal, workspaceId });
  if (!listed.ok) return hostedManagementFailure(listed.outcome);
  return NextResponse.json(listed.value);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return hostedManagementFailure("INVALID");
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || hostedObjectBodyRejected(body)) {
    return hostedManagementFailure("INVALID");
  }
  const record = body as {
    displayName?: unknown;
    objectType?: unknown;
    description?: unknown;
    responsibility?: unknown;
    attributes?: unknown;
    deckId?: unknown;
    operationId?: unknown;
  };
  const created = await createAuthorizedHostedObject({
    principal,
    workspaceId,
    displayName: record.displayName,
    objectType: record.objectType,
    description: record.description,
    responsibility: record.responsibility,
    attributes: record.attributes,
    deckId: record.deckId,
    operationId: record.operationId,
  });
  if (!created.ok) return hostedManagementFailure(created.outcome);
  return NextResponse.json({ object: created.value }, { status: 201 });
}
