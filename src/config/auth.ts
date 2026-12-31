import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { jwt } from "better-auth/plugins";
import { client, db } from "./db.js";
import { env } from "./env.js";

const PASSWORD_RULE = /^(?=.*[a-z])(?=.*[A-Z]).{6,}$/;

export const auth = betterAuth({
  baseURL: env.clientUrl,
  secret: env.authSecret,
  trustedOrigins: [env.clientUrl],
  database: mongodbAdapter(db, { client }),

  emailAndPassword: { enabled: true, minPasswordLength: 6 },

  socialProviders:
    env.googleClientId && env.googleClientSecret
      ? { google: { clientId: env.googleClientId, clientSecret: env.googleClientSecret } }
      : {},

  user: {
    additionalFields: {
      role: { type: "string", required: false, defaultValue: "patient", input: true },
      verification: { type: "string", required: false, input: false },
    },
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const password =
        ctx.path === "/sign-up/email"
          ? ctx.body?.password
          : ctx.path === "/reset-password" || ctx.path === "/change-password"
            ? ctx.body?.newPassword
            : undefined;

      if (password !== undefined && !PASSWORD_RULE.test(password)) {
        throw new APIError("BAD_REQUEST", {
          message: "Password needs 6+ characters with an uppercase and a lowercase letter.",
        });
      }

      // Users must never change their own role
      if (ctx.path === "/update-user" && ctx.body?.role !== undefined) {
        throw new APIError("FORBIDDEN", { message: "Role cannot be changed." });
      }
    }),
  },

  databaseHooks: {
    user: {
      create: {
        before: async (user) => {
          // Only patient or operator can be chosen at sign-up, never admin
          const role = user.role === "operator" ? "operator" : "patient";
          return {
            data: { ...user, role, verification: role === "operator" ? "pending" : "approved" },
          };
        },
      },
    },
  },

  plugins: [jwt({ jwt: { expirationTime: "15m" } })],
});
