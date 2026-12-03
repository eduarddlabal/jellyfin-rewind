// Pure statistics helpers.
import type { Listen, PlaybackCounter } from "../types.ts";

/** Items that were actually played, as opposed to merely being in the library. */
export function countPlayed(
  cache: { entries: [string, { counters: PlaybackCounter }][] },
) {
  return cache.entries.filter(([, { counters }]) =>
    [counters.jellyfin, counters.playbackReporting].some((c) =>
      c.fullPlays + c.partialSkips > 0
    )
  ).length;
}

/**
 * The longest run of one track being played back to back on the same player,
 * with no more than a day between two plays.
 */
export function longestStreak(listens: Listen[], trackId: string) {
  const day = 1000 * 60 * 60 * 24;
  const current: Record<string, Listen[]> = {};
  let best: Listen[] = [];

  const oldestFirst = listens.toSorted((a, b) =>
    a.dateCreated.getTime() - b.dateCreated.getTime()
  );
  for (const listen of oldestFirst) {
    const player = `${listen.clientName} - ${listen.deviceName}`;
    if (listen.itemId !== trackId) {
      delete current[player];
      continue;
    }
    const previous = current[player]?.at(-1);
    if (
      previous &&
      listen.dateCreated.getTime() - previous.dateCreated.getTime() <= day
    ) {
      current[player].push(listen);
    } else {
      current[player] = [listen];
    }
    if (current[player].length > best.length) best = [...current[player]];
  }

  return {
    playCount: best.length,
    totalDuration: best.reduce((sum, listen) => sum + listen.playDuration, 0),
  };
}
