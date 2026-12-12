import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { JOBS, isOverdue, isRunning } from "@/lib/jobs";
import AdminHeader from "@/components/AdminHeader";
import JobList from "./JobList";

export const dynamic = "force-dynamic";
export const metadata = { title: "Scheduled jobs · FlipTally admin" };

export default async function JobsPage() {
  await requireAdmin();
  const states = new Map((await prisma.jobState.findMany()).map((s) => [s.id, s]));

  return (
    <div className="px-5 pb-10 pt-6">
      <AdminHeader
        current="/admin/jobs"
        title="Scheduled jobs"
        intro="Housekeeping FlipTally does in the background. Each one shows when it last ran, how it went and when it runs next."
      />
      <JobList
        initial={JOBS.map((job) => {
          const s = states.get(job.id);
          return {
            id: job.id,
            name: job.name,
            description: job.description,
            everyLabel: job.everyLabel,
            running: isRunning(job.id),
            lastFinishedAt: s?.lastFinishedAt?.toISOString() ?? null,
            lastResult: s?.lastResult ?? null,
            lastMessage: s?.lastMessage ?? null,
            lastDurationMs: s?.lastDurationMs ?? null,
            nextRunAt: s?.nextRunAt?.toISOString() ?? null,
            overdue: isOverdue(s?.nextRunAt),
          };
        })}
      />
    </div>
  );
}
