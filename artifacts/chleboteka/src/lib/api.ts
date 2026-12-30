export type SectionKey =
  | "hero"
  | "about"
  | "bakery"
  | "wine"
  | "lunch"
  | "evening"
  | "gallery"
  | "holidayHours"
  | "careers"
  | "contact";

export type SiteSection = Record<SectionKey, boolean>;

export type LanguageCode = "sk" | "en" | "de" | "uk";
export type EditableLanguage = Exclude<LanguageCode, "sk">;

export interface Notice {
  id: string;
  text: string;
  active: boolean;
}

export interface LocalizedItemText {
  [field: string]: string;
}

export interface LanguageTranslation {
  fields: Record<string, string>;
  ui: Record<string, string>;
  notices: Record<string, LocalizedItemText>;
  popups: Record<string, LocalizedItemText>;
  offerings: Record<string, LocalizedItemText>;
  menuItems: Record<string, LocalizedItemText>;
  gallery: Record<string, LocalizedItemText>;
  jobs: Record<string, LocalizedItemText>;
}

export interface Popup {
  id: string;
  title: string;
  body: string;
  imageUrl: string;
  buttonLabel: string;
  buttonUrl: string;
  active: boolean;
  showOnEveryPage: boolean;
  durationSeconds: number;
}

export interface Offering {
  id: string;
  title: string;
  description: string;
  imageUrl: string;
  category: "bakery" | "wine" | "lunch" | "evening";
  active: boolean;
}

export interface MenuItem {
  id: string;
  title: string;
  description: string;
  price: string;
  category: string;
  active: boolean;
}

export interface GalleryItem {
  id: string;
  imageUrl: string;
  caption: string;
  active: boolean;
}

export interface JobOffer {
  id: string;
  title: string;
  employmentType: string;
  location: string;
  salary: string;
  description: string;
  requirements: string;
  contactEmail: string;
  active: boolean;
}

export interface ContactDetails {
  address: string;
  phone: string;
  email: string;
  latitude: number | null;
  longitude: number | null;
  mapZoom: number;
  mapUrl: string;
}

export interface CookieNoticeSettings {
  enabled: boolean;
  bannerText: string;
  acceptLabel: string;
  declineLabel: string;
  privacyLinkLabel: string;
  privacyTitle: string;
  privacyBody: string;
}

export interface HolidayHoursSection {
  title: string;
  text: string;
  imageUrl: string;
}

export interface SiteContent {
  siteName: string;
  tagline: string;
  logoUrl: string;
  heroImageUrl: string;
  heroTitle: string;
  heroDescription: string;
  aboutTitle: string;
  aboutText: string;
  sections: SiteSection;
  enabledLanguages: EditableLanguage[];
  translations: Record<EditableLanguage, LanguageTranslation>;
  notices: Notice[];
  popups: Popup[];
  offerings: Offering[];
  menuItems: MenuItem[];
  gallery: GalleryItem[];
  jobs: JobOffer[];
  contact: ContactDetails;
  openingHours: Record<string, string>;
  seoTitle: string;
  seoDescription: string;
  instagramUrl: string;
  facebookUrl: string;
  cookieNotice: CookieNoticeSettings;
  holidayHours: HolidayHoursSection;
  uiTexts: Record<string, string>;
  offeringsSeededV2?: boolean;
}

export interface AdminSession {
  authenticated: boolean;
  setupRequired: boolean;
  username: string | null;
  mustChangePassword: boolean;
  csrfToken: string;
}

export interface UploadResult {
  url: string;
}

const API_BASE = "/cms-api";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const NETWORK_ERROR_MESSAGE =
  "Nepodarilo sa spojiť so serverom (výpadok spojenia alebo príliš veľký súbor). Vaše zmeny zostali v prehliadači — skúste to o chvíľu znova alebo obnovte stránku.";

async function doFetch(url: string, options: RequestInit): Promise<Response> {
  try {
    return await fetch(url, options);
  } catch {
    await new Promise((resolve) => window.setTimeout(resolve, 400));
    try {
      return await fetch(url, options);
    } catch {
      throw new ApiError(NETWORK_ERROR_MESSAGE, 0);
    }
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  csrfToken?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (csrfToken) headers.set("X-CSRF-Token", csrfToken);

  const response = await doFetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    credentials: "include",
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(
      payload?.error ?? "Požiadavku sa nepodarilo dokončiť.",
      response.status,
    );
  }
  return payload as T;
}

async function optimizeImageForUpload(file: File): Promise<File> {
  const isCompressible = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
  if (!isCompressible || typeof document === "undefined" || typeof createImageBitmap === "undefined") {
    return file;
  }
  const shouldAttempt = file.size > 1.2 * 1024 * 1024;
  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const maxEdge = 1920;
    const longest = Math.max(bitmap.width, bitmap.height);
    if (!shouldAttempt && longest <= maxEdge) {
      return file;
    }
    const scale = longest > maxEdge ? maxEdge / longest : 1;
    const targetWidth = Math.max(1, Math.round(bitmap.width * scale));
    const targetHeight = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);

    const outputType = file.type === "image/png" ? "image/webp" : file.type === "image/webp" ? "image/webp" : "image/jpeg";
    const quality = outputType === "image/jpeg" ? 0.86 : 0.88;
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputType, quality),
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }
    const ext = outputType === "image/webp" ? "webp" : "jpg";
    const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
    return new File([blob], `${baseName}.${ext}`, { type: outputType });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

export const getPublicSite = () => request<SiteContent>("/site");

export const getAdminSession = () => request<AdminSession>("/admin/session");

export const loginAdmin = (
  password: string,
  csrfToken: string,
) =>
  request<AdminSession>(
    "/admin/login",
    {
      method: "POST",
      body: JSON.stringify({ password }),
    },
    csrfToken,
  );

export const logoutAdmin = (csrfToken: string) =>
  request<{ success: boolean }>(
    "/admin/logout",
    { method: "POST" },
    csrfToken,
  );

export const getAdminSite = () => request<SiteContent>("/admin/site");

export const saveAdminSite = async (content: SiteContent, csrfToken: string) => {
  const body = JSON.stringify(content);
  try {
    return await request<SiteContent>(
      "/admin/site",
      {
        method: "PUT",
        body,
      },
      csrfToken,
    );
  } catch (error) {
    if (error instanceof ApiError && (error.status === 0 || error.status === 405)) {
      return request<SiteContent>(
        "/admin/site",
        {
          method: "POST",
          body,
        },
        csrfToken,
      );
    }
    throw error;
  }
};

export const changeAdminPassword = (
  currentPassword: string,
  newPassword: string,
  csrfToken: string,
) =>
  request<{ success: boolean }>(
    "/admin/password",
    {
      method: "PUT",
      body: JSON.stringify({ currentPassword, newPassword }),
    },
    csrfToken,
  );

export const uploadAdminImage = async (
  file: File,
  csrfToken: string,
  previousUrl?: string,
) => {
  const prepared = await optimizeImageForUpload(file);
  const form = new FormData();
  form.append("image", prepared);
  if (previousUrl) {
    form.append("previousUrl", previousUrl);
  }
  return request<UploadResult>(
    "/admin/upload",
    { method: "POST", body: form },
    csrfToken,
  );
};
