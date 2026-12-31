import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const STATUSES = ["pending", "approved", "rejected", "suspended"];

export const adminRoutes = Router();
adminRoutes.use(requireAuth, requireRole("admin"));

adminRoutes.get("/doctors", async (_req, res) => {
  const users = await db.collection("user").find({ role: "operator" }).toArray();
  const profiles = await db.collection("doctors").find().toArray();
  const byUser = new Map(profiles.map((p) => [p.userId, p]));

  res.json(
    users.map((u) => ({
      id: u._id.toString(),
      name: u.name,
      email: u.email,
      status: u.verification,
      profile: byUser.get(u._id.toString()) ?? null,
    })),
  );
});

adminRoutes.patch("/doctors/:id", async (req, res) => {
  const id = String(req.params.id);
  const status = String(req.body?.status);
  if (!ObjectId.isValid(id) || !STATUSES.includes(status)) {
    return void res.status(400).json({ message: "Invalid request" });
  }
  if (status === "approved" && !(await db.collection("doctors").findOne({ userId: id }))) {
    return void res.status(400).json({ message: "This doctor has not submitted a profile yet" });
  }

  const result = await db
    .collection("user")
    .updateOne({ _id: new ObjectId(id), role: "operator" }, { $set: { verification: status } });
  if (!result.matchedCount) return void res.status(404).json({ message: "Doctor not found" });
  res.json({ message: `Doctor ${status}` });
});
