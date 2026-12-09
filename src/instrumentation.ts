// Runs once when the server starts. Until FlipTally has a scheduled-jobs page,
// background housekeeping is started here.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startHousekeeping } = await import("./lib/housekeeping");
    startHousekeeping();
  }
}
