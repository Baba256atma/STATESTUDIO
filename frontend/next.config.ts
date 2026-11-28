import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  decideRenderBuild,
  fetchFrontendCheck,
  readLocalTypecheckProof,
} from "./scripts/renderBuildGate.mjs";

const frontendRoot = path.dirname(fileURLToPath(import.meta.url));

export default async function nexoraNextConfig(): Promise<NextConfig> {
  const decision = await renderBuildDecision();
  if (decision.action === "refuse") {
    throw new Error(decision.reason);
  }
  return {
  agentRules: false,
  // The dev server allows localhost. Browsers that open 127.0.0.1 are otherwise
  // refused the HMR socket, so the Executive client never mounts.
  allowedDevOrigins: ["127.0.0.1"],
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  ...relativeNextDistDir(),
  turbopack: {
    root: frontendRoot,
  },
  typescript: {
    ignoreBuildErrors: decision.ignoreBuildErrors,
  },
  };
}

function relativeNextDistDir(): { distDir: string } | Record<string, never> {
  const requested = process.env.NEXORA_NEXT_DIST_DIR;
  if (!requested) return {};
  if (path.isAbsolute(requested)) {
    throw new Error("NEXORA_NEXT_DIST_DIR must be a repository-relative path.");
  }
  return { distDir: requested };
}

async function renderBuildDecision() {
  if (process.env.NEXORA_RENDER_BUILD !== "1") {
    return decideRenderBuild({ env: process.env });
  }
  const check = process.env.RENDER === "true"
    ? await fetchFrontendCheck(
      process.env.RENDER_GIT_COMMIT?.trim() || "",
      fetch,
      process.env.GITHUB_TOKEN,
    )
    : null;
  return decideRenderBuild({
    env: process.env,
    check,
    localProof: readLocalTypecheckProof(process.env),
  });
}
