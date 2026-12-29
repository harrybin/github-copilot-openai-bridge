import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { test, before, after } from "node:test";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));
const KEY = "security-test-key-with-at-least-32-chars";
let child, base;

async function waitFor(pattern, timeout = 20_000) {
  let logs = "";
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${pattern}; ${logs}`)), timeout);
    child.stdout.on("data", (data) => {
      logs += data;
      const match = new RegExp(pattern).exec(logs);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    child.stderr.on("data", (data) => { logs += data; });
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`bridge exited ${code}; ${logs}`)); });
  });
}

before(async () => {
  child = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: "0", BRIDGE_API_KEY: KEY, NO_COLOR: "1", MAX_BODY_BYTES: "128", COPILOT_BRIDGE_SECURITY_TEST: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  base = await waitFor("OpenAI-compatible API on (http://127\\.0\\.0\\.1:\\d+/v1)");
});
after(() => child?.kill("SIGTERM"));

test("missing bearer token is rejected", async () => {
  const response = await fetch(`${base}/sessions`);
  assert.equal(response.status, 401);
});

test("valid bearer token reaches the local session endpoint", async () => {
  const response = await fetch(`${base}/sessions`, { headers: { authorization: `Bearer ${KEY}` } });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).bridge_version, version);
});

test("oversized request body is rejected before inference", async () => {
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "user", content: "x".repeat(256) }] }),
  });
  assert.equal(response.status, 413);
});

test("server refuses to start without a strong key", async () => {
  const unauthenticated = spawn(process.execPath, ["server.mjs"], {
    env: { ...process.env, PORT: "0", BRIDGE_API_KEY: "" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const code = await new Promise((resolve) => unauthenticated.once("exit", resolve));
  assert.equal(code, 64);
});
