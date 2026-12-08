import { Router } from "express";
import {
  createCustomerInputSchema,
  customerListQuerySchema,
  idSchema,
  updateCustomerInputSchema,
} from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { customerService } from "./service";

export const customersRouter = Router();

customersRouter.use("/customers", authenticate);

customersRouter.get("/customers", async (req, res) => {
  const query = validate(customerListQuerySchema, req.query);
  res.json(await customerService.list(getActor(req), query));
});

customersRouter.post("/customers", async (req, res) => {
  const input = validate(createCustomerInputSchema, req.body);
  res.status(201).json(await customerService.create(getActor(req), input));
});

customersRouter.get("/customers/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await customerService.get(getActor(req), id));
});

customersRouter.patch("/customers/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const input = validate(updateCustomerInputSchema, req.body);
  res.json(await customerService.update(getActor(req), id, input));
});

customersRouter.post("/customers/:id/archive", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await customerService.archive(getActor(req), id));
});

customersRouter.post("/customers/:id/restore", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await customerService.restore(getActor(req), id));
});
