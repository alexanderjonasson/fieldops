// FO-058: times the work order list against a local API with the seeded organization (FO-056).
// Target (project plan, section 13): p95 under 300 ms on a warm server.
//
//   npm run db:seed          # 1 000 realistic work orders, SEED_ORDERS for more
//   npm run dev:api          # or any local API on PERF_API_URL
//   npm run perf:api
//
// It signs in as the seeded dispatcher and only reads. It only runs against localhost.

const baseUrl = process.env.PERF_API_URL ?? "http://localhost:3000";
const origin = process.env.PERF_WEB_ORIGIN ?? "http://localhost:5173";
const email = process.env.PERF_EMAIL ?? "maria.holm@seed.fieldops.test";
const password = process.env.SEED_PASSWORD ?? "fieldops-seed";
const runs = Number(process.env.PERF_RUNS ?? 50);
const targetP95 = 300;

if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseUrl).hostname)) {
  console.error(`Refusing to run against ${baseUrl}: the script only runs against a local API.`);
  process.exit(1);
}

let cookie = "";

const call = async (method, path, body) => {
  const url = path.startsWith("/api/") ? `${baseUrl}${path}` : `${baseUrl}/api/v1${path}`;
  const response = await fetch(url, {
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

try {
  await call("POST", "/api/auth/sign-in/email", { email, password });
} catch {
  console.error(`Could not sign in as ${email}. Run \`npm run db:seed\` first.`);
  process.exit(1);
}
const { total: orderCount } = await call("GET", "/work-orders?pageSize=1");
const { items: customers } = await call("GET", "/customers?pageSize=1");
console.log(`Timing the list as ${email}: ${orderCount} work orders on ${baseUrl}`);

// The list as the pages use it: the default view, filters, search and the last page.
const lastPage = Math.ceil(orderCount / 20);
const scenarios = {
  "default list": "/work-orders",
  "status filter": "/work-orders?status=NEW",
  "customer filter": `/work-orders?customerId=${customers[0].id}`,
  "search by title": "/work-orders?q=leak",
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
