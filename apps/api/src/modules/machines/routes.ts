import { Router } from "express";
import {
  createMachineInputSchema,
  idSchema,
  machineHistoryQuerySchema,
  machineListQuerySchema,
  updateMachineInputSchema,
} from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { machineService } from "./service";

export const machinesRouter = Router();

machinesRouter.use("/machines", authenticate);

machinesRouter.get("/machines", async (req, res) => {
  const query = validate(machineListQuerySchema, req.query);
  res.json(await machineService.list(getActor(req), query));
});

machinesRouter.post("/machines", async (req, res) => {
  const input = validate(createMachineInputSchema, req.body);
  res.status(201).json(await machineService.create(getActor(req), input));
});

machinesRouter.get("/machines/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await machineService.get(getActor(req), id));
});

machinesRouter.patch("/machines/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const input = validate(updateMachineInputSchema, req.body);
  res.json(await machineService.update(getActor(req), id, input));
});

machinesRouter.post("/machines/:id/archive", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await machineService.archive(getActor(req), id));
});

machinesRouter.post("/machines/:id/restore", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await machineService.restore(getActor(req), id));
});

machinesRouter.get("/machines/:id/history", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const query = validate(machineHistoryQuerySchema, req.query);
  res.json(await machineService.history(getActor(req), id, query));
});
