import { Router } from "express";
import {
  assignWorkOrderInputSchema,
  createWorkOrderInputSchema,
  idSchema,
  transitionWorkOrderInputSchema,
  workOrderListQuerySchema,
} from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { workOrderService } from "./service";

export const workOrdersRouter = Router();

workOrdersRouter.use("/work-orders", authenticate);

workOrdersRouter.get("/work-orders", async (req, res) => {
  const query = validate(workOrderListQuerySchema, req.query);
  res.json(await workOrderService.list(getActor(req), query));
});

workOrdersRouter.post("/work-orders", async (req, res) => {
  const input = validate(createWorkOrderInputSchema, req.body);
  res.status(201).json(await workOrderService.create(getActor(req), input));
});

workOrdersRouter.get("/work-orders/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await workOrderService.get(getActor(req), id));
});

workOrdersRouter.get("/work-orders/:id/events", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await workOrderService.events(getActor(req), id));
});

workOrdersRouter.post("/work-orders/:id/assign", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const input = validate(assignWorkOrderInputSchema, req.body);
  res.json(await workOrderService.assign(getActor(req), id, input));
});

workOrdersRouter.post("/work-orders/:id/transitions", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const input = validate(transitionWorkOrderInputSchema, req.body);
  res.json(await workOrderService.transition(getActor(req), id, input));
});
