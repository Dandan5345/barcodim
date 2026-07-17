export const FREE_LIMITS = {
  eventsPerUser: 3,
  maxPhotosPerEvent: 2_000,
  maxFileSizeMb: 25,
  maxFilesPerUpload: 10,
  maxEventActiveDays: 30,
} as const;

export type EventType =
  "wedding" | "birthday" | "bar_mitzvah" | "business" | "other";
export type EventStatus = "draft" | "active" | "closed" | "archived";
export type PhotoStatus = "pending" | "approved" | "rejected";

export interface EventRecord {
  id: string;
  ownerId: string;
  title: string;
  coupleNames?: string;
  eventType: EventType;
  slug: string;
  publicTokenHash: string;
  eventDate: string | null;
  createdAt: string;
  updatedAt: string;
  driveFolderId: string;
  originalsFolderId: string;
  thumbnailsFolderId: string;
  coverImageDriveFileId: string | null;
  uploadEnabled: boolean;
  galleryEnabled: boolean;
  moderationEnabled: boolean;
  allowMultipleUpload: boolean;
  allowGuestCaptions: boolean;
  allowGuestNames: boolean;
  allowDownloads: boolean;
  maxFileSizeMb: number;
  maxFilesPerUpload: number;
  status: EventStatus;
  photoCount: number;
  approvedPhotoCount: number;
  confirmBeforeUpload?: boolean;
  theme: EventTheme;
}

export interface EventTheme {
  primaryColor?: string;
  backgroundStyle?: string;
  fontFamily?: string;
  layout?: string;
  palette?: string;
  accentColor?: string;
  textColor?: string;
  surfaceColor?: string;
}

export interface PhotoRecord {
  id: string;
  eventId: string;
  driveFileId: string;
  thumbnailDriveFileId: string | null;
  originalFileName: string;
  storedFileName: string;
  mimeType: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  uploadedAt: string;
  uploadedByOwner: boolean;
  guestName: string | null;
  caption: string | null;
  status: PhotoStatus;
  visible: boolean;
  uploadFingerprint: string | null;
  uploaderDeviceHash?: string | null;
}

export interface GoogleConnection {
  encryptedRefreshToken: string;
  encryptionIv: string;
  scopes: string[];
  googleAccountEmail?: string;
  rootFolderId?: string;
  connectedAt: string;
  updatedAt: string;
}

export interface AuthUser {
  uid: string;
  email: string | null;
  name: string | null;
  picture: string | null;
}
