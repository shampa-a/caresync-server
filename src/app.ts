import { toNodeHandler } from "better-auth/node";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { auth } from "./config/auth.js";
import { env } from "./config/env.js";
import { requireAuth, requireRole } from "./middleware/auth.js";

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

app.get("/api/admin/ping", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ message: "Admin access confirmed" });
});

app.use((_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ message: "Something went wrong" });
};
app.use(errorHandler);

export default app;
export default app;
