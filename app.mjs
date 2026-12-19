const $ = (id) => document.getElementById(id);

const input = document.querySelector("textarea");
const examples = [
  "SELECT id, hour, fare\nFROM trips\nWHERE station_id = 7\nORDER BY id DESC\nLIMIT 12;",
  "SELECT s.zone, ROUND(SUM(t.fare), 2) AS revenue\nFROM trips t JOIN stations s ON t.station_id = s.id\nGROUP BY s.zone\nORDER BY revenue DESC;",
  "WITH totals AS (SELECT station_id, COUNT(*) AS rides\n FROM trips GROUP BY station_id)\nSELECT name, rides, RANK() OVER (ORDER BY rides DESC) AS rank\nFROM totals JOIN stations ON stations.id = totals.station_id;",
  "SELECT hour, COUNT(*) AS trips\nFROM trips GROUP BY hour ORDER BY hour;",
];
let worker,
  timeout,
  indexed = false,
  history = [],
  data;
function el(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}
function display(chart) {
  $("rows").setAttribute("aria-pressed", !chart);
  $("chart").setAttribute("aria-pressed", chart);
  $("result").hidden = chart;
  $("graph").hidden = !chart;
}
function show({ columns, rows, plan, ms, truncated }) {
  data = [columns, ...rows];
  $("csv").disabled = false;
  $("message").textContent =
    rows.length +
    (truncated ? " (capped)" : "") +
    " rows · " +
    ms +
    " ms · " +
    (indexed ? "Index enabled" : "Index disabled");
  $("plan").replaceChildren(...plan.map((x) => el("div", x)));
  $("badge").textContent = plan.some((x) => x.includes("INDEX"))
    ? "Index used"
    : "No explicit index";
  $("filter").value = "";
  sortColumn = -1;
  renderRows();
  const num = columns.findIndex(
    (_, i) => i > 0 && rows.every((r) => typeof r[i] === "number"),
  );
  const graph = $("graph");
  graph.replaceChildren();
  if (num < 0 || !rows.length) {
    graph.textContent =
      "Choose a text or numeric label followed by a numeric column.";
    return;
  }
  const max = Math.max(1, ...rows.map((r) => Math.abs(r[num])));
  graph.append(
    el(
      "small",
      columns[num] +
        " by " +
        columns[0] +
        " · first 24 rows, absolute bar lengths",
    ),
  );
  rows.slice(0, 24).forEach((r) => {
    const line = el("div", "");
    line.className = "plot";
    const bar = el("i", "");
    bar.style.width = (Math.abs(r[num]) / max) * 100 + "%";
    line.append(el("span", r[0]), bar, el("b", r[num]));
    graph.append(line);
  });
}
function fail(msg) {
  clearTimeout(timeout);
  worker?.terminate();
  worker = null;
  $("message").textContent = msg;
  $("message").className = "error";
}
function run() {
  highlight();
  data = null;
  $("filter").disabled = true;
  clearTimeout(timeout);
  worker?.terminate();
  const sql = input.value.trim();
  $("csv").disabled = true;
  $("message").className = "";
  $("message").textContent = "Running…";
  for (const id of ["plan", "result", "graph", "badge"])
    $(id).replaceChildren();
  display(false);
  worker = new Worker("engine.js?v=d8da6b12");
  timeout = setTimeout(
    () =>
      fail(
        "Query timed out. Try a smaller result or check the SQLite download.",
      ),
    10000,
  );
  worker.onerror = () =>
    fail("Could not start SQLite. Check your connection and retry.");
  worker.onmessage = (e) => {
    clearTimeout(timeout);
    worker.terminate();
    worker = null;
    if (e.data.error) return fail(e.data.error);
    show(e.data);
    history = [sql, ...history.filter((s) => s !== sql)].slice(0, 5);
    $("history").replaceChildren(
      ...history.map((s) => {
        const b = el("button", s.slice(0, 22) + (s.length > 22 ? "…" : ""));
        b.title = s;
        b.onclick = () => {
          input.value = s;
          run();
        };
        return b;
      }),
    );
  };
  worker.postMessage({ sql, indexed });
}
function setIndex(v) {
  indexed = v;
  $("index").textContent = v ? "Remove station index" : "Add station index";
  $("index").setAttribute("aria-pressed", v);
}
$("index").onclick = () => {
  setIndex(!indexed);
  run();
};
$("examples").onchange = () => {
  input.value = examples[$("examples").selectedIndex];
  run();
};
$("reset").onclick = () => {
  history = [];
  setIndex(false);
  $("examples").selectedIndex = 0;
  $("examples").onchange();
};
document.querySelectorAll("[data-table]").forEach(
  (b) =>
    (b.onclick = () => {
      input.value = "SELECT * FROM " + b.dataset.table + " LIMIT 20;";
      run();
    }),
);
$("rows").onclick = () => display(false);
$("chart").onclick = () => display(true);
$("run").onclick = run;
input.onkeydown = (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) run();
};
$("csv").onclick = () => {
  const escape = (x) => {
    let s = String(x ?? "");
    if (typeof x === "string" && /^\s*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  const csv = visible.map((r) => r.map(escape).join(",")).join("\r\n");
  const a = el("a", "");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "querylab.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

let visible,
  sortColumn = -1,
  ascending = true;
function renderRows() {
  if (!data) return;
  $("filter").disabled = false;
  const [columns, ...rows] = data,
    term = $("filter").value.toLowerCase();
  const filtered = rows.filter((r) =>
    r.some((v) =>
      String(v ?? "NULL")
        .toLowerCase()
        .includes(term),
    ),
  );
  if (sortColumn >= 0)
    filtered.sort((a, b) => {
      const x = a[sortColumn],
        y = b[sortColumn];
      return (
        (ascending ? 1 : -1) *
        (typeof x === "number" && typeof y === "number"
          ? x - y
          : String(x).localeCompare(String(y)))
      );
    });
  visible = [columns, ...filtered];
  const table = el("table", ""),
    head = el("tr", "");
  columns.forEach((col, i) => {
    const th = el("th", ""),
      button = el(
        "button",
        col + (sortColumn === i ? (ascending ? " ↑" : " ↓") : " ↕"),
      );
    button.onclick = () => {
      ascending = sortColumn !== i || !ascending;
      sortColumn = i;
      renderRows();
    };
    th.append(button);
    head.append(th);
  });
  table.append(head);
  for (const row of filtered) {
    const tr = el("tr", "");
    for (const v of row) tr.append(el("td", v ?? "NULL"));
    table.append(tr);
  }
  $("result").replaceChildren(
    filtered.length ? table : el("p", "No matching rows."),
  );
  $("csv").textContent = "Export CSV (" + filtered.length + ")";
}
$("filter").oninput = renderRows;
const pre = document.querySelector("pre");
input.onscroll = () => {
  pre.scrollTop = $("lines").scrollTop = input.scrollTop;
  pre.scrollLeft = input.scrollLeft;
};
function highlight() {
  $("lines").textContent = input.value
    .split("\n")
    .map((_, i) => i + 1)
    .join("\n");
  pre.replaceChildren();
  for (const part of input.value.split(
    /('[^']*'|\b(?:select|from|where|order|by|as|group|with|limit|desc|asc|join|on|over|rank|sum|count|round|and|or|\d+)\b)/gi,
  ))
    pre.append(
      /^[a-z]+$/i.test(part)
        ? el("b", part)
        : /^['0-9]/.test(part)
          ? el("em", part)
          : document.createTextNode(part),
    );
  input.onscroll();
}
input.oninput = highlight;
const saved = new Map(JSON.parse(localStorage.getItem("lab.queries") || "[]"));
function library() {
  $("saved").replaceChildren();
  if (!saved.size)
    $("saved").append(el("small", "Save a query on this device."));
  for (const [name, sql] of saved) {
    const row = el("div", ""),
      open = el("button", name),
      remove = el("button", "×");
    row.style.display = "flex";
    remove.style.width = "32px";
    remove.setAttribute("aria-label", "Delete " + name);
    remove.onclick = () => {
      saved.delete(name);
      persist();
    };
    open.onclick = () => {
      input.value = sql;
      $("name").value = name;
      highlight();
      input.focus();
    };
    row.append(open, remove);
    $("saved").append(row);
  }
}
function persist() {
  localStorage.setItem("lab.queries", JSON.stringify([...saved]));
  library();
}
$("save").onclick = () => {
  const name = $("name").value.trim() || "Query " + (saved.size + 1);
  saved.set(name, input.value);
  $("name").value = name;
  persist();
};
library();
$("reset").onclick();
