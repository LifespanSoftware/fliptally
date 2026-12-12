import { NextRequest, NextResponse } from "next/server";
import { clientIp } from "@/lib/auth";
import { recordError } from "@/lib/errors";
import { checkLimit, recordFailure, TooManyAttempts } from "@/lib/rateLimit";

// Browser errors, sent by src/components/ErrorReporter.tsx and the error pages.
// Open without sign-in (errors on the sign-in page matter too), so: small bodies,
// at most 30 reports per address per 15 minutes, and nothing is sent back.

const MAX_REPORTS = 30;

function text(v: unknown, max: number) {
  return typeof v === "string" ? v.slice(0, max) : null;
}

export async function POST(request: NextRequest) {
  const raw = await request.text().catch(() => "");
  if (raw.length > 20_000) return new NextResponse(null, { status: 413 });
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return new NextResponse(null, { status: 400 });
  }

  const message = text(body.message, 1000);
  if (!message) return new NextResponse(null, { status: 400 });
  const stack = text(body.stack, 8000);
  // Errors from browser extensions and cross-origin scripts aren't FlipTally's.
  if (/chrome-extension:|moz-extension:|safari-extension:/.test(stack ?? "") || message === "Script error.") {
    return new NextResponse(null, { status: 204 });
  }
  // A digest means the error happened on the server while rendering, and the
  // server has already logged it with the real message and stack (instrumentation.ts).
  // The browser copy only has React's generic "Minified React error", so skip it.
  if (text(body.digest, 100)) return new NextResponse(null, { status: 204 });

  const keys = [`browser-error:ip:${clientIp(request.headers)}`];
  try {
    await checkLimit(keys, MAX_REPORTS);
  } catch (err) {
    if (err instanceof TooManyAttempts) return new NextResponse(null, { status: 429 });
    throw err;
  }
  await recordFailure(keys); // counts reports, for the limit above

  await recordError({
    source: "browser",
    message,
    stack,
    path: text(body.path, 300),
    digest: text(body.digest, 100),
    userAgent: request.headers.get("user-agent"),
  });
  return new NextResponse(null, { status: 204 });
}
