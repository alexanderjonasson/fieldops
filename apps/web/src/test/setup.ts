import { configure } from "@testing-library/react";
import { beforeAll } from "vitest";

// With every file running in parallel, a render plus a mock API round trip can take longer than
// findBy's default 1000 ms on a busy machine. A little more slack keeps the suite stable.
configure({ asyncUtilTimeout: 3000 });

// Pages and layouts load with React.lazy (src/app/pages.ts, src/app/root.tsx, FO-061). Under a full parallel
// test run the first test in a file can wait longer than findBy's timeout while Vite transforms such a chunk,
// so import them once before the tests: the lazy imports then resolve from the module cache at once.
// The patterns follow the file names of the lazy modules; a new lazy page or layout should match one of them.
const lazyModules = import.meta.glob([
  "/src/features/**/*-page.tsx",
  "/src/features/**/*-sheet.tsx",
  "/src/app/layouts/*.tsx",
  "!**/*.test.tsx",
]);

beforeAll(async () => {
  await Promise.all(Object.values(lazyModules).map((load) => load()));
}, 60_000);
