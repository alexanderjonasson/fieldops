import { maxPhotos, type Photo, type Photos } from "@fieldops/shared";
import { forbidden, notFound, validationFailed } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { machineService } from "../machines/service";
import { portalService } from "../portal/service";
import { workOrderRepository } from "../work-orders/repository";
import { workOrderService } from "../work-orders/service";
import { photoRepository, type PhotoSubject } from "./repository";

type PhotoRow = Awaited<ReturnType<typeof photoRepository.list>>[number];

/** Staff and customer users load the image from different paths, each with its own scope. */
const toPhoto = (row: PhotoRow, base: "/photos" | "/portal/photos"): Photo => ({
  id: row.id,
  url: `/api/v1${base}/${row.id}`,
  uploadedBy: row.uploadedBy,
  createdAt: row.createdAt.toISOString(),
});

/**
 * The type comes from the file's first bytes, not the Content-Type header, so nothing but a
 * real JPEG, PNG or WebP is stored and later served from our origin.
 */
export const sniffImageType = (data: Uint8Array): string | null => {
  const starts = (...bytes: number[]) => bytes.every((byte, index) => data[index] === byte);
  if (starts(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...data.subarray(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
};

const add = async (actor: Actor, subject: PhotoSubject, body: unknown) => {
  // express.raw() leaves {} when the request had no body or another Content-Type.
  const data = body instanceof Uint8Array ? body : null;
  const contentType = data ? sniffImageType(data) : null;
  if (!data || !contentType) {
    throw validationFailed([{ path: "photo", message: "Choose a JPEG, PNG or WebP image" }]);
  }
  if ((await photoRepository.count(actor.organizationId, subject)) >= maxPhotos) {
    throw validationFailed([{ path: "photo", message: `At most ${maxPhotos} photos` }]);
  }
  return photoRepository.create(actor.organizationId, subject, {
    uploadedById: actor.userId,
    contentType,
    data: new Uint8Array(data),
  });
};

const list = async (actor: Actor, subject: PhotoSubject, base: "/photos" | "/portal/photos") => ({
  items: (await photoRepository.list(actor.organizationId, subject)).map((row) =>
    toPhoto(row, base),
  ),
});

/** A machine of the customer user's own customer, or 404 (the portal has no machine detail). */
const portalMachine = async (actor: Actor, machineId: string) => {
  if (actor.role !== "customer") throw forbidden("The portal is for customer users.");
  const machine = await workOrderRepository.findMachine(actor.organizationId, machineId);
  if (!machine || !actor.customerId || machine.customerId !== actor.customerId) {
    throw notFound("Machine");
  }
};

/** A photo on one of the customer user's own orders or machines, or 404. */
const portalPhoto = async (actor: Actor, id: string) => {
  if (actor.role !== "customer") throw forbidden("The portal is for customer users.");
  const photo = await photoRepository.find(actor.organizationId, id);
  if (!photo) throw notFound("Photo");
  if (photo.workOrderId) await portalService.order(actor, photo.workOrderId);
  if (photo.machineId) await portalMachine(actor, photo.machineId);
  return photo;
};

export const photoService = {
  // Staff. Seeing the order or machine is enough to see its photos.
  async listForOrder(actor: Actor, workOrderId: string): Promise<Photos> {
    await workOrderService.get(actor, workOrderId);
    return list(actor, { workOrderId }, "/photos");
  },

  /** Office roles, and technicians on an order they can see. */
  async addToOrder(actor: Actor, workOrderId: string, body: unknown): Promise<Photo> {
    assertCan(actor.role, { workOrder: ["transition"] });
    await workOrderService.get(actor, workOrderId);
    return toPhoto(await add(actor, { workOrderId }, body), "/photos");
  },

  async listForMachine(actor: Actor, machineId: string): Promise<Photos> {
    await machineService.get(actor, machineId);
    return list(actor, { machineId }, "/photos");
  },

  async addToMachine(actor: Actor, machineId: string, body: unknown): Promise<Photo> {
    assertCan(actor.role, { machine: ["update"] });
    await machineService.get(actor, machineId);
    return toPhoto(await add(actor, { machineId }, body), "/photos");
  },

  /** The bytes, if the actor can see what the photo belongs to. */
  async image(actor: Actor, id: string) {
    const photo = await photoRepository.find(actor.organizationId, id);
    if (!photo) throw notFound("Photo");
    if (photo.workOrderId) await workOrderService.get(actor, photo.workOrderId);
    if (photo.machineId) await machineService.get(actor, photo.machineId);
    return photoRepository.image(photo.id);
  },

  /** Only your own photos, like time entries: nobody removes what someone else documented. */
  async remove(actor: Actor, id: string): Promise<void> {
    const photo = await photoRepository.find(actor.organizationId, id);
    if (!photo) throw notFound("Photo");
    if (photo.workOrderId) await workOrderService.get(actor, photo.workOrderId);
    if (photo.machineId) await machineService.get(actor, photo.machineId);
    if (photo.uploadedById !== actor.userId) throw forbidden();
    await photoRepository.delete(photo.id);
  },

  // Customer users, through the portal scope (FO-045).
  async listForPortalOrder(actor: Actor, workOrderId: string): Promise<Photos> {
    await portalService.order(actor, workOrderId);
    return list(actor, { workOrderId }, "/portal/photos");
  },

  /** What broke, attached to a service request or to any of the customer's orders. */
  async addToPortalOrder(actor: Actor, workOrderId: string, body: unknown): Promise<Photo> {
    await portalService.order(actor, workOrderId);
    return toPhoto(await add(actor, { workOrderId }, body), "/portal/photos");
  },

  async listForPortalMachine(actor: Actor, machineId: string): Promise<Photos> {
    await portalMachine(actor, machineId);
    return list(actor, { machineId }, "/portal/photos");
  },

  async portalImage(actor: Actor, id: string) {
    const photo = await portalPhoto(actor, id);
    return photoRepository.image(photo.id);
  },

  /** Only your own photos, as for staff. */
  async removeFromPortal(actor: Actor, id: string): Promise<void> {
    const photo = await portalPhoto(actor, id);
    if (photo.uploadedById !== actor.userId) throw forbidden();
    await photoRepository.delete(photo.id);
  },
};
