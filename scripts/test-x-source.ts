import assert from "node:assert/strict";
import { test } from "node:test";
import axios, { type InternalAxiosRequestConfig } from "axios";
import dotenv from "dotenv";

test("creator search and article reads share the selected key", async (t) => {
  t.mock.method(dotenv, "config", () => ({}));
  let clock = 1700000000000;
  t.mock.method(Date, "now", () => (clock += 6000));
  const selected = process.env.SCOUT_X_PROVIDER === "blipbird";
  process.env.BLIPBIRD_API_KEY = "separate";
  process.env.TWITTER_API_KEY = "";
  process.env.BACKUP_TWITTER_API_KEY = "backup";
  const requests: InternalAxiosRequestConfig[] = [];
  axios.defaults.adapter = async (config) => {
    requests.push(config);
    if (config.params.query === "outage") {
      throw { response: { status: 410 }, config };
    }
    const data = config.url === "/article"
      ? { article: { text: "body" } }
      : { tweets: [{ id: String(requests.length) }], has_next_page: true, next_cursor: "again" };
    return { config, data, status: 200, statusText: "OK", headers: {} };
  };
  const { searchCreatorPosts, getArticle, searchTweets } = await import("../src/lib/twitter");
  const posts = await searchCreatorPosts("author");
  assert.equal(posts.length, 2);
  assert.equal(requests[1].params.cursor, "again");
  assert.match(requests[0].params.query, /^from:author /);
  assert.equal(await getArticle("42"), "body");
  assert.equal(requests.length, 3);
  assert.deepEqual(requests[2].params, selected ? { tweet_id: "42" } : { articleId: "42" });
  await assert.rejects(searchTweets("outage"), /410/);
  assert.equal(requests.length, 4);
  for (const request of requests) {
    assert.equal(request.baseURL, selected ? "https://api.blipbird.com/twitter" : "https://api.twitterapi.io/twitter");
    assert.equal(request.maxRedirects, 0);
    assert.equal(request.headers["X-API-Key"], selected ? "separate" : "backup");
  }
});
