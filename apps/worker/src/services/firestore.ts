import type { Bindings } from "../types/env";
import { AppError } from "../utils/http";
import {
  bytesToBase64Url,
  pemToArrayBuffer,
  toArrayBuffer,
  utf8,
} from "../utils/encoding";

type FirestoreValue =
  | { nullValue: null }
  | { stringValue: string }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

interface FirestoreDocument {
  name: string;
  fields?: Record<string, FirestoreValue>;
}

const FIRESTORE_SCOPE = "https://www.googleapis.com/auth/datastore";

function toValue(value: unknown): FirestoreValue {
  if (value === null) return { nullValue: null };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value))
    return { arrayValue: { values: value.map(toValue) } };
  if (typeof value === "object")
    return { mapValue: { fields: toFields(value as Record<string, unknown>) } };
  throw new Error(`Unsupported Firestore value: ${typeof value}`);
}

function toFields(
  data: Record<string, unknown>,
): Record<string, FirestoreValue> {
  return Object.fromEntries(
    Object.entries(data)
      .filter((entry) => entry[1] !== undefined)
      .map(([key, value]) => {
        if (
          (key.endsWith("At") || key === "eventDate") &&
          typeof value === "string" &&
          !Number.isNaN(Date.parse(value))
        ) {
          return [
            key,
            {
              timestampValue: new Date(value).toISOString(),
            } satisfies FirestoreValue,
          ];
        }
        return [key, toValue(value)];
      }),
  );
}

function fromValue(value: FirestoreValue): unknown {
  if ("nullValue" in value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value)
    return (value.arrayValue.values ?? []).map(fromValue);
  return Object.fromEntries(
    Object.entries(value.mapValue.fields ?? {}).map(([key, nested]) => [
      key,
      fromValue(nested),
    ]),
  );
}

function fromDocument<T>(document: FirestoreDocument): T {
  return Object.fromEntries(
    Object.entries(document.fields ?? {}).map(([key, value]) => [
      key,
      fromValue(value),
    ]),
  ) as T;
}

async function serviceAccountToken(env: Bindings): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = bytesToBase64Url(
    utf8(JSON.stringify({ alg: "RS256", typ: "JWT" })),
  );
  const payload = bytesToBase64Url(
    utf8(
      JSON.stringify({
        iss: env.FIREBASE_SERVICE_ACCOUNT_CLIENT_EMAIL,
        scope: FIRESTORE_SCOPE,
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      }),
    ),
  );
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(env.FIREBASE_SERVICE_ACCOUNT_PRIVATE_KEY),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    toArrayBuffer(utf8(`${header}.${payload}`)),
  );
  const assertion = `${header}.${payload}.${bytesToBase64Url(new Uint8Array(signature))}`;
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion,
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body,
  });
  if (!response.ok)
    throw new AppError(
      502,
      "FIREBASE_SERVICE_UNAVAILABLE",
      "לא ניתן להתחבר למסד הנתונים",
    );
  const result = (await response.json()) as { access_token?: string };
  if (!result.access_token)
    throw new AppError(
      502,
      "FIREBASE_SERVICE_UNAVAILABLE",
      "לא התקבל אסימון שירות",
    );
  return result.access_token;
}

export class FirestoreClient {
  private tokenPromise: Promise<string> | undefined;
  private readonly baseUrl: string;
  private readonly documentNameBase: string;

  constructor(private readonly env: Bindings) {
    this.baseUrl = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
    this.documentNameBase = `projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents`;
  }

  private token(): Promise<string> {
    this.tokenPromise ??= serviceAccountToken(this.env);
    return this.tokenPromise;
  }

  private async request(
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const token = await this.token();
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (init.body) headers.set("Content-Type", "application/json");
    return fetch(`${this.baseUrl}${path}`, { ...init, headers });
  }

  async get<T>(path: string): Promise<T | null> {
    const response = await this.request(`/${path}`);
    if (response.status === 404) return null;
    if (!response.ok)
      throw new AppError(502, "FIRESTORE_READ_FAILED", "קריאת הנתונים נכשלה");
    return fromDocument<T>((await response.json()) as FirestoreDocument);
  }

  async set(path: string, data: Record<string, unknown>): Promise<void> {
    const segments = path.split("/");
    const documentId = segments.pop();
    const collectionPath = segments.join("/");
    const response = await this.request(
      `/${collectionPath}?documentId=${encodeURIComponent(documentId ?? "")}`,
      {
        method: "POST",
        body: JSON.stringify({ fields: toFields(data) }),
      },
    );
    if (!response.ok)
      throw new AppError(502, "FIRESTORE_WRITE_FAILED", "שמירת הנתונים נכשלה");
  }

