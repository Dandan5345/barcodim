import { Hono } from "hono";
import type { MiddlewareHandler } from "hono";
import type { AppEnvironment } from "./types/env";
import { FirestoreClient } from "./services/firestore";
import { verifyFirebaseIdToken } from "./services/firebaseAuth";
import { AppError, errorResponse } from "./utils/http";
import { driveRoutes } from "./routes/drive";
import { eventRoutes } from "./routes/events";
import { publicRoutes } from "./routes/public";

const app = new Hono<AppEnvironment>();

app.use("*", async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set("requestId", requestId);
  const origin = c.req.header("Origin");
  const allowed = new Set(
    c.env.ALLOWED_ORIGINS.split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  );
  // Hono's wildcard context keeps route input as `any`; errorResponse only reads typed app variables.
  if (origin && !allowed.has(origin))
    return errorResponse(
      // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
      c,
      new AppError(403, "ORIGIN_NOT_ALLOWED", "מקור הבקשה אינו מורשה"),
    );
  if (origin) {
    c.header("Access-Control-Allow-Origin", origin);
    c.header("Vary", "Origin");
  }
  c.header("Access-Control-Allow-Credentials", "true");
  c.header("Access-Control-Allow-Headers", "Authorization, Content-Type");
  c.header("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  c.header("Referrer-Policy", "no-referrer");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (c.req.method === "OPTIONS") return c.body(null, 204);
  c.set("firestore", new FirestoreClient(c.env));
  await next();
});

const requireAuth: MiddlewareHandler<AppEnvironment> = async (c, next) => {
  const header = c.req.header("Authorization");
  if (!header?.startsWith("Bearer "))
    throw new AppError(401, "AUTH_REQUIRED", "נדרשת התחברות");
  const projectId = c.env.FIREBASE_PROJECT_ID;
  if (!projectId || projectId === "replace-me")
    throw new AppError(503, "FIREBASE_NOT_CONFIGURED", "Firebase טרם הוגדר");
  c.set("authUser", await verifyFirebaseIdToken(header.slice(7), projectId));
  await next();
};

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: "event-memories-api",
    environment: c.env.ENVIRONMENT,
  }),
);

app.use("/api/me", requireAuth);
app.post("/api/me", async (c) => {
  const user = c.get("authUser");
  const existing = await c
    .get("firestore")
    .get<{ createdAt: string; driveConnected?: boolean }>(`users/${user.uid}`);
  const now = new Date().toISOString();
  await c.get("firestore").upsert(`users/${user.uid}`, {
    uid: user.uid,
    email: user.email,
    displayName: user.name,
    photoURL: user.picture,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
    driveConnected: existing?.driveConnected ?? false,
  });
  return c.json({ user });
});

app.use("/api/drive/*", async (c, next) => {
  if (c.req.path.endsWith("/connect/callback")) return next();
  // Hono's wildcard route widens the context input even though bindings and variables stay typed.
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  return requireAuth(c, next);
});
app.use("/api/events", requireAuth);
app.use("/api/events/*", requireAuth);

app.route("/api/drive", driveRoutes);
app.route("/api/events", eventRoutes);
app.route("/api/public", publicRoutes);

app.notFound((c) =>
  c.json(
    {
      error: {
        code: "NOT_FOUND",
        message: "הנתיב לא נמצא",
        requestId: c.get("requestId"),
      },
    },
    404,
  ),
);
app.onError((error, c) => errorResponse(c, error));

export default app;
