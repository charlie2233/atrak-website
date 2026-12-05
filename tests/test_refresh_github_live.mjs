import assert from "node:assert/strict";
import test from "node:test";

import {
  collectPublicReleases,
  sortEventsNewestFirst,
  weeklyStatsForWrite,
} from "../scripts/refresh-github-live.mjs";

test("live refresh preserves a recent dated local snapshot", () => {
  const localStats = {
    source: "local-git-refresh",
    to: "2026-08-04T10:00:00Z",
    totalCommitContributions: 34,
    totalRepositoryContributions: 3,
  };
  const events = [{
    type: "PushEvent",
    created_at: "2026-08-04T10:00:00Z",
    repo: { name: "charlie2233/example" },
    payload: { distinct_size: 128 },
  }];

  assert.equal(
    weeklyStatsForWrite(events, new Date("2026-08-04T12:00:00Z"), localStats),
    localStats,
  );
});

test("public-event weekly stats retain explicit live provenance", () => {
  const stats = weeklyStatsForWrite(
    [],
    new Date("2026-08-04T12:00:00Z"),
    { source: "github-live-cache" },
  );

  assert.equal(stats.source, "github-live-cache");
});

test("synthetic and API events are sorted newest first", () => {
  const events = [
    { created_at: "2026-08-01T00:00:00Z" },
    { created_at: "2026-08-04T00:00:00Z" },
    { created_at: "2026-08-02T00:00:00Z" },
  ];

  assert.deepEqual(
    sortEventsNewestFirst(events).map((event) => event.created_at),
    [
      "2026-08-04T00:00:00Z",
      "2026-08-02T00:00:00Z",
      "2026-08-01T00:00:00Z",
    ],
  );
});

test("a stale or undated local snapshot cannot replace a current measured zero", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  for (const to of [undefined, "2026-09-15T17:20:26Z"]) {
    const result = weeklyStatsForWrite([], now, {source: "local-git-refresh", to, totalCommitContributions: 60});
    assert.equal(result.totalCommitContributions, 0);
    assert.equal(result.source, "github-live-cache");
    assert.equal(result.to, "2026-12-05T12:00:00Z");
  }
});

test("public feed includes eligible drops and published formal releases only", () => {
  const publicRepo = name => ({name, full_name: `charlie2233/${name}`, private: false, pushed_at: "2026-08-12T10:00:00Z"});
  const makeRelease = (tag, overrides) => ({tag_name:tag, published_at: "2026-06-11T10:00:00Z", ...overrides});
  const repos = [
    publicRepo("lifepage"), publicRepo("DestinnyBasketballPage"), publicRepo("Basketball_action_recoginition_sever"),
    {...publicRepo("hidden"), private: true},
    {...publicRepo("archived-tool"), archived: true}
  ];
  const feed = collectPublicReleases(repos, endpoint => {
    assert.doesNotMatch(endpoint, /hidden/);
    if (endpoint.includes("archived-tool/releases")) return [makeRelease("archived-version")];
    if (!endpoint.includes("Basketball_action_recoginition_sever")) return [];
    return [makeRelease("published"), makeRelease("beta", {prerelease:true}),
      makeRelease("draft", {draft:true}), makeRelease("unpublished", {published_at:null}),
      makeRelease("hoops-clips-mac-v1.0")];
  });
  assert.deepEqual(feed.filter(row => row.source === "github-release").map(row => row.tag).sort(), ["archived-version","beta","published"]);
  assert.deepEqual(feed.filter(row => row.source === "atrak-download").map(row => row.name).sort(),
    ["Destiny Basketball public site refresh", "LifePage launch/readiness updates"]);
  const refreshed = collectPublicReleases(repos.map(repo => ({...repo, pushed_at:"2027-01-01T00:00:00Z"})), () => []);
  assert.deepEqual(refreshed.map(row => [row.tag, row.published_at]), [
    ["2026.04-site-refresh", "2026-08-30T00:09:59Z"],
    ["2026.04-lifepage-sync", "2026-08-12T07:09:49Z"],
  ]);
  assert.deepEqual(collectPublicReleases([], () => []), []);
  assert.throws(() => collectPublicReleases(repos, () => {throw new Error("API unavailable");}), /API unavailable/);
});
