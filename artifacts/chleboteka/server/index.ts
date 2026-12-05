import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import express, { type NextFunction, type Request, type Response } from "express";
import cookieParser from "cookie-parser";
import multer from "multer";
import type {
  EditableLanguage,
  LanguageTranslation,
  LocalizedItemText,
  SiteContent,
} from "../src/lib/api";
import {
  buildRobotsTxt,
  buildSeoMetadata,
  buildSitemapXml,
} from "../src/lib/seo";

const SESSION_COOKIE = "chleboteka_admin";
const IP_HASH_SECRET =
  process.env.SESSION_SECRET || "local-preview-only-secret-change-before-use";
const EDITABLE_LOCALES: EditableLanguage[] = ["en", "de", "uk"];
const SECTION_KEYS = [
  "hero",
  "about",
  "bakery",
  "wine",
  "lunch",
  "evening",
  "gallery",
  "contact",
] as const;

interface SessionData {
  adminId: number | null;
  mustChangePassword: boolean;
  csrfToken: string;
}

interface AdminUser {
  id: number;
  username: string;
  passwordHash: string;
  mustChangePassword: boolean;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, key] = storedHash.split(":");
  if (!salt || !key) return false;
  const keyBuf = Buffer.from(key, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function defaultSiteContent(): SiteContent {
  return {
    siteName: "Chlebotéka",
    tagline: "Chlieb, víno a dobré chvíle.",
    logoUrl: "",
    heroImageUrl: "/images/chleboteka-hero.jpg",
    heroTitle: "Miesto, kde deň vonia čerstvým chlebom.",
    heroDescription:
      "Remeselné pečivo, poctivý obed a pohár vína s ľuďmi, ktorých máte radi.",
    aboutTitle: "Vitajte v Chlebotéke",
    aboutText:
      "Sme miesto pre každodenné malé radosti. Ráno čerstvý chlieb a pečivo, na obed teplé domáce jedlo a večer dobré víno, syry a príjemné posedenie.",
    enabledLanguages: ["en", "de", "uk"],
    translations: {
      en: {
        fields: {
          siteName: "Chlebotéka",
          tagline: "Bread, wine and good moments.",
          heroTitle: "A place where every day smells of fresh bread.",
          heroDescription:
            "Artisan pastries, an honest lunch and a glass of wine with the people you love.",
          aboutTitle: "Welcome to Chlebotéka",
          aboutText:
            "We are a place for everyday little pleasures. Fresh bread and pastries in the morning, a warm homemade lunch, then good wine, cheese and an easy evening together.",
          seoTitle: "Chlebotéka — bread, wine and good moments",
          seoDescription:
            "Fresh pastries, warm lunches, wine and relaxed evenings at Chlebotéka.",
        },
        ui: {},
        notices: {},
        popups: {},
        offerings: {
          "chlieb-pecivo": {
            title: "Bread and pastries",
            description:
              "Fragrant bread, fresh pastries and sweet treats from our bakery.",
          },
          "obedove-menu": {
            title: "Hot lunch menu",
            description: "Something delicious from our kitchen every day.",
          },
          vinoteka: {
            title: "Wine and delicacies",
            description:
              "Selected wines, cheese and ham for a leisurely evening.",
          },
        },
        menuItems: {},
        gallery: {},
      },
      de: {
        fields: {
          siteName: "Chlebotéka",
          tagline: "Brot, Wein und schöne Momente.",
          heroTitle: "Ein Ort, an dem jeder Tag nach frischem Brot duftet.",
          heroDescription:
            "Handwerkliches Gebäck, ein ehrliches Mittagessen und ein Glas Wein mit lieben Menschen.",
          aboutTitle: "Willkommen in der Chlebotéka",
          aboutText:
            "Wir sind ein Ort für die kleinen Freuden des Alltags. Morgens frisches Brot und Gebäck, mittags ein warmes hausgemachtes Essen und abends guter Wein, Käse und ein gemütliches Beisammensein.",
          seoTitle: "Chlebotéka — Brot, Wein und schöne Momente",
          seoDescription:
            "Frisches Gebäck, warme Mittagessen, Wein und entspannte Abende in der Chlebotéka.",
        },
        ui: {},
        notices: {},
        popups: {},
        offerings: {
          "chlieb-pecivo": {
            title: "Brot und Gebäck",
            description:
              "Duftendes Brot, frisches Gebäck und süße Köstlichkeiten aus unserer Bäckerei.",
          },
          "obedove-menu": {
            title: "Warmes Mittagsmenü",
            description: "Jeden Tag etwas Gutes aus unserer Küche.",
          },
          vinoteka: {
            title: "Wein und Delikatessen",
            description:
              "Ausgewählte Weine, Käse und Schinken für einen langen Abend.",
          },
        },
        menuItems: {},
        gallery: {},
      },
      uk: {
        fields: {
          siteName: "Chlebotéka",
          tagline: "Хліб, вино та гарні миті.",
          heroTitle: "Місце, де щодня пахне свіжим хлібом.",
          heroDescription:
            "Реміснича випічка, ситний обід і келих вина поруч із близькими людьми.",
          aboutTitle: "Ласкаво просимо до Chlebotéka",
          aboutText:
            "Ми створили місце для маленьких щоденних радощів. Вранці — свіжий хліб і випічка, на обід — гаряча домашня страва, а ввечері — добре вино, сир і приємне товариство.",
          seoTitle: "Chlebotéka — хліб, вино та гарні миті",
          seoDescription:
            "Свіжа випічка, гарячі обіди, вино та затишні вечори у Chlebotéka.",
        },
        ui: {},
        notices: {},
        popups: {},
        offerings: {
          "chlieb-pecivo": {
            title: "Хліб і випічка",
            description:
              "Ароматний хліб, свіжа випічка та солодощі з нашої пекарні.",
          },
          "obedove-menu": {
            title: "Гаряче обіднє меню",
            description: "Щодня — щось смачне з нашої кухні.",
          },
          vinoteka: {
            title: "Вино та делікатеси",
            description:
              "Вишукані вина, сири та шинка для затишного вечора.",
          },
        },
        menuItems: {},
        gallery: {},
      },
    },
    sections: {
      hero: true,
      about: true,
      bakery: true,
      wine: true,
      lunch: true,
      evening: true,
      gallery: true,
      contact: true,
    },
    notices: [],
    popups: [],
    offerings: [
      {
        id: "chlieb-pecivo",
        title: "Chlieb a pečivo",
        description:
          "Voňavý chlieb, čerstvé pečivo a sladké dobroty z pekárne.",
        imageUrl: "",
        category: "bakery",
        active: true,
      },
      {
        id: "obedove-menu",
        title: "Teplé obedové menu",
        description: "Každý deň niečo dobré z našej kuchyne.",
        imageUrl: "",
        category: "lunch",
        active: true,
      },
      {
        id: "vinoteka",
        title: "Víno a delikatesy",
        description:
          "Vyberané vína, syry a šunka na dlhšie večerné posedenie.",
        imageUrl: "",
        category: "wine",
        active: true,
      },
    ],
    menuItems: [],
    gallery: [],
    contact: {
      address: "",
      phone: "",
      email: "",
      latitude: null,
      longitude: null,
      mapZoom: 15,
    },
    openingHours: {
      Pondelok: "",
      Utorok: "",
      Streda: "",
      Štvrtok: "",
      Piatok: "",
      Sobota: "",
      Nedeľa: "",
    },
    seoTitle: "Chlebotéka — chlieb, víno a dobré chvíle",
    seoDescription:
      "Čerstvé pečivo, teplé obedy, víno a večerné posedenie v Chlebotéke.",
    instagramUrl: "",
    facebookUrl: "",
  };
}

function publicSiteContent(content: SiteContent): SiteContent {
  return {
    ...content,
    notices: content.notices.filter((item) => item.active),
    popups: content.popups.filter((item) => item.active),
    offerings: content.offerings.filter((item) => item.active),
    menuItems: content.menuItems.filter((item) => item.active),
    gallery: content.gallery.filter((item) => item.active),
  };
}

function textValue(value: unknown, maxLength = 2000): string {
  if (typeof value !== "string") return "";
  const stripped = value.replace(/<[^>]*>/g, "").trim();
  return stripped.slice(0, maxLength);
}

function safeUrl(value: unknown): string {
  const url = textValue(value, 1000);
  if (url === "" || url.startsWith("/")) {
    return url.startsWith("//") ? "" : url;
  }
  try {
    const parsed = new URL(url);
    return ["http:", "https:", "mailto:", "tel:"].includes(parsed.protocol)
      ? url
      : "";
  } catch {
    return "";
  }
}

function itemId(value: unknown): string {
  const id = textValue(value, 64);
  return /^[a-zA-Z0-9_-]{1,64}$/.test(id)
    ? id
    : crypto.randomBytes(8).toString("hex");
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function normalizeTranslationItems(
  input: unknown,
  items: { id: string }[],
  defaults: Record<string, LocalizedItemText>,
  fieldLimits: Record<string, number>,
): Record<string, LocalizedItemText> {
  const inputRec = asRecord(input);
  const result: Record<string, LocalizedItemText> = {};
  for (const item of items) {
    const provided = asRecord(inputRec[item.id]);
    const def = asRecord(defaults[item.id]);
    const entry: LocalizedItemText = {};
    for (const [field, maxLength] of Object.entries(fieldLimits)) {
      entry[field] = textValue(provided[field] ?? def[field] ?? "", maxLength);
    }
    result[item.id] = entry;
  }
  return result;
}

function normalizeTranslations(
  input: unknown,
  defaults: Record<EditableLanguage, LanguageTranslation>,
  content: SiteContent,
): Record<EditableLanguage, LanguageTranslation> {
  const inputRec = asRecord(input);
  const fieldLimits: Record<string, number> = {
    siteName: 100,
    tagline: 180,
    heroTitle: 180,
    heroDescription: 1000,
    aboutTitle: 180,
    aboutText: 3000,
    seoTitle: 180,
    seoDescription: 320,
  };

  const result = {} as Record<EditableLanguage, LanguageTranslation>;
  for (const locale of EDITABLE_LOCALES) {
    const localeInput = asRecord(inputRec[locale]);
    const localeDefaults = defaults[locale];
    const providedFields = asRecord(localeInput.fields);
    const fields: Record<string, string> = {};
    for (const [field, maxLength] of Object.entries(fieldLimits)) {
      fields[field] = textValue(
        providedFields[field] ?? localeDefaults.fields[field] ?? "",
        maxLength,
      );
    }

    const ui: Record<string, string> = {};
    const providedUi = asRecord(localeInput.ui);
    for (const [key, val] of Object.entries(providedUi)) {
      if (/^[a-zA-Z0-9_.-]{1,120}$/.test(key)) {
        ui[key] = textValue(val, 2000);
      }
    }

    result[locale] = {
      fields,
      ui,
      notices: normalizeTranslationItems(
        localeInput.notices,
        content.notices,
        localeDefaults.notices,
        { text: 240 },
      ),
      popups: normalizeTranslationItems(
        localeInput.popups,
        content.popups,
        localeDefaults.popups,
        { title: 180, body: 1200, buttonLabel: 80 },
      ),
      offerings: normalizeTranslationItems(
        localeInput.offerings,
        content.offerings,
        localeDefaults.offerings,
        { title: 160, description: 1000 },
      ),
      menuItems: normalizeTranslationItems(
        localeInput.menuItems,
        content.menuItems,
        localeDefaults.menuItems,
        { title: 160, description: 1000, category: 80 },
      ),
      gallery: normalizeTranslationItems(
        localeInput.gallery,
        content.gallery,
        localeDefaults.gallery,
        { caption: 240 },
      ),
    };
  }
  return result;
}

function normalizeSiteContent(rawInput: unknown): SiteContent {
  const input = asRecord(rawInput);
  const defaults = defaultSiteContent();

  const sectionsInput = asRecord(input.sections);
  const sections = { ...defaults.sections };
  for (const key of SECTION_KEYS) {
    if (key in sectionsInput) {
      sections[key] = Boolean(sectionsInput[key]);
    }
  }

  const contactInput = asRecord(input.contact);
  const rawLat = contactInput.latitude;
  const rawLng = contactInput.longitude;
  let latitude =
    typeof rawLat === "number" && Number.isFinite(rawLat) ? rawLat : null;
  let longitude =
    typeof rawLng === "number" && Number.isFinite(rawLng) ? rawLng : null;
  if (latitude !== null && (latitude < -90 || latitude > 90)) latitude = null;
  if (longitude !== null && (longitude < -180 || longitude > 180)) {
    longitude = null;
  }

  const hoursInput = asRecord(input.openingHours);
  const openingHours: Record<string, string> = {};
  for (const [day, defaultValue] of Object.entries(defaults.openingHours)) {
    openingHours[day] = textValue(hoursInput[day] ?? defaultValue, 120);
  }

  const rawNotices = Array.isArray(input.notices)
    ? input.notices.slice(0, 20)
    : [];
  const notices = rawNotices
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      return {
        id: itemId(rec.id),
        text: textValue(rec.text, 240),
        active: Boolean(rec.active),
      };
    });

  const rawPopups = Array.isArray(input.popups)
    ? input.popups.slice(0, 12)
    : [];
  const popups = rawPopups
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      return {
        id: itemId(rec.id),
        title: textValue(rec.title, 180),
        body: textValue(rec.body, 1200),
        imageUrl: safeUrl(rec.imageUrl),
        buttonLabel: textValue(rec.buttonLabel, 80),
        buttonUrl: safeUrl(rec.buttonUrl),
        active: Boolean(rec.active),
        showOnEveryPage: true,
        durationSeconds: 15,
      };
    });

  const rawOfferings = Array.isArray(input.offerings)
    ? input.offerings.slice(0, 40)
    : [];
  const offerings = rawOfferings
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      const cat = String(rec.category ?? "");
      const category = (
        ["bakery", "wine", "lunch", "evening"].includes(cat) ? cat : "bakery"
      ) as "bakery" | "wine" | "lunch" | "evening";
      return {
        id: itemId(rec.id),
        title: textValue(rec.title, 160),
        description: textValue(rec.description, 1000),
        imageUrl: safeUrl(rec.imageUrl),
        category,
        active: Boolean(rec.active),
      };
    });

  const rawMenuItems = Array.isArray(input.menuItems)
    ? input.menuItems.slice(0, 100)
    : [];
  const menuItems = rawMenuItems
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      return {
        id: itemId(rec.id),
        title: textValue(rec.title, 160),
        description: textValue(rec.description, 1000),
        price: textValue(rec.price, 40),
        category: textValue(rec.category, 80),
        active: Boolean(rec.active),
      };
    });

  const rawGallery = Array.isArray(input.gallery)
    ? input.gallery.slice(0, 80)
    : [];
  const gallery = rawGallery
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      return {
        id: itemId(rec.id),
        imageUrl: safeUrl(rec.imageUrl),
        caption: textValue(rec.caption, 240),
        active: Boolean(rec.active),
      };
    });

  const enabledInput = Array.isArray(input.enabledLanguages)
    ? input.enabledLanguages
    : defaults.enabledLanguages;
  const enabledLanguages: EditableLanguage[] = [];
  for (const lang of enabledInput) {
    if (
      (lang === "en" || lang === "de" || lang === "uk") &&
      !enabledLanguages.includes(lang)
    ) {
      enabledLanguages.push(lang);
    }
  }

  const content: SiteContent = {
    siteName: textValue(input.siteName ?? defaults.siteName, 100),
    tagline: textValue(input.tagline ?? defaults.tagline, 180),
    logoUrl: safeUrl(input.logoUrl ?? ""),
    heroImageUrl: safeUrl(input.heroImageUrl ?? defaults.heroImageUrl),
    heroTitle: textValue(input.heroTitle ?? defaults.heroTitle, 180),
    heroDescription: textValue(
      input.heroDescription ?? defaults.heroDescription,
      1000,
    ),
    aboutTitle: textValue(input.aboutTitle ?? defaults.aboutTitle, 180),
    aboutText: textValue(input.aboutText ?? defaults.aboutText, 3000),
    sections,
    enabledLanguages,
    translations: defaults.translations,
    notices,
    popups,
    offerings,
    menuItems,
    gallery,
    contact: {
      address: textValue(contactInput.address ?? "", 240),
      phone: textValue(contactInput.phone ?? "", 60),
      email: textValue(contactInput.email ?? "", 180),
      latitude,
      longitude,
      mapZoom: Math.max(
        3,
        Math.min(19, Math.round(Number(contactInput.mapZoom ?? 15) || 15)),
      ),
    },
    openingHours,
    seoTitle: textValue(input.seoTitle ?? defaults.seoTitle, 180),
    seoDescription: textValue(
      input.seoDescription ?? defaults.seoDescription,
      320,
    ),
    instagramUrl: safeUrl(input.instagramUrl ?? ""),
    facebookUrl: safeUrl(input.facebookUrl ?? ""),
  };

  content.translations = normalizeTranslations(
    input.translations,
    defaults.translations,
    content,
  );

  if (content.siteName === "") {
    throw Object.assign(new Error("Názov stránky nesmie byť prázdny."), {
      statusCode: 422,
    });
  }
  for (const notice of content.notices) {
    if (notice.text === "") {
      throw Object.assign(new Error("Každý oznam musí obsahovať text."), {
        statusCode: 422,
      });
    }
  }
  for (const popup of content.popups) {
    if (popup.title === "" || popup.body === "") {
      throw Object.assign(
        new Error("Každé popup okno musí mať nadpis a text."),
        { statusCode: 422 },
      );
    }
  }

  return content;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function mergeDefaultsDeep(
  current: Record<string, unknown>,
  defaults: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...current };
  for (const [key, defaultValue] of Object.entries(defaults)) {
    if (!(key in merged)) {
      merged[key] = defaultValue;
    } else if (isPlainObject(merged[key]) && isPlainObject(defaultValue)) {
      merged[key] = mergeDefaultsDeep(merged[key], defaultValue);
    }
  }
  return merged;
}

