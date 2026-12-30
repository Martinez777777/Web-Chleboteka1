import type { ContactDetails } from "./api";

const ALLOWED_EMBED_HOSTS = new Set([
  "www.google.com",
  "google.com",
  "maps.google.com",
  "www.google.sk",
  "google.sk",
  "maps.google.sk",
  "www.openstreetmap.org",
]);

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return "";
  } catch {
    return "";
  }
}

export function extractMapUrlInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const iframeSrcMatch = trimmed.match(/<iframe[^>]*\bsrc=["']([^"']+)["']/i);
  if (iframeSrcMatch?.[1]) {
    return iframeSrcMatch[1].replace(/&amp;/g, "&").trim();
  }
  return trimmed;
}

function isAllowedEmbedUrl(urlString: string): boolean {
  try {
    const parsed = new URL(urlString);
    return (
      parsed.protocol === "https:" &&
      ALLOWED_EMBED_HOSTS.has(parsed.hostname.toLowerCase())
    );
  } catch {
    return false;
  }
}

function buildGoogleEmbedFromQuery(query: string, zoom = 15): string {
  const safeZoom = Math.max(3, Math.min(20, Math.round(zoom || 15)));
  return `https://maps.google.com/maps?q=${encodeURIComponent(query)}&z=${safeZoom}&output=embed`;
}

function parseGoogleMapsEmbedFromUrl(rawUrl: string, fallbackZoom: number): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return "";
  }
  const host = parsed.hostname.toLowerCase();
  const isGoogleHost =
    host === "google.com" ||
    host === "www.google.com" ||
    host === "maps.google.com" ||
    host === "google.sk" ||
    host === "www.google.sk" ||
    host === "maps.google.sk" ||
    /^www\.google\.[a-z.]{2,6}$/.test(host) ||
    /^maps\.google\.[a-z.]{2,6}$/.test(host);

  if (!isGoogleHost) return "";

  if (parsed.pathname.includes("/maps/embed")) {
    return isAllowedEmbedUrl(parsed.toString()) ? parsed.toString() : "";
  }

  if (parsed.searchParams.get("output") === "embed") {
    return isAllowedEmbedUrl(parsed.toString()) ? parsed.toString() : "";
  }

  const atMatch = parsed.pathname.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/);
  if (atMatch) {
    const lat = Number(atMatch[1]);
    const lng = Number(atMatch[2]);
    const zoom = atMatch[3] ? Number(atMatch[3]) : fallbackZoom;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      return buildGoogleEmbedFromQuery(`${lat},${lng}`, zoom);
    }
  }

  const qParam =
    parsed.searchParams.get("q") ||
    parsed.searchParams.get("query") ||
    parsed.searchParams.get("ll") ||
    parsed.searchParams.get("center");
  if (qParam?.trim()) {
    return buildGoogleEmbedFromQuery(qParam.trim(), fallbackZoom);
  }

  const placeMatch = parsed.pathname.match(/\/maps\/place\/([^/]+)/);
  if (placeMatch?.[1]) {
    try {
      const placeName = decodeURIComponent(placeMatch[1].replace(/\+/g, " "));
      if (placeName.trim()) {
        return buildGoogleEmbedFromQuery(placeName.trim(), fallbackZoom);
      }
    } catch {
      // Ignore malformed encoding.
    }
  }

  return "";
}

export interface ResolvedMapConfig {
  embedSrc: string;
  externalUrl: string;
  isGoogleMapsLink: boolean;
}

export function resolveMapConfig(contact: ContactDetails): ResolvedMapConfig {
  const safeMapUrl = sanitizeExternalUrl(contact.mapUrl || "");
  const zoom = Math.max(3, Math.min(19, Math.round(Number(contact.mapZoom) || 15)));

  if (safeMapUrl) {
    const googleEmbed = parseGoogleMapsEmbedFromUrl(safeMapUrl, zoom);
    const externalUrl = safeMapUrl.includes("/maps/embed") && contact.address.trim()
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(contact.address.trim())}`
      : safeMapUrl;

    if (googleEmbed) {
      return {
        embedSrc: googleEmbed,
        externalUrl,
        isGoogleMapsLink: true,
      };
    }

    if (contact.latitude !== null && contact.longitude !== null) {
      return {
        embedSrc: buildGoogleEmbedFromQuery(`${contact.latitude},${contact.longitude}`, zoom),
        externalUrl,
        isGoogleMapsLink: true,
      };
    }

    if (contact.address.trim()) {
      return {
        embedSrc: buildGoogleEmbedFromQuery(contact.address.trim(), zoom),
        externalUrl,
        isGoogleMapsLink: true,
      };
    }

    return {
      embedSrc: "",
      externalUrl,
      isGoogleMapsLink: true,
    };
  }

  if (contact.latitude !== null && contact.longitude !== null) {
    const mapRadius = 0.035 / Math.pow(2, Math.max(0, zoom - 13));
    return {
      embedSrc: `https://www.openstreetmap.org/export/embed.html?bbox=${contact.longitude - mapRadius}%2C${contact.latitude - mapRadius}%2C${contact.longitude + mapRadius}%2C${contact.latitude + mapRadius}&layer=mapnik&marker=${contact.latitude}%2C${contact.longitude}`,
      externalUrl: `https://www.openstreetmap.org/?mlat=${contact.latitude}&mlon=${contact.longitude}#map=${zoom}/${contact.latitude}/${contact.longitude}`,
      isGoogleMapsLink: false,
    };
  }

  return {
    embedSrc: "",
    externalUrl: "",
    isGoogleMapsLink: false,
  };
}
