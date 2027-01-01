import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { auth } from "./config/auth.js";
import { env } from "./config/env.js";
import { requireAuth } from "./middleware/auth.js";
import { adminRoutes } from "./routes/admin.js";
import { appointmentRoutes } from "./routes/appointments.js";
import { doctorRoutes } from "./routes/doctors.js";
import { slotRoutes } from "./routes/slots.js";
import { specialistRoutes } from "./routes/specialists.js";

export const app = express();

app.use(cors({ origin: env.clientUrl, credentials: true }));

// Must be mounted before express.json()
app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/api/me", requireAuth, (req, res) => {
  res.json(req.user);
});

app.use("/api/specialists", specialistRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/slots", slotRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use("/api/admin", adminRoutes);

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: "Something went wrong" });
};
app.use(errorHandler);

export default app;
