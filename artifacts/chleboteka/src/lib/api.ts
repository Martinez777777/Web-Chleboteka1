export type SectionKey =
  | "hero"
  | "about"
  | "bakery"
  | "wine"
  | "lunch"
  | "evening"
  | "gallery"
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

export interface ContactDetails {
  address: string;
  phone: string;
  email: string;
  latitude: number | null;
  longitude: number | null;
  mapZoom: number;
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
  contact: ContactDetails;
  openingHours: Record<string, string>;
  seoTitle: string;
  seoDescription: string;
  instagramUrl: string;
  facebookUrl: string;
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

  const response = await fetch(`${API_BASE}${path}`, {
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

export const saveAdminSite = (content: SiteContent, csrfToken: string) =>
  request<SiteContent>(
    "/admin/site",
    {
      method: "PUT",
      body: JSON.stringify(content),
    },
    csrfToken,
  );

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

export const uploadAdminImage = (file: File, csrfToken: string) => {
  const form = new FormData();
  form.append("image", file);
  return request<UploadResult>(
    "/admin/upload",
    { method: "POST", body: form },
    csrfToken,
  );
};
