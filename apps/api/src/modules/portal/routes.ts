import { Router } from "express";
import {
  createServiceRequestInputSchema,
  idSchema,
  portalMachineListQuerySchema,
  portalOrderListQuerySchema,
} from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { portalService } from "./service";

/** The customer portal: the customer user's own machines and orders (FO-045), and service requests (FO-047). */
export const portalRouter = Router();

portalRouter.use("/portal", authenticate);

portalRouter.get("/portal/machines", async (req, res) => {
  const query = validate(portalMachineListQuerySchema, req.query);
  res.json(await portalService.machines(getActor(req), query));
});

portalRouter.get("/portal/orders", async (req, res) => {
  const query = validate(portalOrderListQuerySchema, req.query);
  res.json(await portalService.orders(getActor(req), query));
});

portalRouter.post("/portal/orders", async (req, res) => {
  const input = validate(createServiceRequestInputSchema, req.body);
  res.status(201).json(await portalService.request(getActor(req), input));
});

portalRouter.get("/portal/orders/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await portalService.order(getActor(req), id));
});
