import fs from "node:fs";
import path from "node:path";
import { databaseDir } from "./secretBox";

// Disk and database facts for the admin Status page.

function databaseFile(): string | null {
  const url = process.env.DATABASE_URL ?? "";
  const file = url.startsWith("file:") ? url.slice(5).split("?")[0] : "";
  if (!file) return null;
  return path.isAbsolute(file) ? file : path.join(process.cwd(), "prisma", file);
}

/** Size of the SQLite file in bytes, or null if it can't be read. */
export function databaseSize(): number | null {
  const file = databaseFile();
  if (!file) return null;
  try {
    return fs.statSync(/* turbopackIgnore: true */ file).size;
  } catch {
    return null;
  }
}

/** Free and total space on the disk that holds the database. */
export function diskSpace(): { free: number; total: number } | null {
  try {
    const s = fs.statfsSync(/* turbopackIgnore: true */ databaseDir());
    return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
  } catch {
    return null;
  }
}