  async upsert(
    path: string,
    data: Record<string, unknown>,
    fields?: string[],
  ): Promise<void> {
    const mask = fields
      ?.map((field) => `updateMask.fieldPaths=${encodeURIComponent(field)}`)
      .join("&");
    const response = await this.request(`/${path}${mask ? `?${mask}` : ""}`, {
      method: "PATCH",
      body: JSON.stringify({ fields: toFields(data) }),
    });
    if (!response.ok)
      throw new AppError(502, "FIRESTORE_WRITE_FAILED", "שמירת הנתונים נכשלה");
  }

  async delete(path: string): Promise<void> {
    const response = await this.request(`/${path}`, { method: "DELETE" });
    if (!response.ok && response.status !== 404)
      throw new AppError(502, "FIRESTORE_DELETE_FAILED", "מחיקת הנתונים נכשלה");
  }

  async queryRoot<T>(
    collectionId: string,
    field: string,
    value: unknown,
    limit = 100,
  ): Promise<T[]> {
    const response = await this.request(":runQuery", {
      method: "POST",
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId }],
          where: {
            fieldFilter: {
              field: { fieldPath: field },
              op: "EQUAL",
              value: toValue(value),
            },
          },
          limit,
        },
      }),
    });
    if (!response.ok)
      throw new AppError(502, "FIRESTORE_QUERY_FAILED", "שאילתת הנתונים נכשלה");
    const rows = (await response.json()) as { document?: FirestoreDocument }[];
    return rows.flatMap((row) =>
      row.document ? [fromDocument<T>(row.document)] : [],
    );
  }

  async list<T>(
    collectionPath: string,
    pageSize = 100,
    orderBy?: string,
  ): Promise<T[]> {
    const params = new URLSearchParams({ pageSize: String(pageSize) });
    if (orderBy) params.set("orderBy", orderBy);
    const response = await this.request(
      `/${collectionPath}?${params.toString()}`,
    );
    if (!response.ok)
      throw new AppError(502, "FIRESTORE_QUERY_FAILED", "שאילתת הנתונים נכשלה");
    const result = (await response.json()) as {
      documents?: FirestoreDocument[];
    };
    return (result.documents ?? []).map(fromDocument<T>);
  }

  async recordUpload(
    eventId: string,
    photoId: string,
    photo: Record<string, unknown>,
    approved: boolean,
  ): Promise<void> {
    await this.commit([
      {
        update: {
          name: `${this.documentNameBase}/events/${eventId}/photos/${photoId}`,
          fields: toFields(photo),
        },
        currentDocument: { exists: false },
      },
      {
        transform: {
          document: `${this.documentNameBase}/events/${eventId}`,
          fieldTransforms: [
            { fieldPath: "photoCount", increment: { integerValue: "1" } },
            ...(approved
              ? [
                  {
                    fieldPath: "approvedPhotoCount",
                    increment: { integerValue: "1" },
                  },
                ]
              : []),
          ],
        },
      },
    ]);
  }

  async deletePhoto(
    eventId: string,
    photoId: string,
    approved: boolean,
  ): Promise<void> {
    await this.commit([
      {
        delete: `${this.documentNameBase}/events/${eventId}/photos/${photoId}`,
      },
      {
        transform: {
          document: `${this.documentNameBase}/events/${eventId}`,
          fieldTransforms: [
            { fieldPath: "photoCount", increment: { integerValue: "-1" } },
            ...(approved
              ? [
                  {
                    fieldPath: "approvedPhotoCount",
                    increment: { integerValue: "-1" },
                  },
                ]
              : []),
          ],
        },
      },
    ]);
  }

  async adjustApprovedCount(eventId: string, delta: 1 | -1): Promise<void> {
    await this.commit([
      {
        transform: {
          document: `${this.documentNameBase}/events/${eventId}`,
          fieldTransforms: [
            {
              fieldPath: "approvedPhotoCount",
              increment: { integerValue: String(delta) },
            },
          ],
        },
      },
    ]);
  }

  private async commit(writes: unknown[]): Promise<void> {
    const token = await this.token();
    const response = await fetch(
      `https://firestore.googleapis.com/v1/projects/${this.env.FIREBASE_PROJECT_ID}/databases/(default)/documents:commit`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ writes }),
      },
    );
    if (!response.ok)
      throw new AppError(502, "FIRESTORE_COMMIT_FAILED", "שמירת הנתונים נכשלה");
  }
}
