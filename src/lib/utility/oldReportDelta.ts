import type {
  FullRewindReport,
  LightRewindReport,
  RewindReport,
} from "$lib/types.ts";
import { year } from "$lib/globals.ts";
import { isLegacyReport, parseRewindReport } from "./reportImport.ts";

export async function importRewindReport(
  fileHandle: Blob,
): Promise<FullRewindReport | LightRewindReport> {
  return parseRewindReport(await fileHandle.text(), year);
}

export function getFeatureDelta(
  oldReport: FullRewindReport | LightRewindReport,
  newReport: RewindReport,
) {
  console.log(`oldReport:`, oldReport);
  console.log(`newReport:`, newReport);

  // calculate difference in listening activity
  // old reports counted the whole library here, so there is nothing to compare
  const uniquePlays = isLegacyReport(oldReport) ? undefined : {
    albums: newReport.jellyfinRewindReport.generalStats.uniqueAlbumsPlayed -
      oldReport.jellyfinRewindReport.generalStats.uniqueAlbumsPlayed,
    artists: newReport.jellyfinRewindReport.generalStats.uniqueArtistsPlayed -
      oldReport.jellyfinRewindReport.generalStats.uniqueArtistsPlayed,
    tracks: newReport.jellyfinRewindReport.generalStats.uniqueTracksPlayed -
      oldReport.jellyfinRewindReport.generalStats.uniqueTracksPlayed,
  };

  const totalPlays = {
    average: newReport.jellyfinRewindReport.generalStats.totalPlays.average -
      oldReport.jellyfinRewindReport.generalStats.totalPlays.average,
    jellyfin: newReport.jellyfinRewindReport.generalStats.totalPlays.jellyfin -
      oldReport.jellyfinRewindReport.generalStats.totalPlays.jellyfin,
    playbackReport:
      newReport.jellyfinRewindReport.generalStats.totalPlays.playbackReport -
      oldReport.jellyfinRewindReport.generalStats.totalPlays.playbackReport,
  };

  const totalPlaytime = {
    average:
      newReport.jellyfinRewindReport.generalStats.totalPlaybackDurationMinutes
        .average -
      oldReport.jellyfinRewindReport.generalStats.totalPlaybackDurationMinutes
        .average,
    jellyfin:
      newReport.jellyfinRewindReport.generalStats.totalPlaybackDurationMinutes
        .jellyfin -
      oldReport.jellyfinRewindReport.generalStats.totalPlaybackDurationMinutes
        .jellyfin,
    playbackReport:
      newReport.jellyfinRewindReport.generalStats.totalPlaybackDurationMinutes
        .playbackReport -
      oldReport.jellyfinRewindReport.generalStats.totalPlaybackDurationMinutes
        .playbackReport,
  };

  // favorites difference
  const favoriteDifference =
    (newReport.jellyfinRewindReport?.libraryStats?.tracks?.favorite ?? 0) -
    (oldReport.jellyfinRewindReport?.libraryStats?.tracks?.favorite ?? 0);

  const listeningActivityDifference = {
    uniquePlays: uniquePlays,
    totalPlays: totalPlays,
    totalPlaytime: totalPlaytime,
  };

  return {
    listeningActivityDifference,
    favoriteDifference,
    year: oldReport.jellyfinRewindReport.year,
  };
}
