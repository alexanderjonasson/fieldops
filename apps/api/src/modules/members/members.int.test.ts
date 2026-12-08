import { paginatedMembersSchema, problemDetailsSchema } from "@fieldops/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "../../db/client";
import { resetDatabase, signInAs, signUpOwner } from "../../test/integration";

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("GET /api/v1/members", () => {
  it("lists the organization's members and filters by role", async () => {
    const owner = await signUpOwner();
    const technician = await signInAs("technician", owner.organizationId);
    await signInAs("dispatcher", owner.organizationId);
    const other = await signUpOwner("Theirs AB");
    await signInAs("technician", other.organizationId);

    const all = paginatedMembersSchema.parse(
      (await owner.agent.get("/api/v1/members").expect(200)).body,
    );
    expect(all.total).toBe(3);

    const technicians = paginatedMembersSchema.parse(
      (await owner.agent.get("/api/v1/members?role=technician").expect(200)).body,
    );
    expect(technicians.items).toEqual([
      expect.objectContaining({
        userId: technician.userId,
        name: "Test technician",
        email: technician.email,
        role: "technician",
      }),
    ]);
  });

  it("is forbidden to technicians and customer users", async () => {
    const owner = await signUpOwner();
    for (const role of ["technician", "customer"] as const) {
      const user = await signInAs(role, owner.organizationId);
      const response = await user.agent.get("/api/v1/members").expect(403);
      expect(problemDetailsSchema.parse(response.body).code).toBe("FORBIDDEN");
    }
  });

  it("rejects an unknown role", async () => {
    const owner = await signUpOwner();
    await owner.agent.get("/api/v1/members?role=boss").expect(400);
  });
});
