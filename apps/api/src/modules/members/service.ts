import {
  roleSchema,
  type Member,
  type MemberListQuery,
  type Paginated,
  type UpdateMemberInput,
} from "@fieldops/shared";
import { forbidden, lastOwner, notFound, validationFailed } from "../../lib/errors";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { memberRepository } from "./repository";

type MemberRow = {
  id: string;
  userId: string;
  role: string;
  user: { name: string; email: string };
};

const toMember = (row: MemberRow, customer: Member["customer"] = null): Member => ({
  id: row.id,
  userId: row.userId,
  name: row.user.name,
  email: row.user.email,
  role: roleSchema.parse(row.role),
  customer,
});

/** Only owners change owners or make someone an owner. */
const assertMayTouchOwner = (actor: Actor, ...roles: string[]) => {
  if (roles.includes("owner") && actor.role !== "owner") {
    throw forbidden("Only owners can change owners");
  }
};

export const memberService = {
  async list(actor: Actor, query: MemberListQuery): Promise<Paginated<Member>> {
    assertCan(actor.role, { member: ["read"] });
    const { page, pageSize, role } = query;
    const { items, total } = await memberRepository.list(actor.organizationId, {
      role,
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    const customers = await memberRepository.customersOf(
      actor.organizationId,
      items.map((member) => member.userId),
    );
    return {
      items: items.map((member) => toMember(member, customers.get(member.userId) ?? null)),
      page,
      pageSize,
      total,
    };
  },

  /** PATCH /members/:id (FO-057). */
  async update(actor: Actor, id: string, input: UpdateMemberInput): Promise<Member> {
    assertCan(actor.role, { member: ["update"] });
    const { organizationId } = actor;
    return memberRepository.withOrganizationLocked(organizationId, async (tx) => {
      const member = await memberRepository.find(tx, organizationId, id);
      if (!member) throw notFound("Member");
      if (member.role === "customer") {
        throw validationFailed([
          {
            path: "role",
            message: "A customer user keeps the customer role. Remove them and invite them again.",
          },
        ]);
      }
      assertMayTouchOwner(actor, member.role, input.role);
      if (member.role === "owner" && input.role !== "owner") {
        if ((await memberRepository.countOwners(tx, organizationId)) <= 1) throw lastOwner();
      }
      return toMember(await memberRepository.updateRole(tx, id, input.role));
    });
  },

  /** DELETE /members/:id (FO-057). The person keeps their account (ADR-012). */
  async remove(actor: Actor, id: string): Promise<void> {
    assertCan(actor.role, { member: ["delete"] });
    const { organizationId } = actor;
    await memberRepository.withOrganizationLocked(organizationId, async (tx) => {
      const member = await memberRepository.find(tx, organizationId, id);
      if (!member) throw notFound("Member");
      assertMayTouchOwner(actor, member.role);
      if (
        member.role === "owner" &&
        (await memberRepository.countOwners(tx, organizationId)) <= 1
      ) {
        throw lastOwner();
      }
      if (member.userId === actor.userId) throw forbidden("You cannot remove yourself");
      await memberRepository.remove(tx, organizationId, member);
    });
  },
};
