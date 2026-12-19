import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import { hostedDeckBodyRejected, updateAuthorizedHostedDeck } from "@/app/lib/workspace-auth/hostedDeckCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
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
  const record = body as { name?: unknown; description?: unknown; expectedRevision?: unknown };
  const updated = await updateAuthorizedHostedDeck({
    principal,
    workspaceId,
    deckId,
    name: record.name,
    description: record.description,
    expectedRevision: record.expectedRevision,
  });
  if (!updated.ok) return hostedManagementFailure(updated.outcome);
  return NextResponse.json({ deck: updated.value });
}
