import { roleSchema, type Member, type MemberListQuery, type Paginated } from "@fieldops/shared";
import type { Actor } from "../../middleware/authenticate";
import { assertCan } from "../auth/permissions";
import { memberRepository } from "./repository";

export const memberService = {
  async list(actor: Actor, query: MemberListQuery): Promise<Paginated<Member>> {
    // shortcut: only staff who assign work orders may list members, FO-036 adds a members permission
    assertCan(actor.role, { workOrder: ["assign"] });
    const { page, pageSize, role } = query;
    const { items, total } = await memberRepository.list(actor.organizationId, {
      role,
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return {
      items: items.map((member) => ({
        id: member.id,
        userId: member.userId,
        name: member.user.name,
        email: member.user.email,
        role: roleSchema.parse(member.role),
        // shortcut: no CustomerAccess table yet, replaced in FO-036
        customer: null,
      })),
      page,
      pageSize,
      total,
    };
  },
};
