import { auth } from "../config/auth.js";
import { client, db } from "../config/db.js";

const email = process.env.ADMIN_EMAIL?.toLowerCase();
const password = process.env.ADMIN_PASSWORD;
if (!email || !password) throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD in .env");

await client.connect();
const users = db.collection("user");

if (!(await users.findOne({ email }))) {
  await auth.api.signUpEmail({ body: { name: "CareSync Admin", email, password } });
}
await users.updateOne({ email }, { $set: { role: "admin", verification: "approved" } });

console.log(`Admin ready: ${email}`);
await client.close();
