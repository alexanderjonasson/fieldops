import { Router } from "express";
import {
  createChecklistItemInputSchema,
  idSchema,
  updateChecklistItemInputSchema,
} from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { checklistService } from "./service";

export const checklistRouter = Router();

const path = "/work-orders/:id/checklist";

checklistRouter.use(path, authenticate);

checklistRouter.get(path, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await checklistService.list(getActor(req), id));
});

checklistRouter.post(path, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const input = validate(createChecklistItemInputSchema, req.body);
  res.status(201).json(await checklistService.create(getActor(req), id, input));
});

checklistRouter.patch(`${path}/:itemId`, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const itemId = validate(idSchema, req.params.itemId);
  const input = validate(updateChecklistItemInputSchema, req.body);
  res.json(await checklistService.update(getActor(req), id, itemId, input));
});

checklistRouter.delete(`${path}/:itemId`, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const itemId = validate(idSchema, req.params.itemId);
  await checklistService.remove(getActor(req), id, itemId);
  res.status(204).end();
});
