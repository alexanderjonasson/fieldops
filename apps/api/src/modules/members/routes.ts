import { Router } from "express";
import { idSchema, memberListQuerySchema, updateMemberInputSchema } from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { memberService } from "./service";

export const membersRouter = Router();

membersRouter.use("/members", authenticate);

membersRouter.get("/members", async (req, res) => {
  const query = validate(memberListQuerySchema, req.query);
  res.json(await memberService.list(getActor(req), query));
});

membersRouter.patch("/members/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  const input = validate(updateMemberInputSchema, req.body);
  res.json(await memberService.update(getActor(req), id, input));
});

membersRouter.delete("/members/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  await memberService.remove(getActor(req), id);
  res.status(204).end();
});
