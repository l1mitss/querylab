# QueryLab

Explore a fictional transit database in your browser. Write SQLite queries, inspect the real query plan and compare indexed lookups with table scans.

[Open the interactive demo](https://l1mitss.github.io/querylab/?v=d8da6b12) · [Amar Sultan](https://github.com/l1mitss)

[![QueryLab demo preview](preview.webp)](https://l1mitss.github.io/querylab/?v=d8da6b12)

## Try it

Name a query and save it in browser storage. Selecting a saved query loads it for review. Saving under the same name replaces it. Sort any result column, filter the returned rows and export that exact view as CSV. The chart still represents the original result set. Query text stays on this device.

## A two-minute experiment

Run the default station lookup and note the scan. Click **Add station index**. SQLite builds an index on `trips.station_id` and replays the same query. Compare the plan and ordered results. Try **Revenue by zone** and switch to the chart view to see a grouped join.

## Design

- A fresh [worker](engine.js) creates 12,000 deterministic trips and 24 stations per run. A new query terminates the previous worker. A ten-second limit bounds the worker lifetime.
- SQLite supplies the plan using `EXPLAIN QUERY PLAN`. The timer covers statement preparation and row retrieval, excluding database creation and plan generation. Small timing differences are noisy.
- The editor accepts a single SELECT or WITH statement with SQLite query-only mode enabled. The table and CSV stop at 250 rows. Charts show up to 24 rows. The last five queries live in memory.
- The first run needs network access to load sql.js 1.17.0 from jsDelivr. No query text goes to a server.

## Development

Run `python3 -m http.server 8000` and open http://localhost:8000. Use Ctrl or Command + Enter to run SQL.

For tests, run `npm install` and `npm test` with Node 22+. The tests use the same SQLite build as the browser.
