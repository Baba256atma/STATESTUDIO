import { postSourceRevision } from "@/app/lib/workspace-auth/hostedManagerDataHttp.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ workspaceId: string; sourceId: string }> },
) {
  const { workspaceId, sourceId } = await context.params;
  const body = await request.json().catch(() => null);
  return postSourceRevision(workspaceId, sourceId, body);
}
