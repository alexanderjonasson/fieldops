import express from "express";
import { toNodeHandler } from "better-auth/node";
import type { HealthResponse } from "@fieldops/shared";
import { auth } from "./auth";
import { authRouter } from "./modules/auth/routes";

export const app = express();

// Must be mounted before express.json(): Better Auth reads the raw body itself.
app.all("/api/auth/{*any}", toNodeHandler(auth));

app.use(express.json());

app.get("/api/health", (_req, res) => {
  const body: HealthResponse = { status: "ok" };
  res.json(body);
});

app.use("/api/v1", authRouter);
