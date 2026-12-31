import { app } from "./app.js";
import { client } from "./config/db.js";
import { env } from "./config/env.js";

await client.connect();
app.listen(env.port, () => console.log(`CareSync API running on port ${env.port}`));
