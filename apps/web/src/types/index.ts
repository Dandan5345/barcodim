export type EventType =
  "wedding" | "birthday" | "bar_mitzvah" | "business" | "other";
export type EventStatus = "draft" | "active" | "closed" | "archived";

export interface EventView {
  id: string;
  ownerId?: string;
  title: string;
  coupleNames?: string;
  eventType: EventType;
  slug: string;
  eventDate: string | null;
  createdAt?: string;
  updatedAt?: string;
  uploadEnabled: boolean;
  galleryEnabled: boolean;
  moderationEnabled?: boolean;
  allowMultipleUpload: boolean;
  allowGuestCaptions: boolean;
  allowGuestNames: boolean;
  allowDownloads: boolean;
  maxFileSizeMb: number;
  maxFilesPerUpload: number;
  status: EventStatus;
  photoCount: number;
  approvedPhotoCount?: number;
  hasBackgroundImage?: boolean;
  confirmBeforeUpload?: boolean;
  theme: EventTheme;
  publicUrl?: string;
  driveFolderUrl?: string;
}

export interface EventTheme {
  primaryColor?: string | undefined;
  backgroundStyle?: string | undefined;
  fontFamily?: string | undefined;
  layout?: string | undefined;
  palette?: string | undefined;
  accentColor?: string | undefined;
  textColor?: string | undefined;
  surfaceColor?: string | undefined;
}

export interface PhotoView {
  id: string;
  eventId?: string;
  originalFileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt: string;
  guestName: string | null;
  caption: string | null;
  status?: "pending" | "approved" | "rejected";
  visible?: boolean;
  hasThumbnail?: boolean;
  mine?: boolean;
}

export interface ApiError {
  error: { code: string; message: string; requestId?: string };
}
