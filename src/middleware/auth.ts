import type { RequestHandler } from "express";
import { createLocalJWKSet, jwtVerify } from "jose";
import { ObjectId } from "mongodb";
import { auth } from "../config/auth.js";
import { db } from "../config/db.js";
import { env } from "../config/env.js";

export type Role = "patient" | "operator" | "admin";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  verification: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return void res.status(401).json({ message: "Login required" });

  let userId: string;
  try {
    const jwks = createLocalJWKSet(await auth.api.getJwks());
    const { payload } = await jwtVerify(token, jwks, {
      issuer: env.clientUrl,
      audience: env.clientUrl,
    });
    userId = payload.sub!;
  } catch {
    return void res.status(401).json({ message: "Invalid or expired token" });
  }

  // Read fresh from the database so role and suspension changes apply at once
  const user = await db.collection("user").findOne({ _id: new ObjectId(userId) });
  if (!user) return void res.status(401).json({ message: "Account not found" });
  if (user.verification === "suspended") {
    return void res.status(403).json({ message: "Account suspended" });
  }

  req.user = {
    id: userId,
    name: user.name,
    email: user.email,
    role: user.role,
    verification: user.verification,
  };
  next();
};

export const requireRole =
  (...roles: Role[]): RequestHandler =>
  (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return void res.status(403).json({ message: "Access denied" });
    }
    next();
  };
