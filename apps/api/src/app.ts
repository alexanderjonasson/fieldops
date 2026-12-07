import express from "express";
import type { HealthResponse } from "@fieldops/shared";

export const app = express();

app.get("/api/health", (_req, res) => {
  const body: HealthResponse = { status: "ok" };
  res.json(body);
});
