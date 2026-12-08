// FO-058: times the work order list against a local API with 1 000 orders.
// Target (project plan, section 13): p95 under 300 ms on a warm server.
//
//   npm run dev:api          # or any local API on PERF_API_URL
//   npm run perf:api
//
// It signs up a new organization, so it never touches existing data, and it only runs against
// localhost: seeding 1 000 orders is not something to do to a shared or production database.
// shortcut: seeds its own orders through the API, switch to the FO-056 seed when it lands.

const baseUrl = process.env.PERF_API_URL ?? "http://localhost:3000";
const origin = process.env.PERF_WEB_ORIGIN ?? "http://localhost:5173";
const orderCount = Number(process.env.PERF_ORDERS ?? 1000);
const runs = Number(process.env.PERF_RUNS ?? 50);
const targetP95 = 300;

if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseUrl).hostname)) {
  console.error(`Refusing to seed ${baseUrl}: the script only runs against a local API.`);
  process.exit(1);
}

let cookie = "";

const call = async (method, path, body) => {
  const response = await fetch(`${baseUrl}/api/v1${path}`, {
    method,
    headers: { "content-type": "application/json", origin, cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  }
  const setCookies = response.headers.getSetCookie();
  if (setCookies.length > 0) cookie = setCookies.map((c) => c.split(";")[0]).join("; ");
  return response.json();
};

/** Runs `task` for 0..count-1, `concurrency` at a time. */
const inBatches = async (count, concurrency, task) => {
  for (let start = 0; start < count; start += concurrency) {
    const end = Math.min(start + concurrency, count);
    await Promise.all(Array.from({ length: end - start }, (_, i) => task(start + i)));
  }
};

/** Nearest-rank percentile of sorted numbers. */
const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];

const time = async (path) => {
  const durations = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    await call("GET", path);
    durations.push(performance.now() - start);
  }
  durations.sort((a, b) => a - b);
  return {
    p50: percentile(durations, 50),
    p95: percentile(durations, 95),
    max: durations.at(-1),
  };
};

console.log(`Seeding ${orderCount} work orders on ${baseUrl} …`);
await call("POST", "/sign-up", {
  name: "Perf Owner",
  email: `perf+${Date.now()}@example.test`,
  password: "perf-script-password",
  organizationName: "Perf Service AB",
});
const customers = await Promise.all(
  ["Nordic Bakery", "Lund Café", "Berg Hotel"].map((name) => call("POST", "/customers", { name })),
);
const priorities = ["LOW", "NORMAL", "HIGH", "URGENT"];
await inBatches(orderCount, 20, (i) =>
  call("POST", "/work-orders", {
    customerId: customers[i % customers.length].id,
    title: `${i % 7 === 0 ? "Oven" : "Mixer"} service ${i + 1}`,
    priority: priorities[i % priorities.length],
  }),
);

// The list as the pages use it: the default view, filters, search and the last page.
const lastPage = Math.ceil(orderCount / 20);
const scenarios = {
  "default list": "/work-orders",
  "status filter": "/work-orders?status=NEW",
  "customer filter": `/work-orders?customerId=${customers[0].id}`,
  "search by title": "/work-orders?q=oven",
  "search by number": "/work-orders?q=WO-1500",
  "oldest first": "/work-orders?sort=createdAt",
  [`last page (${lastPage})`]: `/work-orders?page=${lastPage}`,
  "page of 100": "/work-orders?pageSize=100",
};

// Warm up connections, the query planner and the JIT before measuring.
for (const path of Object.values(scenarios)) await call("GET", path);

const rows = [];
for (const [name, path] of Object.entries(scenarios)) {
  const { p50, p95, max } = await time(path);
  rows.push({
    scenario: name,
    "p50 ms": Math.round(p50),
    "p95 ms": Math.round(p95),
    "max ms": Math.round(max),
    ok: p95 < targetP95 ? "yes" : "NO",
  });
}

console.log(`\n${runs} requests per scenario, ${orderCount} orders, target p95 < ${targetP95} ms`);
console.table(rows);
if (rows.some((row) => row.ok === "NO")) {
  console.error(`At least one scenario is over the ${targetP95} ms target.`);
  process.exit(1);
}
