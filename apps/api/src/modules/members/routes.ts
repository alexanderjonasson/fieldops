import { Router } from "express";
import { memberListQuerySchema } from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { memberService } from "./service";

export const membersRouter = Router();

membersRouter.use("/members", authenticate);

membersRouter.get("/members", async (req, res) => {
  const query = validate(memberListQuerySchema, req.query);
  res.json(await memberService.list(getActor(req), query));
});
