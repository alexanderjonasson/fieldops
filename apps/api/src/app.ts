import express from "express";
import { toNodeHandler } from "better-auth/node";
import type { HealthResponse } from "@fieldops/shared";
import { auth } from "./auth";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { requestLogger } from "./middleware/request-logger";
import { authRouter } from "./modules/auth/routes";
import { checklistRouter } from "./modules/checklist/routes";
import { customersRouter } from "./modules/customers/routes";
import { machinesRouter } from "./modules/machines/routes";
import { invitationsRouter } from "./modules/invitations/routes";
import { membersRouter } from "./modules/members/routes";
import { timeEntriesRouter } from "./modules/time-entries/routes";
import { workOrdersRouter } from "./modules/work-orders/routes";

export const app = express();

// First, so every request (Better Auth's too) gets a request ID and a log line.
app.use(requestLogger);

// Must be mounted before express.json(): Better Auth reads the raw body itself.
// Only the endpoints the web app calls are public. The others (plain sign-up, organization
// admin, member lists) would skip our role and row scope and answer 404 (docs/security.md).
app.post(["/api/auth/sign-in/email", "/api/auth/sign-out"], toNodeHandler(auth));

app.use(express.json());

app.get("/api/health", (_req, res) => {
  const body: HealthResponse = { status: "ok" };
  res.json(body);
});

app.use("/api/v1", authRouter);
app.use("/api/v1", customersRouter);
app.use("/api/v1", machinesRouter);
app.use("/api/v1", membersRouter);
app.use("/api/v1", invitationsRouter);
app.use("/api/v1", workOrdersRouter);
app.use("/api/v1", checklistRouter);
app.use("/api/v1", timeEntriesRouter);

// Last: unknown API paths, then every error becomes problem+json (ADR-008).
app.use("/api", notFoundHandler);
app.use(errorHandler);
