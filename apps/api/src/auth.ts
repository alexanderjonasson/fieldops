import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { organization } from "better-auth/plugins";
import { prisma } from "./db/client";
import { env } from "./lib/env";
import { trustedOrigins } from "./lib/origins";
import { ac, roles } from "./modules/auth/permissions";

export const auth = betterAuth({
  // Over https (production) Better Auth sets Secure cookies automatically.
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  // Through the Vite dev proxy the browser's Origin is the web app, not the API.
  trustedOrigins,
  plugins: [organization({ ac, roles })],
  databaseHooks: {
    session: {
      create: {
        // Every sign-in lands in the user's first organization, so req.actor always has one.
        before: async (session) => {
          const membership = await prisma.member.findFirst({
            where: { userId: session.userId },
            orderBy: { createdAt: "asc" },
            select: { organizationId: true },
          });
          return { data: { ...session, activeOrganizationId: membership?.organizationId ?? null } };
        },
      },
    },
  },
});
