import { env } from "./env";

/** Browser origins allowed to call auth endpoints (the web app, also through the Vite proxy). */
export const trustedOrigins = [env.WEB_ORIGIN];