function mergeSiteContentDefaults(parsed: unknown): SiteContent {
  if (!isPlainObject(parsed)) {
    return defaultSiteContent();
  }
  const merged = mergeDefaultsDeep(
    parsed,
    defaultSiteContent() as unknown as Record<string, unknown>,
  ) as unknown as SiteContent;
  if (Array.isArray(merged.notices)) {
    merged.notices = merged.notices.map((notice) => {
      if (!isPlainObject(notice)) return notice;
      const copy = { ...notice } as Record<string, unknown>;
      delete copy.href;
      return copy as unknown as SiteContent["notices"][number];
    });
  }
  return merged;
}

function utcNowDateTime(): string {
  return new Date().toISOString().slice(0, 19).replace("T", " ");
}

function initPreviewDatabase(dbPath: string): DatabaseSync {
  mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username VARCHAR(80) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      created_at VARCHAR(30) NOT NULL
    );
    CREATE TABLE IF NOT EXISTS site_content (
      id INTEGER PRIMARY KEY,
      content_json TEXT NOT NULL,
      updated_at VARCHAR(30) NOT NULL
    );
    CREATE TABLE IF NOT EXISTS login_attempts (
      ip_hash VARCHAR(64) PRIMARY KEY,
      attempts INTEGER NOT NULL,
      window_start INTEGER NOT NULL,
      blocked_until INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_sessions (
      sid VARCHAR(64) PRIMARY KEY,
      admin_id INTEGER NULL,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      csrf_token VARCHAR(128) NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  const columns = db.prepare("PRAGMA table_info(admin_users)").all();
  const hasMustChange = columns.some(
    (col) => String(col.name ?? "") === "must_change_password",
  );
  if (!hasMustChange) {
    db.exec(
      "ALTER TABLE admin_users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0",
    );
  }

  const countRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM admin_users")
    .get();
  if (Number(countRow?.cnt ?? 0) === 0) {
    db.prepare(
      "INSERT INTO admin_users (username, password_hash, must_change_password, created_at) VALUES (?, ?, 1, ?)",
    ).run("admin", hashPassword("admin123"), utcNowDateTime());
  }

  return db;
}

function readSiteContentData(db: DatabaseSync): {
  content: SiteContent;
  updatedAtDate: string;
} {
  const row = db
    .prepare("SELECT content_json, updated_at FROM site_content WHERE id = 1")
    .get();
  const fallbackDate = new Date().toISOString().slice(0, 10);
  if (!row || typeof row.content_json !== "string") {
    return { content: defaultSiteContent(), updatedAtDate: fallbackDate };
  }
  const rawDate = String(row.updated_at ?? "").slice(0, 10);
  const updatedAtDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : fallbackDate;
  try {
    const parsed: unknown = JSON.parse(row.content_json);
    return {
      content: mergeSiteContentDefaults(parsed),
      updatedAtDate,
    };
  } catch {
    return { content: defaultSiteContent(), updatedAtDate };
  }
}

function saveSiteContent(db: DatabaseSync, content: SiteContent): string {
  const now = utcNowDateTime();
  db.prepare(
    `INSERT INTO site_content (id, content_json, updated_at)
     VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       content_json = excluded.content_json,
       updated_at = excluded.updated_at`,
  ).run(JSON.stringify(content), now);
  return now.slice(0, 10);
}

function getAdminCount(db: DatabaseSync): number {
  const row = db.prepare("SELECT COUNT(*) AS cnt FROM admin_users").get();
  return Number(row?.cnt ?? 0);
}

function getAdminById(db: DatabaseSync, id: number): AdminUser | null {
  const row = db
    .prepare(
      "SELECT id, username, password_hash, must_change_password FROM admin_users WHERE id = ?",
    )
    .get(id);
  if (!row) return null;
  return {
    id: Number(row.id),
    username: String(row.username),
    passwordHash: String(row.password_hash),
    mustChangePassword: Boolean(Number(row.must_change_password ?? 0)),
  };
}

function getFirstAdmin(db: DatabaseSync): AdminUser | null {
  const row = db
    .prepare(
      "SELECT id, username, password_hash, must_change_password FROM admin_users ORDER BY id ASC LIMIT 1",
    )
    .get();
  if (!row) return null;
  return {
    id: Number(row.id),
    username: String(row.username),
    passwordHash: String(row.password_hash),
    mustChangePassword: Boolean(Number(row.must_change_password ?? 0)),
  };
}

function hashClientIp(req: Request): string {
  const ip = req.ip || "unknown";
  return crypto
    .createHmac("sha256", IP_HASH_SECRET)
    .update(ip)
    .digest("hex");
}

function requestOrigin(req: Request): string {
  const protoHeader = req.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const proto = protoHeader || req.protocol || "http";
  const hostHeader = req.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = hostHeader || req.get("host") || `localhost:${process.env.PORT || 3000}`;
  return `${proto}://${host}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function injectSeoIntoHtml(
  html: string,
  content: SiteContent,
  origin: string,
  pathname: string,
): string {
  const seo = buildSeoMetadata(content, "sk", origin, pathname);
  const safeJsonLd = JSON.stringify(seo.jsonLd).replace(/</g, "\\u003c");
  const headTags = [
    `<title>${escapeHtml(seo.title)}</title>`,
    `<meta name="description" content="${escapeHtml(seo.description)}" />`,
    `<meta name="robots" content="${escapeHtml(seo.robots)}" />`,
    `<link rel="canonical" href="${escapeHtml(seo.canonicalUrl)}" />`,
    `<meta property="og:site_name" content="${escapeHtml(seo.siteName)}" />`,
    `<meta property="og:title" content="${escapeHtml(seo.title)}" />`,
    `<meta property="og:description" content="${escapeHtml(seo.description)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:locale" content="${escapeHtml(seo.ogLocale)}" />`,
    `<meta property="og:url" content="${escapeHtml(seo.canonicalUrl)}" />`,
    seo.imageUrl
      ? `<meta property="og:image" content="${escapeHtml(seo.imageUrl)}" />`
      : "",
    seo.imageUrl
      ? `<meta property="og:image:alt" content="${escapeHtml(seo.imageAlt)}" />`
      : "",
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(seo.title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(seo.description)}" />`,
    seo.imageUrl
      ? `<meta name="twitter:image" content="${escapeHtml(seo.imageUrl)}" />`
      : "",
    `<script type="application/ld+json" id="chleboteka-jsonld">${safeJsonLd}</script>`,
  ]
    .filter(Boolean)
    .join("\n    ");

  const stripped = html
    .replace(/<title>[\s\S]*?<\/title>\s*/gi, "")
    .replace(/<meta\s+name="(?:description|robots|twitter:card|twitter:title|twitter:description|twitter:image)"[^>]*>\s*/gi, "")
    .replace(/<meta\s+property="og:(?:site_name|title|description|type|locale|url|image|image:alt)"[^>]*>\s*/gi, "")
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, "")
    .replace(/<script\s+type="application\/ld\+json"[^>]*id="chleboteka-jsonld"[^>]*>[\s\S]*?<\/script>\s*/gi, "");

  return stripped.replace("</head>", `    ${headTags}\n  </head>`);
}

