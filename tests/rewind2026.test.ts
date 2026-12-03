import { DatabaseSync } from "node:sqlite";
import {
  buildInsertQuery,
  filterNewPlays,
  parseFinampExport,
  parseSqlUtc,
  utcDateCreatedSql,
} from "../src/lib/utility/offlinePlays.ts";
import { isLegacyReport, parseRewindReport } from "../src/lib/utility/reportImport.ts";
import { longestStreak } from "../src/lib/utility/stats.ts";
import { getDayOfYear } from "../src/lib/utility/other.ts";
import type { Listen } from "../src/lib/types.ts";

function equal(actual: unknown, expected: unknown) {
  const [a, e] = [JSON.stringify(actual), JSON.stringify(expected)];
  if (a !== e) throw new Error(`expected ${e}, got ${a}`);
}

const user = "a".repeat(32);
const item = "b".repeat(32);
const line = (timestamp: number, extra = {}) =>
  JSON.stringify({ timestamp, item_id: item, user_id: user, artist: "O'Brien", title: "It's", album: "X", ...extra });

Deno.test("Finamp export: bad lines are counted, device is optional", () => {
  const { plays, invalidLines } = parseFinampExport(
    [line(1760000000), line(1760000500, { device: { name: "Phone" } }), "junk", line(1, { item_id: "'; DROP" })].join("\r\n"),
  );
  equal([plays.length, invalidLines], [2, 2]);
  equal(plays.map((p) => p.DeviceName), ["Unknown Device", "Phone"]);
});

Deno.test("duplicates are skipped and inserted rows round-trip", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE PlaybackActivity (DateCreated, UserId, ItemId, ItemType, ItemName, PlaybackMethod, ClientName, DeviceName, PlayDuration)");
  const read = () =>
    db.prepare(`SELECT ${utcDateCreatedSql} AS DateCreated, UserId, ItemId, ItemName FROM PlaybackActivity`).all()
      .map((r) => ({ userId: String(r.UserId), itemId: String(r.ItemId), name: r.ItemName, time: parseSqlUtc(String(r.DateCreated)).getTime() / 1000 }));

  const first = parseFinampExport([line(1760000000), line(1760000000)].join("\n")).plays;
  const a = filterNewPlays(first, read());
  equal([a.fresh.length, a.duplicates], [1, 1]);
  db.exec(buildInsertQuery(a.fresh));
  equal(read().map((r) => [r.time, r.name]), [[1760000000, "O'Brien - It's (X)"]]);

  const next = parseFinampExport([line(1760000000), line(1760009000)].join("\n")).plays;
  const b = filterNewPlays(next, read());
  equal([b.fresh.length, b.duplicates], [1, 1]);
});

Deno.test("local plugin times are converted to UTC, offline plays are left alone", () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE PlaybackActivity (DateCreated, PlaybackMethod)");
  // Europe/Prague: UTC+1 in January, UTC+2 in July
  db.exec(`INSERT INTO PlaybackActivity VALUES
    ('2026-01-15 12:00:00.1234567', 'DirectPlay'),
    ('2026-07-15 12:00:00.1234567', 'DirectPlay'),
    ('2026-07-15 12:00:00.0000000', 'OfflinePlay')`);
  const rows = db.prepare(`SELECT ${utcDateCreatedSql} AS DateCreated FROM PlaybackActivity`).all();
  equal(rows.map((r) => parseSqlUtc(String(r.DateCreated)).toISOString().slice(11, 16)), ["11:00", "10:00", "12:00"]);
});

Deno.test("downloaded reports can be imported again", () => {
  const inner = { year: 2025, generalStats: { totalPlays: {}, totalPlaybackDurationMinutes: {} } };
  for (const text of [JSON.stringify(inner), JSON.stringify({ jellyfinRewindReport: inner })]) {
    const report = parseRewindReport(text, 2026);
    equal([report.jellyfinRewindReport.year, isLegacyReport(report)], [2025, true]);
  }
  for (const bad of ["nope", "{}", JSON.stringify({ ...inner, year: 2026 })]) {
    let failed = false;
    try {
      parseRewindReport(bad, 2026);
    } catch {
      failed = true;
    }
    equal(failed, true);
  }
});

Deno.test("successive plays", () => {
  const at = (hour: number, itemId = "t") => ({ itemId, clientName: "c", deviceName: "d", playDuration: 10, dateCreated: new Date(Date.UTC(2026, 0, 1, hour)) }) as unknown as Listen;
  equal(longestStreak([at(3), at(1), at(2), at(4, "other"), at(5), at(60)], "t"), { playCount: 3, totalDuration: 30 });
});

Deno.test("day of year ignores daylight saving time", () => {
  equal([getDayOfYear(new Date(2026, 0, 1, 0, 30)), getDayOfYear(new Date(2026, 6, 1, 0, 30)), getDayOfYear(new Date(2026, 11, 31, 23, 30))], [1, 182, 365]);
});
