import { prisma } from "../../db/client";

/** A work order or a machine, the two things a photo can belong to. */
export type PhotoSubject = { workOrderId: string } | { machineId: string };

const listSelect = {
  id: true,
  createdAt: true,
  uploadedBy: { select: { id: true, name: true } },
} as const;

export const photoRepository = {
  list(organizationId: string, subject: PhotoSubject) {
    return prisma.photo.findMany({
      where: { organizationId, ...subject },
      select: listSelect,
      orderBy: { createdAt: "asc" },
    });
  },

  count(organizationId: string, subject: PhotoSubject) {
    return prisma.photo.count({ where: { organizationId, ...subject } });
  },

  create(
    organizationId: string,
    subject: PhotoSubject,
    photo: { uploadedById: string; contentType: string; data: Uint8Array<ArrayBuffer> },
  ) {
    return prisma.photo.create({
      data: { organizationId, ...subject, ...photo },
      select: listSelect,
    });
  },

  /** Without the bytes: enough to check who may see it. */
  find(organizationId: string, id: string) {
    return prisma.photo.findFirst({
      where: { organizationId, id },
      select: { id: true, workOrderId: true, machineId: true, uploadedById: true },
    });
  },

  image(id: string) {
    return prisma.photo.findUniqueOrThrow({
      where: { id },
      select: { contentType: true, data: true },
    });
  },

  delete(id: string) {
    return prisma.photo.delete({ where: { id } });
  },
};
