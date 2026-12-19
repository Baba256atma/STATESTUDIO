import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import { removeAuthorizedObjectDataset } from "@/app/lib/workspace-auth/hostedObjectCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ workspaceId: string; canonicalObjectId: string; sourceId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId, canonicalObjectId, sourceId } = await context.params;
  const removed = await removeAuthorizedObjectDataset({
    principal,
    workspaceId,
    canonicalObjectId: decodeURIComponent(canonicalObjectId),
    sourceId: decodeURIComponent(sourceId),
  });
  if (!removed.ok) return hostedManagementFailure(removed.outcome);
  return NextResponse.json({ ok: true });
}
