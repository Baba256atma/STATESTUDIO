import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import {
  assignAuthorizedDeckDataset,
  hostedDeckBodyRejected,
  listAuthorizedDeckDatasets,
} from "@/app/lib/workspace-auth/hostedDeckCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; deckId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId, deckId } = await context.params;
  const listed = await listAuthorizedDeckDatasets({ principal, workspaceId, deckId });
  if (!listed.ok) return hostedManagementFailure(listed.outcome);
  return NextResponse.json({ relationships: listed.value });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; deckId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId, deckId } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return hostedManagementFailure("INVALID");
  }
  if (!body || typeof body !== "object" || Array.isArray(body) || hostedDeckBodyRejected(body)) {
    return hostedManagementFailure("INVALID");
  }
  const record = body as { sourceId?: unknown };
  const assigned = await assignAuthorizedDeckDataset({
    principal,
    workspaceId,
    deckId,
    sourceId: record.sourceId,
  });
  if (!assigned.ok) return hostedManagementFailure(assigned.outcome);
  return NextResponse.json({ relationship: assigned.value }, { status: 201 });
}
