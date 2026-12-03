// deno-lint-ignore-file no-explicit-any
import jellyfin from "$lib/jellyfin/index.ts";
import type { ListenQueryRow, Result } from "$lib/types.ts";
import {
  buildInsertQuery,
  type ExistingPlay,
  normalizeId,
  parseSqlUtc,
  utcDateCreatedSql,
} from "$lib/utility/offlinePlays.ts";
export default async () =>
  (await jellyfin.queryPlaybackReporting()) as Result<ListenQueryRow[]>;

export async function fetchExistingPlays(
  userIds: string[],
): Promise<ExistingPlay[]> {
  const ids = [...new Set(userIds.map(normalizeId))].filter(Boolean);
  if (ids.length === 0) return [];

  const resultData = await jellyfin.fetchData(
    `user_usage_stats/submit_custom_query?stamp=${Date.now()}`,
    {
      CustomQueryString:
        `SELECT ${utcDateCreatedSql} AS DateCreated, UserId, ItemId FROM PlaybackActivity WHERE UserId IN ('${
          ids.join(`', '`)
        }')`,
    },
  );
  // never import without knowing what is already there
  if (!resultData.success) {
    throw new Error(`Couldn't check for existing plays: ${resultData.reason}`);
  }
  const { colums, results, message } = (resultData as { data: any }).data;
  if (message && !message.toLowerCase().includes(`query executed`)) {
    throw new Error(`Couldn't check for existing plays: ${message}`);
  }
  if (!results?.length) return [];

  const [date, user, item] = [`DateCreated`, `UserId`, `ItemId`].map((name) =>
    colums.indexOf(name)
  );
  return results.map((row: string[]) => ({
    userId: row[user],
    itemId: row[item],
    time: Math.floor(parseSqlUtc(row[date]).getTime() / 1000),
  }));
}

export async function uploadOfflinePlaybackBatched(
  offlinePlays: ListenQueryRow[],
) {
  console.info(`Importing offline playback to server`);

  const batchSize = 100;
  for (
    let batchIndex = 0;
    batchIndex < Math.ceil(offlinePlays.length / batchSize);
    batchIndex++
  ) {
    console.info(`Importing batch`);
    await uploadOfflinePlayback(
      offlinePlays.slice(batchSize * batchIndex, batchSize * (batchIndex + 1)),
    );
  }
}

async function uploadOfflinePlayback(offlinePlays: ListenQueryRow[]) {
  console.log(`offlinePlays:`, offlinePlays);
  const path = `user_usage_stats/submit_custom_query?stamp=${Date.now()}`;
  const body = { CustomQueryString: buildInsertQuery(offlinePlays) };
  const resultData = (await jellyfin.fetchData(path, body)) as Result<{
    colums: string[]; //!!! the plugin returns the data with a typo
    results: string[];
    message: "";
  }>;
  if (!resultData.success) {
    console.error(
      `Error while importing offline playback to server:`,
      resultData,
    );
    throw new Error(
      `Error while importing offline playback to server: ${resultData.reason}`,
    );
  }

  if (
    resultData.data[`message`]?.toLowerCase?.()?.includes?.(`query executed`)
  ) {
    console.info(`Successfully imported offline playback to server`);
    return resultData.data;
  } else {
    console.error(
      `Error while importing offline playback to server:`,
      resultData.data[`message`],
    );
    throw new Error(
      `Error while importing offline playback to server: ${
        resultData.data[`message`]
      }`,
    );
  }
}
