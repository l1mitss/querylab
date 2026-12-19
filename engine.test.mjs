import test from "node:test";
import assert from "node:assert/strict";
import init from "sql.js/dist/sql-wasm-inline.js";
globalThis.self = {};
globalThis.importScripts = () => {};
globalThis.initSqlJs = init;
await import("./engine.js");
async function run(sql, indexed = false) {
  let result;
  self.postMessage = (x) => {
    result = x;
  };
  await self.onmessage({ data: { sql, indexed } });
  return result;
}
test("index changes access path without changing ordered rows", async () => {
  let q = "SELECT * FROM trips WHERE station_id=7 ORDER BY id LIMIT 12";
  const a = await run(q),
    b = await run(q, true);
  assert.equal(a.rows.length, 12);
  assert.match(a.plan.join(" "), /SCAN/);
  assert.match(b.plan.join(" "), /idx_station/);
  assert.deepEqual(a.rows, b.rows);
});
test("bounds output and rejects multiple statements and writes", async () => {
  assert.equal((await run("SELECT * FROM trips")).rows.length, 250);
  for (const q of [
    "SELECT 1; SELECT 2",
    "DELETE FROM trips",
    "WITH x AS (SELECT 1) DELETE FROM trips",
  ])
    assert((await run(q)).error);
});
