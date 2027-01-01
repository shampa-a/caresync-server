import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const slots = db.collection("slots");
const operator = [requireAuth, requireRole("operator")];

// Slot times are Bangladesh time
export const startsAt = (date: string, start: string) => new Date(`${date}T${start}:00+06:00`);

export const slotRoutes = Router();

// Public: open future slots of one approved doctor
slotRoutes.get("/doctor/:userId", async (req, res) => {
  const userId = String(req.params.userId);
  const approved =
    ObjectId.isValid(userId) &&
    (await db.collection("user").findOne({ _id: new ObjectId(userId), verification: "approved" }));
  const doctor = approved && (await db.collection("doctors").findOne({ userId }, { projection: { licenseUrl: 0 } }));
  if (!doctor) return void res.status(404).json({ message: "Doctor not found" });

  const open = await slots.find({ doctorId: userId, status: "open" }).sort({ date: 1, start: 1 }).toArray();
  res.json({ doctor, slots: open.filter((s) => startsAt(s.date, s.start) > new Date()) });
});

slotRoutes.get("/mine", ...operator, async (req, res) => {
  res.json(await slots.find({ doctorId: req.user!.id }).sort({ date: 1, start: 1 }).toArray());
});

slotRoutes.post("/", ...operator, async (req, res) => {
  const { date, start, end, mode } = req.body ?? {};
  const fee = Number(req.body?.fee);
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) || !time.test(start) || !time.test(end) || start >= end ||
    !["In-Person", "Online"].includes(mode) || !(fee > 0) || !(startsAt(date, start) > new Date())
  ) {
    return void res.status(400).json({ message: "Enter a future date, a valid time range, mode and fee" });
  }

  const profile = await db.collection("doctors").findOne({ userId: req.user!.id });
  if (req.user!.verification !== "approved" || !profile) {
    return void res.status(403).json({ message: "Your account must be approved first" });
  }

  const overlap = await slots.findOne({ doctorId: req.user!.id, date, start: { $lt: end }, end: { $gt: start } });
  if (overlap) return void res.status(409).json({ message: "This time overlaps another slot" });

  // Doctor identity and clinic come from the session, never from the request body
  await slots.insertOne({
    doctorId: req.user!.id,
    doctorName: req.user!.name,
    clinic: profile.clinic,
    date, start, end, mode, fee,
    status: "open",
  });
  res.status(201).json({ message: "Slot created" });
});

slotRoutes.delete("/:id", ...operator, async (req, res) => {
  const id = String(req.params.id);
  if (!ObjectId.isValid(id)) return void res.status(400).json({ message: "Invalid slot" });
  const result = await slots.deleteOne({ _id: new ObjectId(id), doctorId: req.user!.id, status: "open" });
  if (!result.deletedCount) return void res.status(409).json({ message: "Booked slots cannot be deleted" });
  res.json({ message: "Slot deleted" });
});
