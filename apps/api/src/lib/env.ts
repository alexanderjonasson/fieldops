import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  /** Runtime connection. On Neon: the pooled connection string. */
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "must be at least 32 characters"),
  /** Public URL where /api/auth is reached. In production: the Vercel URL, not Render's. */
  BETTER_AUTH_URL: z.url(),
  /** Origin of the web app, trusted for auth requests. */
  WEB_ORIGIN: z.url(),
  /**
   * Proxies in front of the API that add an X-Forwarded-For entry. req.ip, and with it every
   * rate limit, takes the address that many hops in from the connection. Production: 4
   * (Vercel, Cloudflare and Render's own two, docs/DEPLOY.md). Locally 0: the connection is the client.
   */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
  /** Pino log level. Default: info, or silent under tests. */
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional(),
});

export type Env = z.infer<typeof envSchema>;

/** Names the invalid variables (never their values) and refuses to start. */
export const parseEnv = (source: NodeJS.ProcessEnv): Env => {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;
  const problems = result.error.issues.map(
    (issue) => `  ${issue.path.join(".")}: ${issue.message}`,
  );
  throw new Error(`Invalid environment variables:\n${problems.join("\n")}\nSee .env.example.`);
};

export const env = parseEnv(process.env);
