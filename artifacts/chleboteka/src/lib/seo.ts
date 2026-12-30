import type { LanguageCode, SiteContent } from "./api";

const DAY_TO_SCHEMA_URI: Record<string, string> = {
  Pondelok: "https://schema.org/Monday",
  Utorok: "https://schema.org/Tuesday",
  Streda: "https://schema.org/Wednesday",
  Štvrtok: "https://schema.org/Thursday",
  Piatok: "https://schema.org/Friday",
  Sobota: "https://schema.org/Saturday",
  Nedeľa: "https://schema.org/Sunday",
};

const OG_LOCALE_BY_LANG: Record<LanguageCode, string> = {
  sk: "sk_SK",
  en: "en_US",
  de: "de_DE",
  uk: "uk_UA",
};

export function resolveAbsoluteUrl(urlOrPath: string, origin: string): string {
  const trimmed = urlOrPath.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const cleanOrigin = origin.replace(/\/+$/, "");
  if (!cleanOrigin) return trimmed;
  if (trimmed.startsWith("/")) return `${cleanOrigin}${trimmed}`;
  return `${cleanOrigin}/${trimmed}`;
}

function normalizeTime(rawHour: string, rawMin: string): string {
  const hour = rawHour.padStart(2, "0");
  const min = rawMin.padStart(2, "0");
  return `${hour}:${min}`;
}

export function parseOpeningHours(openingHours: Record<string, string>) {
  const specs: Array<{
    "@type": "OpeningHoursSpecification";
    dayOfWeek: string;
    opens: string;
    closes: string;
  }> = [];

  for (const [day, rawValue] of Object.entries(openingHours)) {
    const dayUri = DAY_TO_SCHEMA_URI[day];
    if (!dayUri) continue;
    const value = (rawValue || "").trim();
    if (!value) continue;
    if (/zatvoren|closed|geschlossen|зачинен/i.test(value)) continue;

    const match = value.match(
      /(\d{1,2})[:.](\d{2})\s*[-–—]\s*(\d{1,2})[:.](\d{2})/,
    );
    if (!match) continue;

    specs.push({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: dayUri,
      opens: normalizeTime(match[1], match[2]),
      closes: normalizeTime(match[3], match[4]),
    });
  }

  return specs;
}

export function buildBakeryJsonLd(content: SiteContent, origin: string) {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const name = content.siteName || "Chlebotéka";
  const description =
    content.seoDescription ||
    content.aboutText ||
    content.tagline ||
    "Chlebotéka spája čerstvý chlieb a pečivo, poctivé obedy, víno, syry a príjemné večerné posedenie.";
  const imageUrl = resolveAbsoluteUrl(
    content.heroImageUrl || "/images/chleboteka-hero.jpg",
    cleanOrigin,
  );
  const logoUrl = content.logoUrl
    ? resolveAbsoluteUrl(content.logoUrl, cleanOrigin)
    : "";

  const sameAs = [content.instagramUrl, content.facebookUrl]
    .map((u) => (u || "").trim())
    .filter((u) => /^https?:\/\//i.test(u));

  const openingHoursSpecification = parseOpeningHours(content.openingHours);

  const schema: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": ["Bakery", "Restaurant"],
    name,
    description,
    url: cleanOrigin ? `${cleanOrigin}/` : "/",
    servesCuisine: ["Bakery", "European", "Wine Bar"],
  };

  if (imageUrl) {
    schema.image = imageUrl;
  }
  if (logoUrl) {
    schema.logo = logoUrl;
  }
  if (content.contact.phone.trim()) {
    schema.telephone = content.contact.phone.trim();
  }
  if (content.contact.email.trim()) {
    schema.email = content.contact.email.trim();
  }
  if (content.contact.address.trim()) {
    schema.address = {
      "@type": "PostalAddress",
      streetAddress: content.contact.address.trim(),
    };
  }
  if (
    content.contact.latitude !== null &&
    content.contact.longitude !== null
  ) {
    schema.geo = {
      "@type": "GeoCoordinates",
      latitude: content.contact.latitude,
      longitude: content.contact.longitude,
    };
  }
  if (openingHoursSpecification.length > 0) {
    schema.openingHoursSpecification = openingHoursSpecification;
  }
  if (sameAs.length > 0) {
    schema.sameAs = sameAs;
  }

  return schema;
}

export interface SeoMetadata {
  title: string;
  description: string;
  siteName: string;
  imageUrl: string;
  imageAlt: string;
  canonicalUrl: string;
  ogLocale: string;
  robots: string;
  jsonLd: Record<string, unknown>;
}

export function buildSeoMetadata(
  content: SiteContent,
  language: LanguageCode,
  origin: string,
  pathname: string,
): SeoMetadata {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const cleanPath = pathname.startsWith("/") ? pathname : `/${pathname}`;
  const siteName = content.siteName || "Chlebotéka";
  const title = content.seoTitle || siteName;
  const description =
    content.seoDescription ||
    content.heroDescription ||
    content.tagline ||
    "Chlebotéka spája čerstvý chlieb a pečivo, poctivé obedy, víno, syry a príjemné večerné posedenie.";
  const imageUrl = resolveAbsoluteUrl(
    content.heroImageUrl || content.logoUrl || "/images/chleboteka-hero.jpg",
    cleanOrigin,
  );

  return {
    title,
    description,
    siteName,
    imageUrl,
    imageAlt: title,
    canonicalUrl: cleanOrigin ? `${cleanOrigin}${cleanPath}` : cleanPath,
    ogLocale: OG_LOCALE_BY_LANG[language] || "sk_SK",
    robots: cleanPath.startsWith("/admin")
      ? "noindex, nofollow"
      : "index, follow",
    jsonLd: buildBakeryJsonLd(content, cleanOrigin),
  };
}

export function buildRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const lines = [
    "User-agent: *",
    "Allow: /",
    "Disallow: /admin",
    "Disallow: /cms-api/",
    "",
    `Sitemap: ${cleanOrigin ? `${cleanOrigin}/sitemap.xml` : "/sitemap.xml"}`,
    "",
  ];
  return lines.join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildSitemapXml(
  origin: string,
  lastmod = new Date().toISOString().slice(0, 10),
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const routes = [
    { path: "/", changefreq: "daily", priority: "1.0" },
    { path: "/ponuka", changefreq: "daily", priority: "0.9" },
    { path: "/galeria", changefreq: "weekly", priority: "0.8" },
    { path: "/kontakt", changefreq: "monthly", priority: "0.8" },
    { path: "/pracovne-ponuky", changefreq: "weekly", priority: "0.6" },
  ];

  const urls = routes
    .map(
      (route) => `  <url>
    <loc>${escapeXml(`${cleanOrigin}${route.path}`)}</loc>
    <lastmod>${escapeXml(lastmod)}</lastmod>
    <changefreq>${route.changefreq}</changefreq>
    <priority>${route.priority}</priority>
  </url>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
}
