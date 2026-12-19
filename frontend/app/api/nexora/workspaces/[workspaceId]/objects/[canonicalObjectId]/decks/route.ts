import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import { assignAuthorizedDeckObject, hostedObjectBodyRejected } from "@/app/lib/workspace-auth/hostedObjectCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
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
  const record = body as { deckId?: unknown };
  const assigned = await assignAuthorizedDeckObject({
    principal,
    workspaceId,
    canonicalObjectId: decodeURIComponent(canonicalObjectId),
    deckId: record.deckId,
  });
  if (!assigned.ok) return hostedManagementFailure(assigned.outcome);
  return NextResponse.json({ relationship: assigned.value }, { status: 201 });
}
