// Pure logic for importing offline plays. Kept free of app imports so that it
// can be tested on its own.
import type { ListenQueryRow } from "../types.ts";

/**
 * Playback Reporting stores its own records in the server's local time, while
 * offline plays are imported in UTC. SQLite runs on the server, so it can
 * convert the former (including daylight saving time) for us.
 */
export const utcDateCreatedSql =
  `CASE WHEN PlaybackMethod = 'OfflinePlay' THEN DateCreated ELSE datetime(DateCreated, 'utc') END`;

export const duplicateToleranceSeconds = 2;

export type ExistingPlay = { userId: string; itemId: string; time: number };

export function normalizeId(value: unknown): string | null {
  const id = String(value ?? "").replaceAll("-", "").toLowerCase();
  return /^[0-9a-f]{32}$/.test(id) ? id : null;
}

export function parseSqlUtc(value: string): Date {
  return new Date(value.slice(0, 19).replace(" ", "T") + "Z");
}

export function parseFinampExport(content: string, fallbackUserId?: string) {
  const plays: ListenQueryRow[] = [];
  let invalidLines = 0;

  for (const line of content.split(/\r\n|\r|\n/)) {
    if (!line.trim()) continue;
    try {
      const raw = JSON.parse(line);
      const date = new Date(Number(raw.timestamp) * 1000);
      const itemId = normalizeId(raw.item_id);
      const userId = normalizeId(raw.user_id || fallbackUserId);
      if (!itemId || !userId || raw.timestamp == null || isNaN(date.getTime())) {
        invalidLines++;
        continue;
      }
      plays.push({
        DateCreated: date,
        ItemId: itemId,
        ItemName: `${raw.artist} - ${raw.title} (${raw.album})`,
        UserId: userId,
        ClientName: String(raw.client ?? "Finamp"),
        DeviceName: String(raw.device?.name ?? raw.device ?? "Unknown Device"),
        PlaybackMethod: "OfflinePlay",
        PlayDuration: 0,
      });
    } catch {
      invalidLines++;
    }
  }

  return { plays, invalidLines };
}

/** Drops plays that are already stored, as well as repeats within the file. */
export function filterNewPlays(
  plays: ListenQueryRow[],
  existing: ExistingPlay[],
  tolerance = duplicateToleranceSeconds,
) {
  const seen = new Map<string, number[]>();
  const timesFor = (userId: string, itemId: string) => {
    const key = `${normalizeId(userId)}/${normalizeId(itemId)}`;
    let times = seen.get(key);
    if (!times) seen.set(key, times = []);
    return times;
  };
  for (const play of existing) {
    timesFor(play.userId, play.itemId).push(play.time);
  }

  const fresh: ListenQueryRow[] = [];
  let duplicates = 0;
  for (const play of plays) {
    const times = timesFor(play.UserId!, play.ItemId);
    const time = Math.floor(play.DateCreated.getTime() / 1000);
    if (times.some((other) => Math.abs(other - time) <= tolerance)) {
      duplicates++;
    } else {
      times.push(time);
      fresh.push(play);
    }
  }

  return { fresh, duplicates };
}

const sqlText = (value: unknown) =>
  `'${String(value).replaceAll("\0", "").replaceAll("'", "''")}'`;

export function buildInsertQuery(plays: ListenQueryRow[]) {
  const values = plays.map((play) => {
    const date = play.DateCreated.toISOString().slice(0, 19).replace("T", " ");
    return `(${
      [
        sqlText(`${date}.0000000`),
        sqlText(play.UserId),
        sqlText(play.ItemId),
        `'Audio'`,
        sqlText(play.ItemName),
        `'OfflinePlay'`,
        sqlText(play.ClientName),
        sqlText(play.DeviceName),
        String(Math.round(Number(play.PlayDuration) || 0)),
      ].join(", ")
    })`;
  });
  return `INSERT INTO PlaybackActivity (DateCreated, UserId, ItemId, ItemType, ItemName, PlaybackMethod, ClientName, DeviceName, PlayDuration) VALUES ${
    values.join(", ")
  }`;
}
