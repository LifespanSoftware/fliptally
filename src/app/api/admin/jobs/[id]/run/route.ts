import { NextRequest, NextResponse } from "next/server";
import { apiUser } from "@/lib/auth";
import { record, requestMeta } from "@/lib/audit";
import { findJob, runJob } from "@/lib/jobs";

/** "Run now" on the Scheduled jobs page. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const auth = await apiUser({ admin: true });
  if (auth instanceof NextResponse) return auth;
  const job = findJob((await params).id);
  if (!job) return NextResponse.json({ error: "No such job." }, { status: 404 });
  const result = await runJob(job);
  await record({ user: auth.user }, "job.run", {
    target: { type: "job", id: job.id, label: job.name },
    detail: `${result.ok ? "OK" : "Failed"}: ${result.message}`,
    meta: requestMeta(request.headers),
  });
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
