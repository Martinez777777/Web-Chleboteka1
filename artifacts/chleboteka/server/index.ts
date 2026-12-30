import crypto from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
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
  "holidayHours",
  "careers",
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
          cookieBannerText:
            "We do not use or collect any cookies on our website.",
          cookieAcceptLabel: "I agree",
          cookieDeclineLabel: "I disagree",
          privacyLinkLabel: "Cookies / Privacy Policy",
          privacyTitle: "Cookies & Personal Data Processing",
          privacyBody:
            "We do not use any cookies on our website and we do not collect or process any personal data from visitors.",
          holidayHoursTitle: "Holidays – Opening hours",
          holidayHoursText:
            "Current opening hours during the upcoming holidays.",
        },
        ui: {},
        notices: {},
        popups: {},
        offerings: {
          "chlieb-pecivo": {
            title: "Bread and pastries",
            description:
              "Fragrant bread, fresh pastries and crusty loaves straight from the oven.",
          },
          "sladke-pecivo": {
            title: "Sweet pastries and cakes",
            description:
              "Buttery croissants, cinnamon rolls and homemade cakes with your coffee.",
          },
          vinoteka: {
            title: "Wine and delicacies",
            description:
              "Selected wines, honest vintages and an unhurried glass.",
          },
          "syrove-dosky": {
            title: "Cheese and prosciutto boards",
            description:
              "Aged cheeses, prosciutto, olives and fresh bread made for sharing.",
          },
          "obedove-menu": {
            title: "Hot lunch menu",
            description:
              "Fresh daily soup and honest cooking from our kitchen every day.",
          },
          "hlavne-jedla": {
            title: "Homemade main courses",
            description:
              "Seasonal ingredients, slow-cooked roasts and comforting homemade sides.",
          },
          "vecerne-posedenie": {
            title: "Candlelit evenings with wine",
            description:
              "Relaxed evenings with candlelight, good wine and unhurried conversation.",
          },
          "spolocne-tanieriky": {
            title: "Shared plates for the table",
            description:
              "Bruschetta, marinated olives, cheeses and crusty bread for nights together.",
          },
        },
        menuItems: {},
        gallery: {},
        jobs: {},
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
          cookieBannerText:
            "Auf unserer Website verwenden und erfassen wir keine Cookies.",
          cookieAcceptLabel: "Ich stimme zu",
          cookieDeclineLabel: "Ich stimme nicht zu",
          privacyLinkLabel: "Cookies / Datenschutz",
          privacyTitle: "Cookies & Verarbeitung personenbezogener Daten",
          privacyBody:
            "Auf unserer Website verwenden wir keine Cookies und erheben oder verarbeiten keinerlei personenbezogene Daten der Besucher.",
          holidayHoursTitle: "Feiertage – Öffnungszeiten",
          holidayHoursText:
            "Aktuelle Öffnungszeiten während der bevorstehenden Feiertage.",
        },
        ui: {},
        notices: {},
        popups: {},
        offerings: {
          "chlieb-pecivo": {
            title: "Brot und Gebäck",
            description:
              "Duftendes Brot, frisches Gebäck und knusprige Laibe direkt aus dem Ofen.",
          },
          "sladke-pecivo": {
            title: "Süßes Gebäck und Kuchen",
            description:
              "Buttrige Croissants, Zimtschnecken und hausgemachte Kuchen zum Kaffee.",
          },
          vinoteka: {
            title: "Wein und Delikatessen",
            description:
              "Ausgewählte Weine, ehrliche Jahrgänge und ein Glas ohne Eile.",
          },
          "syrove-dosky": {
            title: "Käse- und Schinkenplatten",
            description:
              "Gereifte Käsesorten, Prosciutto, Oliven und frisches Brot zum Teilen.",
          },
          "obedove-menu": {
            title: "Warmes Mittagsmenü",
            description:
              "Jeden Tag eine frische Suppe und etwas Gutes aus unserer Küche.",
          },
          "hlavne-jedla": {
            title: "Hausgemachte Hauptgerichte",
            description:
              "Saisonale Zutaten, langsam geschmorte Gerichte und feine Beilagen.",
          },
          "vecerne-posedenie": {
            title: "Abende bei Kerzenschein und Wein",
            description:
              "Entspannte Abende mit Kerzenlicht, gutem Wein und langen Gesprächen.",
          },
          "spolocne-tanieriky": {
            title: "Teller zum Teilen",
            description:
              "Bruschetta, Oliven, Käse und knuspriges Brot für gemeinsame Abende.",
          },
        },
        menuItems: {},
        gallery: {},
        jobs: {},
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
          cookieBannerText:
            "На нашому сайті ми не використовуємо і не збираємо жодних файлів cookie.",
          cookieAcceptLabel: "Погоджуюся",
          cookieDeclineLabel: "Не погоджуюся",
          privacyLinkLabel: "Cookies / Персональні дані",
          privacyTitle: "Cookies та обробка персональних даних",
          privacyBody:
            "На нашому сайті ми не використовуємо жодних файлів cookie, а також не збираємо й не обробляємо жодних персональних даних відвідувачів.",
          holidayHoursTitle: "Свята – Графік роботи",
          holidayHoursText:
            "Актуальний графік роботи під час найближчих свят.",
        },
        ui: {},
        notices: {},
        popups: {},
        offerings: {
          "chlieb-pecivo": {
            title: "Хліб і випічка",
            description:
              "Ароматний хліб, свіжа випічка та хрусткі буханці просто з печі.",
          },
          "sladke-pecivo": {
            title: "Солодка випічка та тістечка",
            description:
              "Масляні круасани, булочки з корицею та домашні пироги до кави.",
          },
          vinoteka: {
            title: "Вино та делікатеси",
            description:
              "Вишукані вина, добрі врожаї та келих без поспіху.",
          },
          "syrove-dosky": {
            title: "Сирні та прошуто дошки",
            description:
              "Витримані сири, прошуто, оливки та свіжий хліб для спільного столу.",
          },
          "obedove-menu": {
            title: "Гаряче обіднє меню",
            description:
              "Щодня свіжий суп і домашні страви з нашої кухні.",
          },
          "hlavne-jedla": {
            title: "Домашні основні страви",
            description:
              "Сезонні продукти, томлене м’ясо та домашні гарніри.",
          },
          "vecerne-posedenie": {
            title: "Вечори при свічках із вином",
            description:
              "Затишні вечори при свічках, із добрим вином і щирими розмовами.",
          },
          "spolocne-tanieriky": {
            title: "Закуски для компанії",
            description:
              "Брускети, оливки, сири та хрусткий хліб для теплих вечорів разом.",
          },
        },
        menuItems: {},
        gallery: {},
        jobs: {},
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
      holidayHours: true,
      careers: true,
      contact: true,
    },
    notices: [],
    popups: [],
    offerings: [
      {
        id: "chlieb-pecivo",
        title: "Chlieb a pečivo",
        description:
          "Voňavý chlieb, čerstvé pečivo a chrumkavé bochníky z pece.",
        imageUrl: "/images/offer-bakery-bread.jpg",
        category: "bakery",
        active: true,
      },
      {
        id: "sladke-pecivo",
        title: "Sladké pečivo a koláče",
        description:
          "Maslové croissanty, škoricové slimáky a domáce koláče ku káve.",
        imageUrl: "/images/offer-bakery-pastry.jpg",
        category: "bakery",
        active: true,
      },
      {
        id: "vinoteka",
        title: "Víno a delikatesy",
        description:
          "Vyberané vína, poctivé ročníky a pohár, ktorý sa neponáhľa.",
        imageUrl: "/images/offer-wine-glasses.jpg",
        category: "wine",
        active: true,
      },
      {
        id: "syrove-dosky",
        title: "Syry a prosciuttové dosky",
        description:
          "Vyzreté syry, prosciutto, olivy a čerstvý chlieb na spoločné ochutnávanie.",
        imageUrl: "/images/offer-wine-cheese.jpg",
        category: "wine",
        active: true,
      },
      {
        id: "obedove-menu",
        title: "Teplé obedové menu",
        description:
          "Každý deň čerstvá polievka a poctivé jedlo z našej kuchyne.",
        imageUrl: "/images/offer-lunch-soup.jpg",
        category: "lunch",
        active: true,
      },
      {
        id: "hlavne-jedla",
        title: "Domáce hlavné jedlá",
        description:
          "Sezónne suroviny, pomaly pripravované mäso a domáce prílohy.",
        imageUrl: "/images/offer-lunch-main.jpg",
        category: "lunch",
        active: true,
      },
      {
        id: "vecerne-posedenie",
        title: "Večerné posedenie pri víne",
        description:
          "Pokojný večer pri sviečkach, dobrom víne a príjemnej atmosfére.",
        imageUrl: "/images/offer-evening-wine.jpg",
        category: "evening",
        active: true,
      },
      {
        id: "spolocne-tanieriky",
        title: "Tanieriky pre spoločnosť",
        description:
          "Bruschetty, olivy, syry a chrumkavé pečivo k spoločným večerom.",
        imageUrl: "/images/offer-evening-table.jpg",
        category: "evening",
        active: true,
      },
    ],
    menuItems: [],
    gallery: [],
    jobs: [],
    contact: {
      address: "",
      phone: "",
      email: "",
      latitude: null,
      longitude: null,
      mapZoom: 15,
      mapUrl: "",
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
    cookieNotice: {
      enabled: true,
      bannerText:
        "Na našej stránke nepoužívame ani nezbierame žiadne súbory cookies.",
      acceptLabel: "Súhlasím",
      declineLabel: "Nesúhlasím",
      privacyLinkLabel: "Cookies/Spracovanie osobných údajov",
      privacyTitle: "Cookies / Spracovanie osobných údajov",
      privacyBody:
        "Na našej stránke nepoužívame žiadne súbory cookies a nezbierame ani nespracúvame žiadne osobné údaje.",
    },
    holidayHours: {
      title: "Sviatky – Otváracie hodiny",
      text: "Aktuálne otváracie hodiny počas nadchádzajúcich sviatkov.",
      imageUrl: "",
    },
    uiTexts: {},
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
    jobs: content.jobs.filter((item) => item.active),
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
    cookieBannerText: 600,
    cookieAcceptLabel: 60,
    cookieDeclineLabel: 60,
    privacyLinkLabel: 120,
    privacyTitle: 180,
    privacyBody: 3000,
    holidayHoursTitle: 180,
    holidayHoursText: 3000,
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
      jobs: normalizeTranslationItems(
        localeInput.jobs,
        content.jobs,
        localeDefaults.jobs,
        {
          title: 160,
          employmentType: 80,
          location: 140,
          salary: 100,
          description: 2500,
          requirements: 2500,
        },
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
      const parsedDuration = Math.round(Number(rec.durationSeconds ?? 15));
      const durationSeconds = Number.isFinite(parsedDuration)
        ? Math.max(1, Math.min(300, parsedDuration))
        : 15;
      return {
        id: itemId(rec.id),
        title: textValue(rec.title, 180),
        body: textValue(rec.body, 1200),
        imageUrl: safeUrl(rec.imageUrl),
        buttonLabel: textValue(rec.buttonLabel, 80),
        buttonUrl: safeUrl(rec.buttonUrl),
        active: Boolean(rec.active),
        showOnEveryPage: true,
        durationSeconds,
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

  const rawJobs = Array.isArray(input.jobs) ? input.jobs.slice(0, 40) : [];
  const jobs = rawJobs
    .filter((item) => item && typeof item === "object")
    .map((item) => {
      const rec = item as Record<string, unknown>;
      return {
        id: itemId(rec.id),
        title: textValue(rec.title, 160),
        employmentType: textValue(rec.employmentType, 80),
        location: textValue(rec.location, 140),
        salary: textValue(rec.salary, 100),
        description: textValue(rec.description, 2500),
        requirements: textValue(rec.requirements, 2500),
        contactEmail: textValue(rec.contactEmail, 180),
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
    jobs,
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
      mapUrl: safeUrl(contactInput.mapUrl ?? ""),
    },
    openingHours,
    seoTitle: textValue(input.seoTitle ?? defaults.seoTitle, 180),
    seoDescription: textValue(
      input.seoDescription ?? defaults.seoDescription,
      320,
    ),
    instagramUrl: safeUrl(input.instagramUrl ?? ""),
    facebookUrl: safeUrl(input.facebookUrl ?? ""),
    cookieNotice: (() => {
      const cookieInput = asRecord(input.cookieNotice);
      const def = defaults.cookieNotice;
      return {
        enabled:
          "enabled" in cookieInput ? Boolean(cookieInput.enabled) : def.enabled,
        bannerText: textValue(cookieInput.bannerText ?? def.bannerText, 600),
        acceptLabel: textValue(cookieInput.acceptLabel ?? def.acceptLabel, 60),
        declineLabel: textValue(
          cookieInput.declineLabel ?? def.declineLabel,
          60,
        ),
        privacyLinkLabel: textValue(
          cookieInput.privacyLinkLabel ?? def.privacyLinkLabel,
          120,
        ),
        privacyTitle: textValue(
          cookieInput.privacyTitle ?? def.privacyTitle,
          180,
        ),
        privacyBody: textValue(
          cookieInput.privacyBody ?? def.privacyBody,
          3000,
        ),
      };
    })(),
    holidayHours: (() => {
      const holidayInput = asRecord(input.holidayHours);
      const def = defaults.holidayHours;
      return {
        title: textValue(holidayInput.title ?? def.title, 180),
        text: textValue(holidayInput.text ?? def.text, 3000),
        imageUrl: safeUrl(holidayInput.imageUrl ?? def.imageUrl),
      };
    })(),
    uiTexts: (() => {
      const providedUi = asRecord(input.uiTexts);
      const uiTexts: Record<string, string> = {};
      for (const [key, val] of Object.entries(providedUi)) {
        if (/^[a-zA-Z0-9_.-]{1,120}$/.test(key)) {
          const cleaned = textValue(val, 2000);
          if (cleaned !== "") {
            uiTexts[key] = cleaned;
          }
        }
      }
      return uiTexts;
    })(),
    offeringsSeededV2: true,
  };

  if (input.offeringsSeededV2 !== true) {
    const defaultById = new Map(defaults.offerings.map((item) => [item.id, item]));
    const seenIds = new Set(content.offerings.map((item) => item.id));
    for (const item of content.offerings) {
      if (!item.imageUrl) {
        const def = defaultById.get(item.id);
        if (def?.imageUrl) item.imageUrl = def.imageUrl;
      }
    }
    for (const category of ["bakery", "wine", "lunch", "evening"] as const) {
      let count = content.offerings.filter((item) => item.category === category).length;
      if (count >= 2) continue;
      for (const def of defaults.offerings) {
        if (def.category !== category || seenIds.has(def.id)) continue;
        content.offerings.push({ ...def });
        seenIds.add(def.id);
        count += 1;
        if (count >= 2) break;
      }
    }
  }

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
  const defaults = defaultSiteContent();
  if (!isPlainObject(parsed)) {
    return defaults;
  }
  const wasSeededV2 = parsed.offeringsSeededV2 === true;
  const merged = mergeDefaultsDeep(
    parsed,
    defaults as unknown as Record<string, unknown>,
  ) as unknown as SiteContent;
  if (Array.isArray(merged.notices)) {
    merged.notices = merged.notices.map((notice) => {
      if (!isPlainObject(notice)) return notice;
      const copy = { ...notice } as Record<string, unknown>;
      delete copy.href;
      return copy as unknown as SiteContent["notices"][number];
    });
  }
  if (!wasSeededV2 && Array.isArray(merged.offerings)) {
    const defaultById = new Map(defaults.offerings.map((item) => [item.id, item]));
    const seenIds = new Set(merged.offerings.map((item) => item.id));
    merged.offerings = merged.offerings.map((item) => {
      if (!item || typeof item !== "object") return item;
      if (!item.imageUrl) {
        const def = defaultById.get(item.id);
        if (def?.imageUrl) {
          return { ...item, imageUrl: def.imageUrl };
        }
      }
      return item;
    });
    for (const category of ["bakery", "wine", "lunch", "evening"] as const) {
      let count = merged.offerings.filter((item) => item.category === category).length;
      if (count >= 2) continue;
      for (const def of defaults.offerings) {
        if (def.category !== category || seenIds.has(def.id)) continue;
        merged.offerings.push({ ...def });
        seenIds.add(def.id);
        count += 1;
        if (count >= 2) break;
      }
    }
    merged.offeringsSeededV2 = true;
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
  limits: { fileSize: 10 * 1024 * 1024 },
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

function extractUploadFilename(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^\/uploads\/([a-f0-9]+\.(?:jpg|jpeg|png|webp))$/.exec(
    value.trim(),
  );
  return match ? match[1] : null;
}

function collectReferencedUploads(
  value: unknown,
  collected = new Set<string>(),
): Set<string> {
  if (typeof value === "string") {
    const filename = extractUploadFilename(value);
    if (filename) collected.add(filename);
    return collected;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectReferencedUploads(item, collected);
    }
    return collected;
  }
  if (value && typeof value === "object") {
    for (const item of Object.values(value)) {
      collectReferencedUploads(item, collected);
    }
  }
  return collected;
}

function deleteUploadFile(uploadsDir: string, filename: string): void {
  if (!/^[a-f0-9]+\.(jpg|jpeg|png|webp)$/.test(filename)) return;
  try {
    unlinkSync(path.join(uploadsDir, filename));
  } catch {
    // Ignore already removed files.
  }
}

async function startServer() {
  const app = express();
  const projectRoot = path.resolve(import.meta.dirname, "..");
  const dataDir = path.join(import.meta.dirname, "data");
  const uploadsDir = path.join(dataDir, "uploads");
  mkdirSync(uploadsDir, { recursive: true });
  const db = initPreviewDatabase(path.join(dataDir, "preview.sqlite"));

  app.set("trust proxy", 1);
  app.use(cookieParser());
  app.use(express.json({ limit: "2mb" }));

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

  const handleSaveSite = (req: Request, res: Response) => {
    const { session } = getOrCreateSession(db, req, res);
    if (!requireCsrf(req, session)) {
      res.status(403).json({
        error: "Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.",
      });
      return;
    }
    if (!requireAdmin(db, res, session)) return;
    try {
      const { content: previousContent } = readSiteContentData(db);
      const normalized = normalizeSiteContent(req.body);
      saveSiteContent(db, normalized);
      const previousUploads = collectReferencedUploads(previousContent);
      const nextUploads = collectReferencedUploads(normalized);
      for (const filename of previousUploads) {
        if (!nextUploads.has(filename)) {
          deleteUploadFile(uploadsDir, filename);
        }
      }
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
  };
  app.put("/cms-api/admin/site", handleSaveSite);
  app.post("/cms-api/admin/site", handleSaveSite);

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
    upload.single("image"),
    (req, res) => {
      const { session } = getOrCreateSession(db, req, res);
      if (!requireCsrf(req, session)) {
        res.status(403).json({
          error:
            "Bezpečnostná kontrola vypršala. Obnovte stránku a skúste znova.",
        });
        return;
      }
      if (!requireAdmin(db, res, session)) return;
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
      const previousFilename = extractUploadFilename(req.body?.previousUrl);
      if (previousFilename && previousFilename !== filename) {
        const { content: savedContent } = readSiteContentData(db);
        const savedUploads = collectReferencedUploads(savedContent);
        if (!savedUploads.has(previousFilename)) {
          deleteUploadFile(uploadsDir, previousFilename);
        }
      }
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
      res.status(413).json({ error: "Obrázok môže mať najviac 10 MB." });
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

  app.get("/chleboteka-websupport.zip", (_req, res, next) => {
    const zipPath = path.resolve(
      projectRoot,
      "..",
      "..",
      "generated-artifacts",
      "chleboteka-websupport.zip",
    );
    if (!existsSync(zipPath)) {
      next();
      return;
    }
    res.setHeader("Content-Type", "application/zip");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="chleboteka-websupport.zip"',
    );
    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.send(readFileSync(zipPath));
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
