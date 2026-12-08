import { roleSchema, type Member, type MemberListQuery, type Paginated } from "@fieldops/shared";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { memberRepository } from "./repository";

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
      items: items.map((member) => ({
        id: member.id,
        userId: member.userId,
        name: member.user.name,
        email: member.user.email,
        role: roleSchema.parse(member.role),
        customer: customers.get(member.userId) ?? null,
      })),
      page,
      pageSize,
      total,
    };
  },
};
