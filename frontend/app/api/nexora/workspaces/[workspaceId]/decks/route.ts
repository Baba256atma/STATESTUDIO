import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import {
  createAuthorizedHostedDeck,
  hostedDeckBodyRejected,
  listAuthorizedDeckDatasets,
  listAuthorizedHostedDecks,
} from "@/app/lib/workspace-auth/hostedDeckCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId } = await context.params;
  const listed = await listAuthorizedHostedDecks({ principal, workspaceId });
  if (!listed.ok) return hostedManagementFailure(listed.outcome);
  const links = await listAuthorizedDeckDatasets({ principal, workspaceId, deckId: null });
  if (!links.ok) return hostedManagementFailure(links.outcome);
  return NextResponse.json({ decks: listed.value, relationships: links.value });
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
  if (!body || typeof body !== "object" || Array.isArray(body) || hostedDeckBodyRejected(body)) {
    return hostedManagementFailure("INVALID");
  }
  const record = body as { name?: unknown; description?: unknown; kind?: unknown; operationId?: unknown };
  const created = await createAuthorizedHostedDeck({
    principal,
    workspaceId,
    name: record.name,
    description: record.description,
    kind: record.kind,
    operationId: record.operationId,
  });
  if (!created.ok) return hostedManagementFailure(created.outcome);
  return NextResponse.json({ deck: created.value }, { status: 201 });
}
