import { readFileSync } from "node:fs";
import path from "node:path";

// Reads CHANGELOG.md, the one record of what changed, for the in-app changelog page
// and the status page. Only the subset of Markdown the changelog uses is understood:
// "## [version] — date" releases, "### Group" headings, "- " bullets (with indented
// continuation lines), paragraphs, **bold**, _italic_, `code` and [links](url).

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; text: string }
  | { kind: "italic"; text: string }
  | { kind: "code"; text: string }
  | { kind: "link"; text: string; href: string };

export type Release = {
  version: string; // "0.1.0" or "Unreleased"
  date: string | null; // "2026-12-09"
  intro: Inline[][];
  groups: { title: string; items: Inline[][] }[];
};

export function parseInline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)|(?<![\w])_(.+?)_(?![\w])/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ kind: "text", text: text.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ kind: "bold", text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "code", text: m[2] });
    else if (m[3] !== undefined) {
      // Web links stay links; repository-relative ones (./ROADMAP.md) mean nothing in the app.
      const href = m[4];
      if (/^https?:\/\//.test(href)) out.push({ kind: "link", text: m[3], href });
      else out.push({ kind: "text", text: m[3] });
    } else if (m[5] !== undefined) out.push({ kind: "italic", text: m[5] });
    last = re.lastIndex;
  }
  if (last < text.length) out.push({ kind: "text", text: text.slice(last) });
  return out;
}

export function parseChangelog(markdown: string): Release[] {
  const releases: Release[] = [];
  let release: Release | null = null;
  let group: Release["groups"][number] | null = null;
  let item: string[] | null = null;
  let para: string[] = [];

  const flushItem = () => {
    if (item && group) group.items.push(parseInline(item.join(" ")));
    item = null;
  };
  const flushPara = () => {
    if (para.length && release && !group) release.intro.push(parseInline(para.join(" ")));
    para = [];
  };

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const h2 = /^## \[([^\]]+)\](?:\s*[—–-]\s*(\d{4}-\d{2}-\d{2}))?/.exec(line);
    if (h2) {
      flushItem();
      flushPara();
      release = { version: h2[1], date: h2[2] ?? null, intro: [], groups: [] };
      releases.push(release);
      group = null;
      continue;
    }
    if (!release) continue;
    if (/^---\s*$/.test(line)) {
      flushItem();
      flushPara();
      release = null;
      continue;
    }
    const h3 = /^### (.+)$/.exec(line);
    if (h3) {
      flushItem();
      flushPara();
      group = { title: h3[1].trim(), items: [] };
      release.groups.push(group);
      continue;
    }
    const bullet = /^- (.*)$/.exec(line);
    if (bullet && group) {
      flushItem();
      item = [bullet[1]];
      continue;
    }
    if (/^\s+\S/.test(line) && item) {
      item.push(line.trim());
      continue;
    }
    if (line.trim() === "") {
      flushItem();
      flushPara();
      continue;
    }
    if (!group) para.push(line.trim());
  }
  flushItem();
  flushPara();
  return releases;
}

/** CHANGELOG.md from the app's folder (copied into the Docker image), parsed. */
export function readChangelog(): Release[] {
  try {
    return parseChangelog(readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8"));
  } catch {
    return [];
  }
}

/** The newest numbered release, e.g. "0.1.0", ignoring Unreleased. */
export function latestReleasedVersion(releases: Release[]): string | null {
  return releases.find((r) => r.version.toLowerCase() !== "unreleased")?.version ?? null;
}
