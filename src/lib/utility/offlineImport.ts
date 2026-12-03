// deno-lint-ignore-file no-explicit-any
import jellyfin from "$lib/jellyfin/index.ts";
import { fetchExistingPlays } from "$lib/jellyfin/queries/api/playbackReporting.ts";
import { loadItemInfoBatched } from "$lib/jellyfin/queries/local/processing/functions.ts";
import type { ListenQueryRow } from "$lib/types.ts";
import { fetchDevices } from "$lib/utility/jellyfin-helper.ts";
import {
  filterNewPlays,
  normalizeId,
  parseFinampExport,
} from "$lib/utility/offlinePlays.ts";

export type OfflineImportPlan = {
  plays: ListenQueryRow[];
  duplicates: number;
  missingTracks: number;
  invalidLines: number;
};

/** Reads an export and works out which plays still need to be uploaded. */
export async function prepareOfflinePlaybackImport(
  file: Blob,
): Promise<OfflineImportPlan> {
  const { plays, invalidLines } = parseFinampExport(
    await file.text(),
    jellyfin.userId,
  );
  if (plays.length === 0) {
    throw new Error(`No offline plays found in this file.`);
  }

  const existing = await fetchExistingPlays(plays.map((play) => play.UserId!));
  const { fresh, duplicates } = filterNewPlays(plays, existing);
  if (fresh.length === 0) {
    return { plays: [], duplicates, missingTracks: 0, invalidLines };
  }

  // fetch item data to get track durations
  const itemInfo = await loadItemInfoBatched(fresh.map((play) => play.ItemId));
  if (!itemInfo.success) {
    throw new Error(`Error loading item info for offline data`);
  }
  const durations = new Map<string | null, number>(
    itemInfo.data.Items.map((item: any) => [
      normalizeId(item.Id),
      Math.round((item.RunTimeTicks ?? 0) / 10_000_000),
    ]),
  );
  const importable = fresh
    .map((play) => ({ ...play, PlayDuration: durations.get(play.ItemId) ?? 0 }))
    .filter((play) => play.PlayDuration > 0);

  return {
    plays: importable,
    duplicates,
    missingTracks: fresh.length - importable.length,
    invalidLines,
  };
}

export async function checkIfOfflinePlaybackImportAvailable() {
  try {
    const devices = await fetchDevices();
    const finampBetaMatch = devices[`Items`].find((device: any) => {
      if (device[`AppName`] === `Finamp`) {
        const versionString = device[`AppVersion`];
        const versionRegex = /^(\d+)\.(\d+)\.(\d+)$/;
        const [, major, minor, _patch] = versionString.match(versionRegex) ||
          [];
        return Number(major) > 0 || Number(minor) >= 9;
      }
      return false;
    });
    return !!finampBetaMatch;
  } catch (err) {
    console.error(
      `Error while checking if offline playback import is available:`,
      err,
    );
  }
  return false;
}
