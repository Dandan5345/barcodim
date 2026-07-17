import type { Context } from "hono";
import type { AppEnvironment } from "../types/env";

export class AppError extends Error {
  constructor(
    public readonly status:
      400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502 | 503,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function errorResponse(
  c: Context<AppEnvironment>,
  error: unknown,
): Response {
  const requestId = c.get("requestId");
  if (error instanceof AppError) {
    return c.json(
      { error: { code: error.code, message: error.message, requestId } },
      error.status,
    );
  }
  console.error(
    JSON.stringify({ level: "error", requestId, code: "UNEXPECTED_ERROR" }),
  );
  return c.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "אירעה שגיאה לא צפויה",
        requestId,
      },
    },
    500,
  );
}

export function cleanText(value: string, maxLength: number): string {
  return Array.from(value)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join("")
    .trim()
    .slice(0, maxLength);
}
