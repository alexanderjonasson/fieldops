import { z } from "zod";

/** POST /api/v1/sign-up: creates the user, an organization and makes the user its owner. */
export const signUpInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.email(),
  password: z.string().min(8, "At least 8 characters").max(128),
  organizationName: z.string().trim().min(1, "Organization name is required").max(100),
});
export type SignUpInput = z.infer<typeof signUpInputSchema>;
