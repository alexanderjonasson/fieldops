import { Router } from "express";
import { createWorkOrderInputSchema, workOrderListQuerySchema } from "@fieldops/shared";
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
