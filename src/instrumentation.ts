import type { Instrumentation } from "next";

// Runs once when the server starts: starts the background job scheduler
// (src/lib/jobs.ts), which the admin Scheduled jobs page shows.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startScheduler } = await import("./lib/jobs");
    startScheduler();
  }
}

// Every uncaught server error (pages, API routes, proxy) goes to the admin error log.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError } = await import("./lib/errors");
  await logError(error, { source: "server", path: `${request.method} ${request.path} (${context.routeType})` });
};
