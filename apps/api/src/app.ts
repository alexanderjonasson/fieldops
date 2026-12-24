import express from "express";
import helmet from "helmet";
import { toNodeHandler } from "better-auth/node";
import type { HealthResponse } from "@fieldops/shared";
import { auth } from "./auth";
import { setClientIp } from "./lib/client-ip";
import { env } from "./lib/env";
import { errorHandler, notFoundHandler } from "./middleware/error-handler";
import { createSignInLimit } from "./middleware/rate-limit";
import { requestLogger } from "./middleware/request-logger";
import { authRouter } from "./modules/auth/routes";
import { checklistRouter } from "./modules/checklist/routes";
import { customersRouter } from "./modules/customers/routes";
import { demoRouter } from "./modules/demo/routes";
import { machinesRouter } from "./modules/machines/routes";
import { invitationsRouter } from "./modules/invitations/routes";
import { membersRouter } from "./modules/members/routes";
import { portalRouter } from "./modules/portal/routes";
import { photosRouter } from "./modules/photos/routes";
import { timeEntriesRouter } from "./modules/time-entries/routes";
import { workOrdersRouter } from "./modules/work-orders/routes";

export const app = express();

// Behind Vercel and Render: req.ip is the client, not the last proxy (TRUST_PROXY_HOPS).
app.set("trust proxy", env.TRUST_PROXY_HOPS);

// First, so every request (Better Auth's too) gets a request ID and a log line.
app.use(requestLogger);
// Security headers on every response, and no X-Powered-By (docs/security.md, finding 4).
app.use(helmet());
app.use(setClientIp);

// Only the endpoints the web app calls are public. The others (plain sign-up, organization
// admin, member lists) would skip our role and row scope and answer 404 (docs/security.md).
// Better Auth reads the body itself, or takes the parsed one that the sign-in limit needs.
app.post("/api/auth/sign-in/email", express.json(), createSignInLimit(), toNodeHandler(auth));
app.post("/api/auth/sign-out", toNodeHandler(auth));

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
app.use("/api/v1", portalRouter);
app.use("/api/v1", photosRouter);
app.use("/api/v1", demoRouter);

// Last: unknown API paths, then every error becomes problem+json (ADR-008).
app.use("/api", notFoundHandler);
app.use(errorHandler);
