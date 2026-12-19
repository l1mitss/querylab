// Each run owns its database. An expensive query can be cancelled by terminating this worker.
importScripts("https://cdn.jsdelivr.net/npm/sql.js@1.17.0/dist/sql-wasm-inline.js");
self.onmessage = async ({ data: { sql, indexed } }) => {
  try {
    const SQL = await initSqlJs(),
      db = new SQL.Database();
    db.run(`CREATE TABLE stations(id INTEGER PRIMARY KEY,name TEXT,zone TEXT);
 CREATE TABLE trips(id INTEGER PRIMARY KEY,station_id INTEGER,hour INTEGER,fare REAL);
 WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<24)
 INSERT INTO stations SELECT i,'Stop '||printf('%02d',i),CASE i%4 WHEN 0 THEN 'Harbor' WHEN 1 THEN 'Old Town' WHEN 2 THEN 'West' ELSE 'North' END FROM seq;
 WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<12000)
 INSERT INTO trips SELECT i,1+((i*19+i/31)%24),(i*7+i/43)%24,round(2.5+((i*37)%170)/20.0,2) FROM seq;`);
    if (indexed) db.run("CREATE INDEX idx_station ON trips(station_id)");
    db.run("PRAGMA query_only=ON");
    if (sql.length > 10000 || !/^\s*(select|with)\b/i.test(sql))
      throw Error("Enter one SELECT or WITH query, up to 10,000 characters.");
    let count = 0;
    for (const statement of db.iterateStatements(sql)) {
      if (++count > 1) throw Error("Run one statement at a time.");
    }
    const plan =
      db.exec("EXPLAIN QUERY PLAN " + sql)[0]?.values.map((r) => r[3]) || [];
    const start = performance.now(),
      s = db.prepare(sql),
      columns = s.getColumnNames(),
      rows = [];
    let truncated = false;
    while (s.step()) {
      if (rows.length >= 250) {
        truncated = true;
        break;
      }
      rows.push(s.get());
    }
    const ms = (performance.now() - start).toFixed(2);
    s.free();
    db.close();
    self.postMessage({ plan, columns, rows, ms, truncated });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
