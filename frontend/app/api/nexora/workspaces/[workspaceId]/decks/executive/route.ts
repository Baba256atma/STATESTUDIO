import { NextResponse } from "next/server";

import { readAuthenticatedNexoraPrincipal } from "@/app/lib/auth/nexoraPrincipalServer";
import { initializeAuthorizedHostedExecutiveDeck } from "@/app/lib/workspace-auth/hostedDeckCommands";
import { hostedManagementFailure } from "@/app/lib/workspace-auth/hostedManagementHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> },
): Promise<NextResponse> {
  const principal = await readAuthenticatedNexoraPrincipal();
  const { workspaceId } = await context.params;
  const initialized = await initializeAuthorizedHostedExecutiveDeck({ principal, workspaceId });
  if (!initialized.ok) return hostedManagementFailure(initialized.outcome);
  return NextResponse.json({ deck: initialized.value }, { status: 200 });
}
