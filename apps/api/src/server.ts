// env is imported first so a bad configuration stops the server before anything else loads.
import { env } from "./lib/env";
import { app } from "./app";

app.listen(env.PORT, () => {
  console.log(`API listening on port ${env.PORT} (${env.NODE_ENV})`);
});
