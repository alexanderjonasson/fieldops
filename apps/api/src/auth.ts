import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { organization } from "better-auth/plugins";
import { prisma } from "./db/client";

// baseURL and secret come from BETTER_AUTH_URL and BETTER_AUTH_SECRET.
export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: { enabled: true },
  // Through the Vite dev proxy the browser's Origin is the web app, not the API.
  trustedOrigins: [process.env.WEB_ORIGIN ?? "http://localhost:5173"],
  // Roles and access control are configured in FO-011.
  plugins: [organization()],
});
