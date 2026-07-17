import { z } from "zod";
import { FREE_LIMITS } from "../types/models";

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const backgroundStyle = z.enum(["glass", "soft", "classic"]);
const themeId = z.string().regex(/^[a-z0-9-]{1,40}$/);

export const createEventSchema = z.object({
  title: z.string().trim().min(2).max(100),
  coupleNames: z.string().trim().max(120).optional(),
  eventType: z.enum([
    "wedding",
    "birthday",
    "bar_mitzvah",
    "business",
    "other",
  ]),
  eventDate: z.string().date().nullable().default(null),
  moderationEnabled: z.boolean().default(false),
  allowGuestCaptions: z.boolean().default(true),
  allowGuestNames: z.boolean().default(true),
  allowMultipleUpload: z.boolean().default(true),
  allowDownloads: z.boolean().default(false),
  maxFileSizeMb: z
    .number()
    .int()
    .min(1)
    .max(FREE_LIMITS.maxFileSizeMb)
    .default(FREE_LIMITS.maxFileSizeMb),
  maxFilesPerUpload: z
    .number()
    .int()
    .min(1)
    .max(FREE_LIMITS.maxFilesPerUpload)
    .default(FREE_LIMITS.maxFilesPerUpload),
  primaryColor: color.optional(),
  backgroundStyle: backgroundStyle.optional(),
  layout: themeId.optional(),
  palette: themeId.optional(),
  accentColor: color.optional(),
  textColor: color.optional(),
  surfaceColor: color.optional(),
  confirmBeforeUpload: z.boolean().default(false),
  legalConsent: z.literal(true),
});

/** Hex color, or null to clear a previously saved custom color. */
const colorOrClear = color.nullable();

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(2).max(100),
    coupleNames: z.string().trim().max(120),
    eventDate: z.string().date().nullable(),
    uploadEnabled: z.boolean(),
    galleryEnabled: z.boolean(),
    moderationEnabled: z.boolean(),
    allowGuestCaptions: z.boolean(),
    allowGuestNames: z.boolean(),
    allowMultipleUpload: z.boolean(),
    allowDownloads: z.boolean(),
    maxFileSizeMb: z.number().int().min(1).max(FREE_LIMITS.maxFileSizeMb),
    maxFilesPerUpload: z
      .number()
      .int()
      .min(1)
      .max(FREE_LIMITS.maxFilesPerUpload),
    primaryColor: colorOrClear,
    backgroundStyle,
    layout: themeId,
    palette: themeId,
    accentColor: colorOrClear,
    textColor: colorOrClear,
    surfaceColor: colorOrClear,
    confirmBeforeUpload: z.boolean(),
  })
  .partial()
  .refine((value) => Object.keys(value).length > 0, "No fields supplied");

export const updatePhotoSchema = z.object({ visible: z.boolean() });
