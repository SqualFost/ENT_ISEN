#!/usr/bin/env node
/**
 * Submits public ENT_ISEN URLs to IndexNow (Bing, Copilot, DuckDuckGo, Yandex,
 * Naver, Seznam) for near-instant discovery after a production deploy.
 */

const INDEXNOW_KEY = "4f8e2c9a1b6d3e7f5a0c8d2e9b4f1a6c";
const RAW_ORIGIN =
  process.env.APP_ORIGIN?.trim() ||
  process.env.NEXT_PUBLIC_APP_ORIGIN?.trim() ||
  "https://ent-isen.vercel.app";

const origin = RAW_ORIGIN.replace(/\/+$/, "");
const host = new URL(origin).host;
const urlList = [
  `${origin}/login`,
  `${origin}/fonctionnalites`,
  `${origin}/faq`,
  `${origin}/a-propos`,
];

const payload = {
  host,
  key: INDEXNOW_KEY,
  keyLocation: `${origin}/${INDEXNOW_KEY}.txt`,
  urlList,
};

const res = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(payload),
});

if (!res.ok && res.status !== 202) {
  const body = await res.text().catch(() => "");
  console.error(`IndexNow ping failed: HTTP ${res.status} ${body}`);
  process.exit(1);
}

console.log(`IndexNow accepted (${res.status}) for ${urlList.length} URLs on ${host}`);
