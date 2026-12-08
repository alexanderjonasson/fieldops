import { Router } from "express";
import { createTimeEntryInputSchema, idSchema } from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { timeEntryService } from "./service";

export const timeEntriesRouter = Router();

const path = "/work-orders/:id/time-entries";

timeEntriesRouter.use(path, authenticate);

timeEntriesRouter.get(path, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await timeEntryService.list(getActor(req), id));
});

timeEntriesRouter.post(path, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const input = validate(createTimeEntryInputSchema, req.body);
  res.status(201).json(await timeEntryService.create(getActor(req), id, input));
});

timeEntriesRouter.delete(`${path}/:entryId`, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const entryId = validate(idSchema, req.params.entryId);
  await timeEntryService.remove(getActor(req), id, entryId);
  res.status(204).end();
});