function cookieOptions(req: Request) {
  const isHttps =
    req.secure ||
    req.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  return {
    httpOnly: true,
    sameSite: (isHttps ? "none" : "lax") as "none" | "lax",
    secure: isHttps,
    path: "/",
  };
}

function getOrCreateSession(
  db: DatabaseSync,
  req: Request,
  res: Response,
): {
  sid: string;
  session: SessionData;
} {
  const now = Math.floor(Date.now() / 1000);
  const existingSid = req.cookies?.[SESSION_COOKIE];
  if (typeof existingSid === "string" && /^[a-f0-9]{16,128}$/.test(existingSid)) {
    const row = db
      .prepare(
        "SELECT admin_id, must_change_password, csrf_token FROM admin_sessions WHERE sid = ?",
      )
      .get(existingSid);
    if (row && typeof row.csrf_token === "string") {
      db.prepare("UPDATE admin_sessions SET updated_at = ? WHERE sid = ?").run(
        now,
        existingSid,
      );
      return {
        sid: existingSid,
        session: {
          adminId: row.admin_id === null ? null : Number(row.admin_id),
          mustChangePassword: Boolean(Number(row.must_change_password ?? 0)),
          csrfToken: row.csrf_token,
        },
      };
    }
  }

  db.prepare("DELETE FROM admin_sessions WHERE updated_at < ?").run(
    now - 604800,
  );
  const sid = crypto.randomBytes(24).toString("hex");
  const session: SessionData = {
    adminId: null,
    mustChangePassword: false,
    csrfToken: crypto.randomBytes(32).toString("hex"),
  };
  db.prepare(
    "INSERT INTO admin_sessions (sid, admin_id, must_change_password, csrf_token, updated_at) VALUES (?, NULL, 0, ?, ?)",
  ).run(sid, session.csrfToken, now);
  res.cookie(SESSION_COOKIE, sid, cookieOptions(req));
  return { sid, session };
}

