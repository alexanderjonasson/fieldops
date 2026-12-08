import { z } from "zod";
import { roleSchema } from "./me";

// POST /api/v1/demo: no body. Creates a demo organization with sample data, signs the visitor in
// as its dispatcher and answers MeResponse.

/** The roles a demo visitor can view the app as. */
export const demoRoleSchema = roleSchema.extract(["dispatcher", "technician", "customer"]);
export type DemoRole = z.infer<typeof demoRoleSchema>;

/**
 * POST /api/v1/demo/switch: signs in as the demo organization's user with this role and answers
 * MeResponse. 404 when the session is not in a demo organization.
 */
export const demoSwitchInputSchema = z.object({ role: demoRoleSchema });
export type DemoSwitchInput = z.infer<typeof demoSwitchInputSchema>;
