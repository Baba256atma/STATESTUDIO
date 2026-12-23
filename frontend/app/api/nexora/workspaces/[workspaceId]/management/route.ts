import { getHostedBusiness, putHostedBusiness } from "@/app/lib/workspace-auth/hostedBusinessHttp.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await context.params;
  return getHostedBusiness(workspaceId);
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ workspaceId: string }> },
) {
  const { workspaceId } = await context.params;
  const body = await request.json().catch(() => null);
  return putHostedBusiness(workspaceId, body);
}