function getAdminSessionPayload(db: DatabaseSync, session: SessionData) {
  const admin =
    session.adminId !== null ? getAdminById(db, session.adminId) : null;
  return {
    authenticated: admin !== null,
    setupRequired: getAdminCount(db) === 0,
    username: admin ? admin.username : null,
    mustChangePassword: admin ? admin.mustChangePassword : false,
    csrfToken: session.csrfToken,
  };
}

function requireCsrf(req: Request, session: SessionData): boolean {
  const provided = req.get("X-CSRF-Token") ?? "";
  if (!provided || !session.csrfToken) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(session.csrfToken);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function requireAdmin(
  db: DatabaseSync,
  res: Response,
  session: SessionData,
  allowPasswordChange = false,
): AdminUser | null {
  if (session.adminId === null) {
    res.status(401).json({ error: "Na túto akciu sa musíte prihlásiť." });
    return null;
  }
  const admin = getAdminById(db, session.adminId);
  if (!admin) {
    res.status(401).json({ error: "Na túto akciu sa musíte prihlásiť." });
    return null;
  }
  if (!allowPasswordChange && admin.mustChangePassword) {
    res.status(403).json({
      error: "Pred pokračovaním si zmeňte predvolené heslo.",
      passwordChangeRequired: true,
    });
    return null;
  }
  return admin;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function detectImageExtension(buffer: Buffer): {
  mime: string;
  ext: string;
} | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: "image/png", ext: "png" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }
  return null;
}

