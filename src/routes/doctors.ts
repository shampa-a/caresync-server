import { Router } from "express";
import { db } from "../config/db.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const DEPARTMENTS = ["Cardiology", "Neurology", "Pediatrics", "Dermatology", "Orthopedics", "General Medicine"];
const doctors = db.collection("doctors");

export const doctorRoutes = Router();
doctorRoutes.use(requireAuth, requireRole("operator"));

doctorRoutes.get("/me", async (req, res) => {
  res.json({ profile: await doctors.findOne({ userId: req.user!.id }) });
});

doctorRoutes.put("/me", async (req, res) => {
  const body = req.body ?? {};
  const text = (key: string) => String(body[key] ?? "").trim();
  const fee = Number(body.fee);
  const profile = {
    department: text("department"),
    qualification: text("qualification"),
    registrationNo: text("registrationNo"),
    clinic: text("clinic"),
    location: text("location"),
    licenseUrl: text("licenseUrl"),
    fee,
  };

  const missing = Object.values(profile).some((value) => value === "");
  if (missing || !DEPARTMENTS.includes(profile.department) || !(fee > 0) || !/^https?:\/\//.test(profile.licenseUrl)) {
    return void res.status(400).json({ message: "Fill every field with a valid value" });
  }

  await doctors.updateOne(
    { userId: req.user!.id },
    { $set: { ...profile, name: req.user!.name, updatedAt: new Date() } },
    { upsert: true },
  );
  res.json({ message: "Profile saved" });
});
