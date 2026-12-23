import express, { Router, type Response } from "express";
import { idSchema, maxPhotoBytes } from "@fieldops/shared";
import { validate } from "../../lib/validate";
import { authenticate, getActor } from "../../middleware/authenticate";
import { photoService } from "./service";

/** Photos of work orders and machines, for staff and in the customer portal. */
export const photosRouter = Router();

// Every type: the service checks the bytes themselves and answers a clear field error.
const imageBody = express.raw({ type: () => true, limit: maxPhotoBytes });

const sendImage = (res: Response, image: { contentType: string; data: Uint8Array }) => {
  // A photo never changes once uploaded. private: it is behind the session cookie.
  res
    .type(image.contentType)
    .set("Cache-Control", "private, max-age=31536000, immutable")
    .send(Buffer.from(image.data));
};

photosRouter.use(
  ["/work-orders/:id/photos", "/machines/:id/photos", "/photos", "/portal/photos"],
  authenticate,
);
photosRouter.use(["/portal/orders/:id/photos", "/portal/machines/:id/photos"], authenticate);

photosRouter.get("/work-orders/:id/photos", async (req, res) => {
  res.json(await photoService.listForOrder(getActor(req), validate(idSchema, req.params.id)));
});

photosRouter.post("/work-orders/:id/photos", imageBody, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.status(201).json(await photoService.addToOrder(getActor(req), id, req.body));
});

photosRouter.get("/machines/:id/photos", async (req, res) => {
  res.json(await photoService.listForMachine(getActor(req), validate(idSchema, req.params.id)));
});

photosRouter.post("/machines/:id/photos", imageBody, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.status(201).json(await photoService.addToMachine(getActor(req), id, req.body));
});

photosRouter.get("/photos/:id", async (req, res) => {
  sendImage(res, await photoService.image(getActor(req), validate(idSchema, req.params.id)));
});

photosRouter.delete("/photos/:id", async (req, res) => {
  await photoService.remove(getActor(req), validate(idSchema, req.params.id));
  res.status(204).end();
});

photosRouter.get("/portal/orders/:id/photos", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await photoService.listForPortalOrder(getActor(req), id));
});

photosRouter.post("/portal/orders/:id/photos", imageBody, async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.status(201).json(await photoService.addToPortalOrder(getActor(req), id, req.body));
});

photosRouter.get("/portal/machines/:id/photos", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  res.json(await photoService.listForPortalMachine(getActor(req), id));
});

photosRouter.get("/portal/photos/:id", async (req, res) => {
  const id = validate(idSchema, req.params.id);
  sendImage(res, await photoService.portalImage(getActor(req), id));
});

photosRouter.delete("/portal/photos/:id", async (req, res) => {
  await photoService.removeFromPortal(getActor(req), validate(idSchema, req.params.id));
  res.status(204).end();
});
