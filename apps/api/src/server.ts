import type { AddressInfo } from "node:net";
// env is imported first so a bad configuration stops the server before anything else loads.
import { env } from "./lib/env";
import { app } from "./app";

const server = app.listen(env.PORT, () => {
  // Port read from the socket, not from env: env values are never logged.
  const { port } = server.address() as AddressInfo;
  console.log(`API listening on port ${port}`);
});
