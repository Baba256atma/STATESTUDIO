import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import { removeAuthorizedDeckObject } from "@/app/lib/workspace-auth/hostedObjectCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; canonicalObjectId: string; deckId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId, canonicalObjectId, deckId } = await context.params;
  const removed = await removeAuthorizedDeckObject({
    principal,
    workspaceId,
    canonicalObjectId: decodeURIComponent(canonicalObjectId),
    deckId,
  });
  if (!removed.ok) return hostedManagementFailure(removed.outcome);
  return NextResponse.json({ ok: true });
}
