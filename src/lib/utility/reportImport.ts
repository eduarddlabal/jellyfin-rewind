// Pure logic for reading previously downloaded Rewind reports.
import type { FullRewindReport, LightRewindReport } from "../types.ts";

export function parseRewindReport(
  content: string,
  currentYear: number,
): FullRewindReport | LightRewindReport {
  let json;
  try {
    json = JSON.parse(content);
  } catch {
    throw new Error("This file is not a valid JSON file.");
  }

  // the download button saves only the inner object, so accept both shapes
  const report = json?.jellyfinRewindReport ?? json;
  const stats = report?.generalStats;
  if (!stats?.totalPlays || !stats?.totalPlaybackDurationMinutes) {
    throw new Error("This doesn't look like a supported Jellyfin Rewind report.");
  }
  if (!(Number(report.year) < currentYear)) {
    throw new Error(
      `Please choose a report from before ${currentYear} (this one is from ${report.year}).`,
    );
  }

  return { jellyfinRewindReport: report };
}

/**
 * Reports generated before 2026 stored the size of the library as the number of
 * unique items played, and counted Jellyfin's own plays wrongly.
 */
export function isLegacyReport(
  report: FullRewindReport | LightRewindReport,
): boolean {
  return Number(report.jellyfinRewindReport.year) < 2026;
}
