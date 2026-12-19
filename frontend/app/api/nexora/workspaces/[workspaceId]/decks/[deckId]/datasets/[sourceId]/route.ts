import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import { removeAuthorizedDeckDataset } from "@/app/lib/workspace-auth/hostedDeckCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; deckId: string; sourceId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId, deckId, sourceId } = await context.params;
  const removed = await removeAuthorizedDeckDataset({ principal, workspaceId, deckId, sourceId });
  if (!removed.ok) return hostedManagementFailure(removed.outcome);
  return NextResponse.json({ removed: true, sourceId });
}
