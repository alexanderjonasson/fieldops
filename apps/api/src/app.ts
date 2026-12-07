import express from "express";
import { fromNodeHeaders, toNodeHandler } from "better-auth/node";
import type { HealthResponse } from "@fieldops/shared";
import { auth } from "./auth";

export const app = express();

// Must be mounted before express.json(): Better Auth reads the raw body itself.
app.all("/api/auth/{*any}", toNodeHandler(auth));

app.use(express.json());

app.get("/api/health", (_req, res) => {
  const body: HealthResponse = { status: "ok" };
  res.json(body);
});

// shortcut: spike endpoint, replaced by GET /me with req.actor in FO-011
app.get("/api/me", async (req, res) => {
  const session = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
  if (!session) {
    res.status(401).json({ status: 401, title: "Unauthorized" });
    return;
  }
  res.json({ user: session.user, session: session.session });
});
