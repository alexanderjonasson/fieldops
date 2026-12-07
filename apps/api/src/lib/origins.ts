/** Browser origins allowed to call auth endpoints (the web app, also through the Vite proxy). */
export const trustedOrigins = [process.env.WEB_ORIGIN ?? "http://localhost:5173"];