const UPLOAD_MIME_BY_EXT: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

async function startServer() {
  const app = express();
  const projectRoot = path.resolve(import.meta.dirname, "..");
  const dataDir = path.join(import.meta.dirname, "data");
  const uploadsDir = path.join(dataDir, "uploads");
  mkdirSync(uploadsDir, { recursive: true });
  const db = initPreviewDatabase(path.join(dataDir, "preview.sqlite"));

  app.use(cookieParser());
  app.use(express.json({ limit: "1mb" }));

  // CMS API
  app.get("/cms-api/site", (_req, res) => {
    const { content } = readSiteContentData(db);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json(publicSiteContent(content));
  });

  app.get("/cms-api/admin/session", (req, res) => {
    const { session } = getOrCreateSession(db, req, res);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json(getAdminSessionPayload(db, session));
  });

  app.post("/cms-api/admin/login", (req, res) => {
    const { sid, session } = getOrCreateSession(db, req, res);
    if (!requireCsrf(req, session)) {
      res.status(403).json({
        error: "Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.",
      });
      return;
    }

    const ipHash = hashClientIp(req);
    const now = Math.floor(Date.now() / 1000);
    const attempt = db
      .prepare(
        "SELECT attempts, window_start, blocked_until FROM login_attempts WHERE ip_hash = ?",
      )
      .get(ipHash);
    if (attempt && Number(attempt.blocked_until ?? 0) > now) {
      res.status(429).json({
        error: "Príliš veľa pokusov. Skúste sa prihlásiť neskôr.",
      });
      return;
    }

    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    const admin = getFirstAdmin(db);
    if (!admin || !verifyPassword(password, admin.passwordHash)) {
      const prevWindow = Number(attempt?.window_start ?? 0);
      const prevAttempts = Number(attempt?.attempts ?? 0);
      const windowExpired = !attempt || now - prevWindow > 900;
      const nextAttempts = windowExpired ? 1 : prevAttempts + 1;
      const windowStart = windowExpired ? now : prevWindow;
      const blockedUntil = nextAttempts >= 5 ? now + 900 : 0;
      db.prepare(
        `INSERT INTO login_attempts (ip_hash, attempts, window_start, blocked_until)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(ip_hash) DO UPDATE SET
           attempts = excluded.attempts,
           window_start = excluded.window_start,
           blocked_until = excluded.blocked_until`,
      ).run(ipHash, nextAttempts, windowStart, blockedUntil);
      res.status(401).json({ error: "Meno alebo heslo nie je správne." });
      return;
    }

    db.prepare("DELETE FROM login_attempts WHERE ip_hash = ?").run(ipHash);
    db.prepare("DELETE FROM admin_sessions WHERE sid = ?").run(sid);
    const nextSid = crypto.randomBytes(24).toString("hex");
    const nextSession: SessionData = {
      adminId: admin.id,
      mustChangePassword: admin.mustChangePassword,
      csrfToken: crypto.randomBytes(32).toString("hex"),
    };
    db.prepare(
      "INSERT INTO admin_sessions (sid, admin_id, must_change_password, csrf_token, updated_at) VALUES (?, ?, ?, ?, ?)",
    ).run(
      nextSid,
      admin.id,
      admin.mustChangePassword ? 1 : 0,
      nextSession.csrfToken,
      now,
    );
    res.cookie(SESSION_COOKIE, nextSid, cookieOptions(req));
    res.json(getAdminSessionPayload(db, nextSession));
  });

  app.post("/cms-api/admin/logout", (req, res) => {
    const { sid, session } = getOrCreateSession(db, req, res);
    if (!requireCsrf(req, session)) {
      res.status(403).json({
        error: "Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.",
      });
      return;
    }
    if (!requireAdmin(db, res, session, true)) return;
    db.prepare("DELETE FROM admin_sessions WHERE sid = ?").run(sid);
    res.clearCookie(SESSION_COOKIE, cookieOptions(req));
    res.json({ success: true });
  });

  app.get("/cms-api/admin/site", (req, res) => {
    const { session } = getOrCreateSession(db, req, res);
    if (!requireAdmin(db, res, session)) return;
    const { content } = readSiteContentData(db);
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.json(content);
  });

  app.put("/cms-api/admin/site", (req, res) => {
    const { session } = getOrCreateSession(db, req, res);
    if (!requireCsrf(req, session)) {
      res.status(403).json({
        error: "Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.",
      });
      return;
    }
    if (!requireAdmin(db, res, session)) return;
    try {
      const normalized = normalizeSiteContent(req.body);
      saveSiteContent(db, normalized);
      res.json(normalized);
    } catch (error) {
      const status =
        typeof (error as { statusCode?: number }).statusCode === "number"
          ? (error as { statusCode: number }).statusCode
          : 400;
      res.status(status).json({
        error:
          error instanceof Error
            ? error.message
            : "Obsah sa nepodarilo uložiť.",
      });
    }
  });

  app.put("/cms-api/admin/password", (req, res) => {
    const { session } = getOrCreateSession(db, req, res);
    if (!requireCsrf(req, session)) {
      res.status(403).json({
        error: "Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.",
      });
      return;
    }
    const admin = requireAdmin(db, res, session, true);
    if (!admin) return;

    const currentPassword =
      typeof req.body?.currentPassword === "string"
        ? req.body.currentPassword
        : "";
    const newPassword =
      typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    if (newPassword === "") {
      res.status(422).json({ error: "Heslo nesmie byť prázdne." });
      return;
    }
    if (
      !admin.mustChangePassword &&
      !verifyPassword(currentPassword, admin.passwordHash)
    ) {
      res.status(401).json({ error: "Súčasné heslo nie je správne." });
      return;
    }

    const nextHash = hashPassword(newPassword);
    db.prepare(
      "UPDATE admin_users SET password_hash = ?, must_change_password = 0 WHERE id = ?",
    ).run(nextHash, admin.id);
    db.prepare(
      "UPDATE admin_sessions SET must_change_password = 0, updated_at = ? WHERE admin_id = ?",
    ).run(Math.floor(Date.now() / 1000), admin.id);
    session.mustChangePassword = false;
    res.json({ success: true });
  });

  app.post(
    "/cms-api/admin/upload",
    (req, res, next) => {
      const { session } = getOrCreateSession(db, req, res);
      if (!requireCsrf(req, session)) {
        res.status(403).json({
          error:
            "Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.",
        });
        return;
      }
      if (!requireAdmin(db, res, session)) return;
      next();
    },
    upload.single("image"),
    (req, res) => {
      if (!req.file) {
        res
          .status(422)
          .json({ error: "Vyberte obrázok, ktorý chcete nahrať." });
        return;
      }
      const detected = detectImageExtension(req.file.buffer);
      if (!detected) {
        res
          .status(415)
          .json({ error: "Povolené sú iba obrázky JPG, PNG a WebP." });
        return;
      }
      const filename = `${crypto.randomBytes(16).toString("hex")}.${detected.ext}`;
      writeFileSync(path.join(uploadsDir, filename), req.file.buffer);
      res.status(201).json({ url: `/uploads/${filename}` });
    },
  );

  // Multer size limit error handler
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (
      err &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "LIMIT_FILE_SIZE"
    ) {
      res.status(413).json({ error: "Obrázok môže mať najviac 5 MB." });
      return;
    }
    next(err);
  });

  app.get("/uploads/:filename", (req, res, next) => {
    const filename = req.params.filename;
    const match = /^[a-f0-9]+\.(jpg|png|webp)$/.exec(filename);
    if (!match) {
      next();
      return;
    }
    const filePath = path.join(uploadsDir, filename);
    if (!existsSync(filePath)) {
      next();
      return;
    }
    const mimeType = UPLOAD_MIME_BY_EXT[match[1]] || "application/octet-stream";
    res.setHeader("Content-Type", mimeType);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.send(readFileSync(filePath));
  });

  app.get("/robots.txt", (req, res) => {
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.send(buildRobotsTxt(requestOrigin(req)));
  });

  app.get("/sitemap.xml", (req, res) => {
    const { updatedAtDate } = readSiteContentData(db);
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.send(buildSitemapXml(requestOrigin(req), updatedAtDate));
  });

  const publicDir = path.join(projectRoot, "dist", "public");
  const indexHtmlPath = path.join(publicDir, "index.html");
  if (existsSync(indexHtmlPath)) {
    app.use(express.static(publicDir, { index: false }));
    app.use((req, res) => {
      const template = readFileSync(indexHtmlPath, "utf-8");
      const { content } = readSiteContentData(db);
      const html = injectSeoIntoHtml(
        template,
        content,
        requestOrigin(req),
        req.path || "/",
      );
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(html);
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      configFile: path.join(projectRoot, "vite.config.ts"),
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, "0.0.0.0", () => {
    console.log(`Chlebotéka listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
