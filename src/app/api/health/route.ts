import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { APP_VERSION } from "@/lib/version";

// For Docker, Dokploy and uptime monitors: no sign-in needed, and nothing private in it.
// 200 with ok: true when the app and its database answer; 503 otherwise.
export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let database: "ok" | "failed" = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "failed";
  }
  const ok = database === "ok";
  return NextResponse.json(
    {
      ok,
      version: APP_VERSION,
      database,
      uptimeSeconds: Math.round(process.uptime()),
      checkedInMs: Date.now() - started,
    },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } }
  );
}
