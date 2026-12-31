import { Router } from "express";
import type { Filter, Document } from "mongodb";
import { db } from "../config/db.js";

export const specialistRoutes = Router();

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

specialistRoutes.get("/", async (req, res) => {
  const text = (key: string) => String(req.query[key] ?? "").trim();
  const match = (value: string) => ({ $regex: escapeRegex(value), $options: "i" });

  // Only admin-approved doctors are public
  const approved = await db
    .collection("user")
    .find({ role: "operator", verification: "approved" }, { projection: { _id: 1 } })
    .toArray();

  const filter: Filter<Document> = { userId: { $in: approved.map((u) => u._id.toString()) } };

  const q = text("q");
  if (q) filter.$or = ["name", "department", "location", "clinic"].map((key) => ({ [key]: match(q) }));
  if (text("department")) filter.department = text("department");
  if (text("location")) filter.location = match(text("location"));

  const minFee = Number(text("minFee"));
  const maxFee = Number(text("maxFee"));
  if (minFee > 0 || maxFee > 0) {
    filter.fee = { ...(minFee > 0 && { $gte: minFee }), ...(maxFee > 0 && { $lte: maxFee }) };
  }

  const page = Math.max(1, Math.floor(Number(text("page"))) || 1);
  const limit = 9;
  const sort: Record<string, 1 | -1> =
    text("sort") === "fee_desc" ? { fee: -1, _id: 1 } : text("sort") === "fee_asc" ? { fee: 1, _id: 1 } : { name: 1, _id: 1 };

  const doctors = db.collection("doctors");
  const [items, total] = await Promise.all([
    doctors
      .find(filter, { projection: { licenseUrl: 0 } })
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    doctors.countDocuments(filter),
  ]);

  res.json({ items, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});
