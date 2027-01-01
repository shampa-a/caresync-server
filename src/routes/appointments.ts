import { Router } from "express";
import { ObjectId } from "mongodb";
import { db } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { startsAt } from "./slots.js";

const slots = db.collection("slots");
const appointments = db.collection("appointments");

export const appointmentRoutes = Router();
appointmentRoutes.use(requireAuth, requireRole("patient"));

appointmentRoutes.get("/mine", async (req, res) => {
  res.json(await appointments.find({ patientId: req.user!.id }).sort({ date: 1, start: 1 }).toArray());
});

appointmentRoutes.post("/", async (req, res) => {
  const slotId = String(req.body?.slotId);
  if (!ObjectId.isValid(slotId)) return void res.status(400).json({ message: "Invalid slot" });
  const _id = new ObjectId(slotId);

  const found = await slots.findOne({ _id });
  const doctorOk =
    found &&
    startsAt(found.date, found.start) > new Date() &&
    (await db.collection("user").findOne({ _id: new ObjectId(String(found.doctorId)), verification: "approved" }));
  if (!doctorOk) return void res.status(409).json({ message: "This slot is not available" });

  // One atomic update: only one patient can move a slot from open to booked
  const slot = await slots.findOneAndUpdate({ _id, status: "open" }, { $set: { status: "booked" } });
  if (!slot) return void res.status(409).json({ message: "Someone else just booked this slot" });

  try {
    await appointments.insertOne({
      slotId,
      patientId: req.user!.id,
      patientName: req.user!.name,
      doctorId: slot.doctorId,
      doctorName: slot.doctorName,
      date: slot.date,
      start: slot.start,
      end: slot.end,
      mode: slot.mode,
      fee: slot.fee,
      status: "Pending",
      paymentStatus: "Unpaid",
      createdAt: new Date(),
    });
  } catch (error) {
    await slots.updateOne({ _id }, { $set: { status: "open" } });
    throw error;
  }
  res.status(201).json({ message: "Appointment booked" });
});

appointmentRoutes.patch("/:id/cancel", async (req, res) => {
  const id = String(req.params.id);
  if (!ObjectId.isValid(id)) return void res.status(400).json({ message: "Invalid appointment" });

  const appointment = await appointments.findOneAndUpdate(
    { _id: new ObjectId(id), patientId: req.user!.id, status: "Pending" },
    { $set: { status: "Cancelled" } },
  );
  if (!appointment) return void res.status(409).json({ message: "Only pending appointments can be cancelled" });

  await slots.updateOne({ _id: new ObjectId(String(appointment.slotId)) }, { $set: { status: "open" } });
  res.json({ message: "Appointment cancelled" });
});
