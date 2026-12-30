import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, useLocation, Link, Router as WouterRouter } from 'wouter';
import { ArrowDown, ArrowRight, ArrowUpRight, Briefcase, Check, Clock3, Cookie, Instagram, MapPin, Menu, Phone, X, Wine, Wheat, Utensils, Camera, Heart, LoaderCircle, LockKeyhole, LogOut, Plus, Save, Trash2, Upload, Eye, EyeOff, ExternalLink, KeyRound, Facebook, Mail, Languages, ZoomIn, SlidersHorizontal } from 'lucide-react';
import LanguageEditor from '@/components/admin/language-editor';
import {
  InlineEditProvider,
  EditPencil,
  useInlineEdit,
  readAdminDraft,
  writeAdminDraft,
  clearAdminDraft,
  setStoredInlineEditMode,
} from '@/components/inline-editor';
import {
  type SiteContent, type SectionKey, type Notice, type Popup, type Offering, type MenuItem, type GalleryItem, type JobOffer, type AdminSession, type LanguageCode, type EditableLanguage,
  getPublicSite, getAdminSession, loginAdmin, logoutAdmin, getAdminSite, saveAdminSite, changeAdminPassword, uploadAdminImage,
} from '@/lib/api';
import { DAY_LABELS, LOCALE_META, getPublicUiText, localizeSiteContent, type PublicUiKey } from '@/lib/localization';
import { extractMapUrlInput, resolveMapConfig, sanitizeExternalUrl } from '@/lib/maps';
import { buildSeoMetadata } from '@/lib/seo';

const queryClient = new QueryClient();
const heroFallback = '/images/chleboteka-hero.jpg';
const dayLabels = DAY_LABELS.sk;

type PublicLocaleContextValue = {
  language: LanguageCode;
  changeLanguage: (language: LanguageCode) => void;
  availableLanguages: LanguageCode[];
  uiOverrides: Record<string, string>;
};

const PublicLocaleContext = createContext<PublicLocaleContextValue>({
  language: 'sk',
  changeLanguage: () => undefined,
  availableLanguages: ['sk'],
  uiOverrides: {},
});

function usePublicLocale() {
  const context = useContext(PublicLocaleContext);
  return {
    ...context,
    t: (key: PublicUiKey) => getPublicUiText(context.language, key, context.uiOverrides),
  };
}

function useBrowserLanguage(enabled?: EditableLanguage[]): [LanguageCode, (language: LanguageCode) => void] {
  const [language, setLanguageState] = useState<LanguageCode>(() => {
    try {
      const stored = window.localStorage.getItem('chleboteka-language');
      return stored === 'en' || stored === 'de' || stored === 'uk' ? stored : 'sk';
    } catch {
      return 'sk';
    }
  });
  const changeLanguage = useCallback((next: LanguageCode) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem('chleboteka-language', next);
    } catch {
      // The language still changes for this page view if storage is unavailable.
    }
  }, []);
  useEffect(() => {
    if (language !== 'sk' && enabled && !enabled.includes(language)) changeLanguage('sk');
  }, [changeLanguage, enabled, language]);
  return [language, changeLanguage];
}

function LoadingState({ label = 'Chvíľku, pripravujeme…' }: { label?: string }) {
  return <div className="loading-state" role="status" data-testid="status-loading"><span className="skeleton-line" /><span>{label}</span></div>;
}
function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="error-state" role="alert" data-testid="status-error"><strong>Niečo sa nepodarilo.</strong><p>{message}</p>{retry && <button className="btn" onClick={retry} data-testid="button-retry">Skúsiť znova</button>}</div>;
}
function Brand({ content, inverse = false, editable = false }: { content?: SiteContent; inverse?: boolean; editable?: boolean }) {
  const { t } = usePublicLocale();
  const { isAdmin, editMode, editSiteField, editSiteImage } = useInlineEdit();
  const showEdit = editable && isAdmin && editMode;
  return <div className="inline-edit-wrap brand-edit-wrap">
    <Link href="/" className={`brand ${inverse ? 'brand-inverse' : ''}`} data-testid="link-home">
      {content?.logoUrl ? <img src={content.logoUrl} alt={content.siteName || 'Chlebotéka'} /> : <span className="brand-mark"><Wheat size={22} strokeWidth={1.7} /></span>}
      <span><b>{content?.siteName || 'Chlebotéka'}</b><small>{content?.tagline || t('brandTaglineFallback')}</small></span>
    </Link>
    {showEdit && (
      <span className="brand-edit-tools">
        <EditPencil label="Logo stránky" onClick={() => editSiteImage('logoUrl', 'Logo stránky')} testId="pencil-logo" />
        <EditPencil label="Názov podniku" onClick={() => editSiteField('siteName', 'Názov podniku')} testId="pencil-site-name" />
        <EditPencil label="Krátky podpis" onClick={() => editSiteField('tagline', 'Krátky podpis pod názvom')} testId="pencil-tagline" />
      </span>
    )}
  </div>;
}
function SocialLinks({ content, className = '' }: { content?: SiteContent; className?: string }) {
  const { t } = usePublicLocale();
  const instagramUrl = sanitizeExternalUrl(content?.instagramUrl || '');
  const facebookUrl = sanitizeExternalUrl(content?.facebookUrl || '');
  if (!instagramUrl && !facebookUrl) return null;
  return <div className={className}>
    {instagramUrl && <a href={instagramUrl} target="_blank" rel="noreferrer" aria-label={t('instagramAria')} data-testid={className.includes('header') ? 'link-header-instagram' : 'link-instagram'}><Instagram size={17} /></a>}
    {facebookUrl && <a href={facebookUrl} target="_blank" rel="noreferrer" aria-label={t('facebookAria')} data-testid={className.includes('header') ? 'link-header-facebook' : 'link-facebook'}><Facebook size={17} /></a>}
  </div>;
}
function Header({ content }: { content?: SiteContent }) {
  const { language, changeLanguage, availableLanguages, t } = usePublicLocale();
  const { editUiKey } = useInlineEdit();
  const [open, setOpen] = useState(false);
  const [location, setLocation] = useLocation();
  useEffect(() => setOpen(false), [location]);
  const showHolidays = Boolean(content?.sections?.holidayHours);
  const showCareers = content?.sections?.careers !== false;
  const links: [string, PublicUiKey, string][] = [
    ['/', 'homeNav', 'Menu – Domov'],
    ['/ponuka', 'offerNav', 'Menu – Ponuka'],
    ['/galeria', 'galleryNav', 'Menu – Galéria'],
    ['/kontakt', 'contactNav', 'Menu – Kontakt'],
  ];
  const handleHolidaysClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    setOpen(false);
    const scrollToSection = () => {
      document.getElementById('sviatky')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (location === '/' || location === '/kontakt') {
      scrollToSection();
      return;
    }
    setLocation('/');
    window.setTimeout(scrollToSection, 120);
  };
  return <header className="site-header">
    <div className="header-inner"><Brand content={content} editable />
      <nav className={`main-nav ${open ? 'nav-open' : ''}`} aria-label={t('navigation')}>
        {links.map(([href, key, label]) => <span className="inline-edit-wrap" key={href}><Link href={href} className={location === href ? 'nav-link active' : 'nav-link'} data-testid={`link-nav-${key}`}>{t(key)}</Link><EditPencil label={label} onClick={() => editUiKey(key, label)} testId={`pencil-ui-${key}`} /></span>)}
        {showCareers && <span className="inline-edit-wrap"><Link href="/pracovne-ponuky" className={location === '/pracovne-ponuky' ? 'nav-link active' : 'nav-link'} data-testid="link-nav-careers">{t('careersNav')}</Link><EditPencil label="Menu – Pracovné ponuky" onClick={() => editUiKey('careersNav', 'Menu – Pracovné ponuky')} testId="pencil-ui-careersNav" /></span>}
        {showHolidays && <span className="inline-edit-wrap"><a href="/#sviatky" className="nav-link" onClick={handleHolidaysClick} data-testid="link-nav-holidayHours">{t('holidayNav')}</a><EditPencil label="Menu – Sviatky" onClick={() => editUiKey('holidayNav', 'Menu – Sviatky')} testId="pencil-ui-holidayNav" /></span>}
        <span className="inline-edit-wrap"><Link className="nav-book" href="/kontakt" data-testid="link-stol">{t('visit')} <ArrowUpRight size={15} /></Link><EditPencil label="Tlačidlo v hlavičke" onClick={() => editUiKey('visit', 'Tlačidlo v hlavičke')} testId="pencil-ui-visit" /></span>
        <SocialLinks content={content} className="header-socials" />
        <label className="language-picker">
          <span className="sr-only">{t('language')}</span>
          <select aria-label={t('language')} value={language} onChange={event => changeLanguage(event.target.value as LanguageCode)} data-testid="select-language">
            {availableLanguages.map(code => <option key={code} value={code}>{LOCALE_META[code].flag} {LOCALE_META[code].name}</option>)}
          </select>
        </label>
      </nav>
      <button className="menu-toggle" aria-label={open ? t('closeMenu') : t('openMenu')} aria-expanded={open} onClick={() => setOpen(!open)} data-testid="button-menu">{open ? <X /> : <Menu />}</button>
    </div>
  </header>;
}
function Footer({ content, onOpenPrivacy }: { content?: SiteContent; onOpenPrivacy?: () => void }) {
  const { t } = usePublicLocale();
  const { editUiKey } = useInlineEdit();
  const privacyLinkLabel = content?.cookieNotice?.privacyLinkLabel || 'Cookies/Spracovanie osobných údajov';
  const instagramUrl = sanitizeExternalUrl(content?.instagramUrl || '');
  const facebookUrl = sanitizeExternalUrl(content?.facebookUrl || '');
  return <footer className="site-footer">
    <div className="footer-top">
      <Brand content={content} inverse />
      <div className="inline-edit-wrap"><p>{t('footerPitch')}</p><EditPencil label="Text v pätičke" light onClick={() => editUiKey('footerPitch', 'Text v pätičke', true)} testId="pencil-ui-footerPitch" /></div>
      <div className="inline-edit-wrap"><Link href="/kontakt" className="footer-cta" data-testid="link-footer-kontakt">{t('footerContact')} <ArrowUpRight size={16} /></Link><EditPencil label="Odkaz na kontakt v pätičke" light onClick={() => editUiKey('footerContact', 'Odkaz na kontakt v pätičke')} testId="pencil-ui-footerContact" /></div>
    </div>
    <div className="footer-bottom">
      <div className="footer-legal">
        <span>© {new Date().getFullYear()} {content?.siteName || 'Chlebotéka'}</span>
        {onOpenPrivacy && (
          <>
            <span className="footer-legal-sep" aria-hidden="true">·</span>
            <button
              type="button"
              className="footer-legal-link"
              onClick={onOpenPrivacy}
              data-testid="button-privacy-notice"
            >
              {privacyLinkLabel}
            </button>
          </>
        )}
      </div>
      <div className="socials">
        {instagramUrl && <a href={instagramUrl} target="_blank" rel="noreferrer" aria-label={t('instagramAria')} data-testid="link-instagram"><Instagram size={17} /></a>}
        {facebookUrl && <a href={facebookUrl} target="_blank" rel="noreferrer" aria-label={t('facebookAria')} data-testid="link-facebook"><Facebook size={17} /></a>}
        <span className="inline-edit-wrap"><Link href="/admin" data-testid="link-admin">{t('adminLink')}</Link><EditPencil label="Názov odkazu na administráciu" light onClick={() => editUiKey('adminLink', 'Názov odkazu na administráciu')} testId="pencil-ui-adminLink" /></span>
      </div>
    </div>
  </footer>;
}
function NoticeStrip({ content }: { content: SiteContent }) {
  const notices = content.notices.filter(n => n.active);
  if (!notices.length) return null;
  return <div className="notice-strip" data-testid="notice-strip">{notices.map(n => <span className="notice-item" key={n.id} data-testid={`notice-${n.id}`}>{n.text}</span>)}</div>;
}
function PopupLayer({ content }: { content: SiteContent }) {
  const { t } = usePublicLocale();
  const [location] = useLocation();
  const activePopups = content.popups.filter(p => p.active && p.showOnEveryPage);
  const popupSignature = activePopups.map(p => p.id).join('|');
  const [popupIndex, setPopupIndex] = useState(0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    setPopupIndex(0);
    setVisible(activePopups.length > 0);
  }, [location, popupSignature]);
  const popup: Popup | null = activePopups[popupIndex] ?? null;
  const dismiss = useCallback(() => {
    if (popupIndex + 1 < activePopups.length) setPopupIndex(index => index + 1);
    else setVisible(false);
  }, [activePopups.length, popupIndex]);
  useEffect(() => {
    if (!popup || !visible) return;
    const durationSec = Math.max(1, Math.min(300, Math.round(Number(popup.durationSeconds) || 15)));
    const timer = window.setTimeout(dismiss, durationSec * 1000);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [popup, visible, location, popupIndex, dismiss]);
  if (!popup || !visible) return null;
  return <div className="popup-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) dismiss(); }}><section className={`popup-card${popup.imageUrl ? '' : ' popup-no-image'}`} role="dialog" aria-modal="true" aria-labelledby="popup-title" data-testid={`popup-${popup.id}`}>
    <button type="button" className="popup-close" onClick={dismiss} aria-label={t('closeNotice')} data-testid="button-popup-close"><X size={19} /></button>
    {popup.imageUrl && <img src={popup.imageUrl} alt="" />}
    <div className="popup-copy">
      <span className="section-kicker">{t('popupKicker')}</span>
      <h2 id="popup-title" className="serif">{popup.title}</h2>
      <p>{popup.body}</p>
      <div className="popup-actions">
        {popup.buttonLabel && popup.buttonUrl && <a className="btn" href={popup.buttonUrl}>{popup.buttonLabel}<ArrowRight size={16} /></a>}
        <button type="button" className="btn-outline popup-dismiss-btn" onClick={dismiss} data-testid="button-popup-dismiss">{t('popupCloseButton')}</button>
      </div>
    </div>
  </section></div>;
}
const COOKIE_CONSENT_KEY = 'chleboteka-cookie-consent';
function readStoredCookieChoice(): 'accepted' | 'declined' | null {
  try {
    const val = window.localStorage.getItem(COOKIE_CONSENT_KEY);
    return val === 'accepted' || val === 'declined' ? val : null;
  } catch {
    return null;
  }
}
function CookieBanner({ content }: { content: SiteContent }) {
  const { t } = usePublicLocale();
  const settings = content.cookieNotice;
  const [choice, setChoice] = useState<'accepted' | 'declined' | null>(() => readStoredCookieChoice());
  if (!settings?.enabled || choice !== null) return null;
  const choose = (next: 'accepted' | 'declined') => {
    setChoice(next);
    try {
      window.localStorage.setItem(COOKIE_CONSENT_KEY, next);
    } catch {
      // Dismisses for this page session if localStorage is unavailable.
    }
  };
  return <aside className="cookie-banner" role="region" aria-label={t('cookieBannerAria')} data-testid="cookie-banner">
    <div className="cookie-banner-inner">
      <p className="cookie-banner-copy" data-testid="cookie-banner-text">{settings.bannerText}</p>
      <div className="cookie-banner-actions">
        <button type="button" className="cookie-btn-secondary" onClick={() => choose('declined')} data-testid="button-cookie-decline">
          {settings.declineLabel || 'Nesúhlasím'}
        </button>
        <button type="button" className="cookie-btn-primary" onClick={() => choose('accepted')} data-testid="button-cookie-accept">
          {settings.acceptLabel || 'Súhlasím'}
        </button>
      </div>
    </div>
  </aside>;
}
function PrivacyNoticeModal({ content, open, onClose }: { content: SiteContent; open: boolean; onClose: () => void }) {
  const { t } = usePublicLocale();
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);
  if (!open) return null;
  const settings = content.cookieNotice;
  return <div className="popup-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="privacy-card" role="dialog" aria-modal="true" aria-labelledby="privacy-modal-title" data-testid="privacy-modal">
      <button type="button" className="popup-close" onClick={onClose} aria-label={t('closeNotice')} data-testid="button-privacy-close"><X size={19} /></button>
      <span className="section-kicker">{content.siteName || 'Chlebotéka'}</span>
      <h2 id="privacy-modal-title" className="serif">{settings?.privacyTitle || 'Cookies / Spracovanie osobných údajov'}</h2>
      <p data-testid="privacy-modal-body">{settings?.privacyBody}</p>
      <button type="button" className="btn" onClick={onClose} data-testid="button-privacy-ok">{t('privacyCloseButton')}</button>
    </section>
  </div>;
}
function PublicFrame({ children, content, language, onLanguageChange }: { children: ReactNode; content: SiteContent; language: LanguageCode; onLanguageChange: (language: LanguageCode) => void }) {
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const availableLanguages: LanguageCode[] = ['sk', ...content.enabledLanguages];
  const uiOverrides = language === 'sk' ? (content.uiTexts ?? {}) : (content.translations[language]?.ui ?? {});
  return <PublicLocaleContext.Provider value={{ language, changeLanguage: onLanguageChange, availableLanguages, uiOverrides }}><NoticeStrip content={content} /><Header content={content} />{children}<Footer content={content} onOpenPrivacy={() => setPrivacyOpen(true)} /><PopupLayer content={content} /><CookieBanner content={content} /><PrivacyNoticeModal content={content} open={privacyOpen} onClose={() => setPrivacyOpen(false)} /></PublicLocaleContext.Provider>;
}
function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string) {
  let element = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attrName, attrValue);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
}
function upsertLinkTag(rel: string, href: string) {
  let element = document.head.querySelector(`link[rel="${rel}"]`);
  if (!element) {
    element = document.createElement('link');
    element.setAttribute('rel', rel);
    document.head.appendChild(element);
  }
  element.setAttribute('href', href);
}
function upsertJsonLd(jsonLd: Record<string, unknown>) {
  let script = document.getElementById('chleboteka-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'chleboteka-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(jsonLd);
}
function PageData({ page }: { page: (content: SiteContent, t: (key: PublicUiKey) => string, language: LanguageCode) => ReactNode }) {
  const [location] = useLocation();
  const { data, isLoading, isError, error, refetch } = useQuery({ queryKey: ['public-site'], queryFn: getPublicSite });
  const sessionQuery = useQuery({ queryKey: ['admin-session'], queryFn: getAdminSession, retry: false, staleTime: 30_000 });
  const [language, changeLanguage] = useBrowserLanguage(data?.enabledLanguages);
  const seoPreview = useMemo(() => data ? localizeSiteContent(data, language) : null, [data, language]);
  useEffect(() => {
    if (!seoPreview) return;
    const seo = buildSeoMetadata(seoPreview, language, window.location.origin, location || window.location.pathname || '/');
    document.documentElement.lang = language;
    document.title = seo.title;
    upsertMetaTag('name', 'robots', seo.robots);
    upsertMetaTag('name', 'description', seo.description);
    upsertLinkTag('canonical', seo.canonicalUrl);
    upsertMetaTag('property', 'og:site_name', seo.siteName);
    upsertMetaTag('property', 'og:title', seo.title);
    upsertMetaTag('property', 'og:description', seo.description);
    upsertMetaTag('property', 'og:type', 'website');
    upsertMetaTag('property', 'og:locale', seo.ogLocale);
    upsertMetaTag('property', 'og:url', seo.canonicalUrl);
    if (seo.imageUrl) {
      upsertMetaTag('property', 'og:image', seo.imageUrl);
      upsertMetaTag('property', 'og:image:alt', seo.imageAlt);
      upsertMetaTag('name', 'twitter:image', seo.imageUrl);
    }
    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', seo.title);
    upsertMetaTag('name', 'twitter:description', seo.description);
    upsertJsonLd(seo.jsonLd);
    if (seoPreview.logoUrl) {
      upsertLinkTag('icon', seoPreview.logoUrl);
    } else {
      upsertLinkTag('icon', '/favicon.svg');
    }
  }, [language, seoPreview, location]);
  if (isLoading) return <><Header /><main className="page-loading"><LoadingState label={getPublicUiText(language, 'loadingPage')} /></main></>;
  if (isError || !data) return <><Header /><main className="page-loading"><ErrorState message={error instanceof Error ? error.message : getPublicUiText(language, 'errorText')} retry={() => void refetch()} /></main></>;
  return <InlineEditProvider baseContent={data} session={sessionQuery.data} language={language}>
    {(effectiveContent) => {
      const localized = localizeSiteContent(effectiveContent, language);
      const t = (key: PublicUiKey) => getPublicUiText(language, key, language === 'sk' ? localized.uiTexts : localized.translations[language]?.ui);
      return <PublicFrame content={localized} language={language} onLanguageChange={changeLanguage}>{page(localized, t, language)}</PublicFrame>;
    }}
  </InlineEditProvider>;
}
function HomePage() {
  return <PageData page={(content, t) => <HomePageInner content={content} t={t} />}/>;
}
function HomePageInner({ content, t }: { content: SiteContent; t: (key: PublicUiKey) => string }) {
  const { editUiKey, editSiteField, editSiteImage, editContactField } = useInlineEdit();
  const activeOfferings = content.offerings.filter(item => item.active && content.sections[item.category]).slice(0, 3);
  const image = content.heroImageUrl || heroFallback;
  return <main>
    {content.sections.hero && <section className="hero" style={{ backgroundImage: `linear-gradient(90deg, rgba(36,26,20,.82) 0%, rgba(36,26,20,.57) 42%, rgba(36,26,20,.06) 100%), url("${image}")` }}>
      <EditPencil label="Úvodná fotka" variant="image" onClick={() => editSiteImage('heroImageUrl', 'Hlavná fotografia úvodu')} testId="pencil-hero-image" />
      <div className="hero-content fade-up">
        <span className="hero-eyebrow"><i /> {t('heroEyebrow')}<EditPencil label="Krátky nadpis úvodu" light onClick={() => editUiKey('heroEyebrow', 'Krátky nadpis úvodu')} testId="pencil-ui-heroEyebrow" /></span>
        <h1 className="serif inline-block-heading">{content.heroTitle || t('storyTitleFallback')}<EditPencil label="Nadpis úvodu" light onClick={() => editSiteField('heroTitle', 'Nadpis úvodu', true)} testId="pencil-hero-title" /></h1>
        <p className="inline-block-copy">{content.heroDescription || content.tagline}<EditPencil label="Text úvodu" light onClick={() => editSiteField('heroDescription', 'Text úvodu', true)} testId="pencil-hero-description" /></p>
        <div className="hero-actions">
          <span className="inline-edit-wrap"><Link className="btn" href="/ponuka" data-testid="button-hero-ponuka">{t('heroOffer')} <ArrowRight size={17}/></Link><EditPencil label="Tlačidlo Pozrieť ponuku" light onClick={() => editUiKey('heroOffer', 'Tlačidlo Pozrieť ponuku')} testId="pencil-ui-heroOffer" /></span>
          <span className="inline-edit-wrap"><Link href="/kontakt" className="hero-text-link" data-testid="button-hero-kontakt">{t('heroCome')} <ArrowDown size={15}/></Link><EditPencil label="Odkaz Príďte k nám" light onClick={() => editUiKey('heroCome', 'Odkaz Príďte k nám')} testId="pencil-ui-heroCome" /></span>
        </div>
      </div>
      <div className="hero-caption">
        <span className="inline-edit-wrap">{t('heroBakeCaption')}<EditPencil label="Popis pečenia" light onClick={() => editUiKey('heroBakeCaption', 'Popis fotografie – pečenie')} /></span>
        <span className="inline-edit-wrap">{content.contact.address || t('heroAddressFallback')}<EditPencil label="Adresa v úvode" light onClick={() => editContactField('address', 'Adresa')} /></span>
      </div>
    </section>}
    <div className="day-ribbon">
      <span className="inline-edit-wrap"><Wheat size={18}/> {t('ribbonBread')}<EditPencil label="Pás – chlieb" onClick={() => editUiKey('ribbonBread', 'Pás – chlieb')} /></span>
      <span className="inline-edit-wrap"><Wine size={18}/> {t('ribbonWine')}<EditPencil label="Pás – víno" onClick={() => editUiKey('ribbonWine', 'Pás – víno')} /></span>
      <span className="inline-edit-wrap"><Utensils size={18}/> {t('ribbonLunch')}<EditPencil label="Pás – obed" onClick={() => editUiKey('ribbonLunch', 'Pás – obed')} /></span>
    </div>
    {content.sections.about && <section className="story-section content-wrap">
      <div className="story-stamp">
        <span className="inline-edit-wrap">{t('storyStampTop')}<EditPencil label="Pečiatka – horný riadok" onClick={() => editUiKey('storyStampTop', 'Pečiatka – horný riadok')} /></span>
        <b className="inline-edit-wrap">{t('storyStampBottom')}<EditPencil label="Pečiatka – dolný riadok" onClick={() => editUiKey('storyStampBottom', 'Pečiatka – dolný riadok')} /></b>
      </div>
      <div className="story-copy">
        <span className="section-kicker inline-edit-wrap">{t('storyKicker')}<EditPencil label="Krátky nadpis príbehu" onClick={() => editUiKey('storyKicker', 'Krátky nadpis príbehu')} /></span>
        <h2 className="serif inline-block-heading">{content.aboutTitle || t('storyTitleFallback')}<EditPencil label="Nadpis príbehu" onClick={() => editSiteField('aboutTitle', 'Nadpis príbehu')} testId="pencil-about-title" /></h2>
        <p className="inline-block-copy">{content.aboutText || t('storyTextFallback')}<EditPencil label="Text príbehu" onClick={() => editSiteField('aboutText', 'Text príbehu', true)} testId="pencil-about-text" /></p>
        <span className="inline-edit-wrap"><Link className="under-link" href="/ponuka" data-testid="link-pribeh">{t('storyLink')} <ArrowRight size={16}/></Link><EditPencil label="Odkaz príbehu" onClick={() => editUiKey('storyLink', 'Odkaz na ponuku príbehu')} /></span>
      </div>
    </section>}
    {(content.sections.bakery || content.sections.wine || content.sections.lunch) && <section className="offer-preview">
      <div className="section-heading content-wrap">
        <div>
          <span className="section-kicker inline-edit-wrap">{t('offerPreviewKicker')}<EditPencil label="Krátky nadpis ponuky" onClick={() => editUiKey('offerPreviewKicker', 'Krátky nadpis ponuky')} /></span>
          <h2 className="serif inline-block-heading">{t('offerPreviewTitle')}<EditPencil label="Nadpis ponuky" onClick={() => editUiKey('offerPreviewTitle', 'Nadpis ponuky', true)} testId="pencil-ui-offerPreviewTitle" /></h2>
        </div>
        <Link href="/ponuka" className="round-link" aria-label={t('allOfferAria')} data-testid="link-cela-ponuka"><ArrowUpRight/></Link>
      </div>
      <div className="preview-grid content-wrap">{activeOfferings.length ? activeOfferings.map((item, i) => <OfferingCard key={item.id} item={item} index={i}/>) : <div className="empty-note" data-testid="empty-offerings">{t('offerEmpty')}</div>}</div>
    </section>}
    {content.sections.lunch && <section className="lunch-band"><div className="lunch-inner content-wrap">
      <div>
        <span className="section-kicker inline-edit-wrap">{t('lunchKicker')}<EditPencil label="Krátky nadpis obeda" light onClick={() => editUiKey('lunchKicker', 'Krátky nadpis obeda')} /></span>
        <h2 className="serif inline-block-heading">{t('lunchTitle')}<EditPencil label="Nadpis obeda" light onClick={() => editUiKey('lunchTitle', 'Nadpis obeda')} /></h2>
        <p className="inline-block-copy">{t('lunchText')}<EditPencil label="Text obeda" light onClick={() => editUiKey('lunchText', 'Text obeda', true)} /></p>
      </div>
      <span className="inline-edit-wrap"><Link className="btn btn-light" href="/ponuka" data-testid="link-denne-menu">{t('lunchMenuLink')} <ArrowRight size={16}/></Link><EditPencil label="Tlačidlo Denné menu" light onClick={() => editUiKey('lunchMenuLink', 'Tlačidlo Denné menu')} /></span>
    </div></section>}
    {content.sections.gallery && <GalleryTeaser content={content}/>}
    {content.sections.holidayHours && <HolidayHoursBand content={content}/>}
    {content.sections.contact && <ContactBand content={content}/>}
  </main>;
}
function OfferingCard({ item, index }: { item: Offering; index: number }) {
  const { t } = usePublicLocale();
  const { editOfferingField, editOfferingImage } = useInlineEdit();
  return <article className={`offering-card offer-${index}`} data-testid={`card-offering-${item.id}`}>
    <div className="offering-media-wrap">
      <EditPencil label="Zmeniť obrázok" variant="image" onClick={() => editOfferingImage(item.id, `Obrázok: ${item.title}`)} testId={`pencil-offering-image-${item.id}`} />
      {item.imageUrl ? <img src={item.imageUrl} alt={item.title}/> : <div className={`offer-art art-${item.category}`}><span>{item.category === 'wine' ? <Wine/> : item.category === 'lunch' ? <Utensils/> : <Wheat/>}</span></div>}
    </div>
    <div className="offering-copy">
      <span className="section-kicker">{({ bakery:t('catBakery'), wine:t('catWine'), lunch:t('catLunch'), evening:t('catEvening') } as Record<string,string>)[item.category]}</span>
      <h3 className="serif inline-block-heading">{item.title}<EditPencil label="Názov karty" onClick={() => editOfferingField(item.id, 'title', 'Názov karty ponuky')} testId={`pencil-offering-title-${item.id}`} /></h3>
      <p className="inline-block-copy">{item.description}<EditPencil label="Popis karty" onClick={() => editOfferingField(item.id, 'description', 'Popis karty ponuky', true)} testId={`pencil-offering-desc-${item.id}`} /></p>
    </div>
  </article>;
}
function GalleryTeaser({ content }: { content: SiteContent }) {
  const { t } = usePublicLocale();
  const { editUiKey, editGalleryImage, editGalleryCaption } = useInlineEdit();
  const items = content.gallery.filter(item => item.active).slice(0, 3);
  if (!items.length) return null;
  return <section className="gallery-teaser content-wrap">
    <div className="gallery-heading">
      <div>
        <span className="section-kicker inline-edit-wrap">{t('galleryKicker')}<EditPencil label="Krátky nadpis galérie" onClick={() => editUiKey('galleryKicker', 'Krátky nadpis galérie')} /></span>
        <h2 className="serif inline-block-heading">{t('galleryTitle')}<EditPencil label="Nadpis galérie" onClick={() => editUiKey('galleryTitle', 'Nadpis galérie')} /></h2>
      </div>
      <span className="inline-edit-wrap"><Link className="under-link" href="/galeria" data-testid="link-galeria-vsetko">{t('galleryAll')} <ArrowRight size={16}/></Link><EditPencil label="Odkaz na celú galériu" onClick={() => editUiKey('galleryAll', 'Odkaz na celú galériu')} /></span>
    </div>
    <div className="teaser-photos">{items.map((item, i) => <div key={item.id} className={`teaser-photo photo-${i}`}>
      <EditPencil label="Zmeniť fotku" variant="image" onClick={() => editGalleryImage(item.id, 'Fotografia v galérii')} />
      <Link href="/galeria" className="teaser-photo-link" data-testid={`link-foto-${item.id}`}>
        <img src={item.imageUrl} alt={item.caption || content.siteName} />
        <span>{item.caption}</span>
      </Link>
      <div className="inline-caption-pencil"><EditPencil label="Popis fotky" light onClick={() => editGalleryCaption(item.id, 'Popis fotografie')} /></div>
    </div>)}</div>
  </section>;
}
function ImageLightboxModal({ imageUrl, alt, onClose }: { imageUrl: string | null; alt: string; onClose: () => void }) {
  const { t } = usePublicLocale();
  useEffect(() => {
    if (!imageUrl) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [imageUrl, onClose]);
  if (!imageUrl) return null;
  return <div className="lightbox-backdrop" role="presentation" onClick={event => { if (event.target === event.currentTarget) onClose(); }} data-testid="lightbox-backdrop">
    <div className="lightbox-dialog" role="dialog" aria-modal="true" aria-label={alt} data-testid="lightbox-dialog">
      <button type="button" className="lightbox-close" onClick={onClose} aria-label={t('closeNotice')} data-testid="button-lightbox-close"><X size={20} /></button>
      <img src={imageUrl} alt={alt} data-testid="lightbox-image" />
      {alt && <p className="lightbox-caption">{alt}</p>}
    </div>
  </div>;
}
function HolidayHoursBand({ content }: { content: SiteContent }) {
  const { t } = usePublicLocale();
  const { editUiKey, editHolidayField, editHolidayImage, isAdmin, editMode } = useInlineEdit();
  const [zoomed, setZoomed] = useState(false);
  const holiday = content.holidayHours;
  const title = holiday?.title || 'Sviatky – Otváracie hodiny';
  const text = holiday?.text || '';
  const imageUrl = holiday?.imageUrl || '';
  useEffect(() => {
    if (window.location.hash === '#sviatky') {
      window.setTimeout(() => {
        document.getElementById('sviatky')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  }, []);
  return <section className="holiday-hours-band" id="sviatky" data-testid="section-holiday-hours">
    <div className="holiday-hours-inner content-wrap">
      <span className="section-kicker inline-edit-wrap">{t('holidayHoursKicker')}<EditPencil label="Krátky nadpis sviatkov" onClick={() => editUiKey('holidayHoursKicker', 'Krátky nadpis sviatočných hodín')} /></span>
      <h2 className="serif inline-block-heading">{title}<EditPencil label="Nadpis sviatkov" onClick={() => editHolidayField('title', 'Nadpis: Sviatky – Otváracie hodiny')} testId="pencil-holiday-title" /></h2>
      {(text || (isAdmin && editMode)) && <p className="holiday-hours-text inline-block-copy" data-testid="holiday-hours-text">{text || 'Pridajte text k otváracím hodinám…'}<EditPencil label="Text sviatkov" onClick={() => editHolidayField('text', 'Text: Sviatky – Otváracie hodiny', true)} testId="pencil-holiday-text" /></p>}
      {(imageUrl || (isAdmin && editMode)) && (
        <div className="holiday-hours-media">
          <EditPencil label={imageUrl ? 'Zmeniť fotku' : 'Nahrať fotku'} variant="image" onClick={() => editHolidayImage('Fotografia: Sviatky – Otváracie hodiny')} testId="pencil-holiday-image" />
          {imageUrl ? (
            <button
              type="button"
              className="holiday-hours-image-btn"
              onClick={() => setZoomed(true)}
              aria-label={`${title} – ${t('zoomImage')}`}
              data-testid="button-holiday-image-zoom"
            >
              <img src={imageUrl} alt={title} data-testid="holiday-hours-image" />
              <span className="holiday-hours-zoom-bar">
                <span>{t('zoomImage')}</span>
                <ZoomIn size={16} />
              </span>
            </button>
          ) : (
            <div className="holiday-hours-empty-placeholder">Bez fotografie — kliknite na „Nahrať fotku“</div>
          )}
        </div>
      )}
    </div>
    <ImageLightboxModal imageUrl={zoomed ? imageUrl : null} alt={title} onClose={() => setZoomed(false)} />
  </section>;
}
function ContactBand({ content }: { content: SiteContent }) {
  const { t } = usePublicLocale();
  const { editUiKey, editContactField } = useInlineEdit();
  return <section className="contact-band"><div className="contact-band-inner content-wrap">
    <div>
      <span className="section-kicker inline-edit-wrap">{t('contactBandKicker')}<EditPencil label="Krátky nadpis kontaktného pásu" onClick={() => editUiKey('contactBandKicker', 'Krátky nadpis kontaktného pásu')} /></span>
      <h2 className="serif inline-block-heading">{t('contactBandTitle')}<EditPencil label="Nadpis kontaktného pásu" onClick={() => editUiKey('contactBandTitle', 'Nadpis kontaktného pásu', true)} /></h2>
    </div>
    <div className="contact-quick">
      {content.contact.address && <p className="inline-edit-wrap"><MapPin size={17}/>{content.contact.address}<EditPencil label="Adresa" onClick={() => editContactField('address', 'Adresa')} /></p>}
      {content.contact.phone && <span className="inline-edit-wrap"><a href={`tel:${content.contact.phone}`}><Phone size={17}/>{content.contact.phone}</a><EditPencil label="Telefón" onClick={() => editContactField('phone', 'Telefón')} /></span>}
      <span className="inline-edit-wrap"><Link className="contact-link" href="/kontakt" data-testid="link-kontakt-detail">{t('contactBandLink')} <ArrowRight size={16}/></Link><EditPencil label="Odkaz na adresu a hodiny" onClick={() => editUiKey('contactBandLink', 'Odkaz na adresu a hodiny')} /></span>
    </div>
  </div></section>;
}
function PageIntro({ kicker, title, text, kickerKey, titleKey, textKey }: { kicker: string; title: string; text?: string; kickerKey?: PublicUiKey; titleKey?: PublicUiKey; textKey?: PublicUiKey }) {
  const { editUiKey } = useInlineEdit();
  return <div className="page-intro content-wrap">
    <span className="section-kicker inline-edit-wrap">{kicker}{kickerKey && <EditPencil label="Krátky nadpis stránky" onClick={() => editUiKey(kickerKey, 'Krátky nadpis stránky')} />}</span>
    <h1 className="serif inline-block-heading">{title}{titleKey && <EditPencil label="Nadpis stránky" onClick={() => editUiKey(titleKey, 'Nadpis stránky')} />}</h1>
    {text && <p className="inline-block-copy">{text}{textKey && <EditPencil label="Úvodný text stránky" onClick={() => editUiKey(textKey, 'Úvodný text stránky', true)} />}</p>}
  </div>;
}
function OfferPage() {
  return <PageData page={(content, t) => <OfferPageInner content={content} t={t} />}/>;
}
function OfferPageInner({ content, t }: { content: SiteContent; t: (key: PublicUiKey) => string }) {
  const { editUiKey, editMenuItemField, isAdmin, editMode, addOffering } = useInlineEdit();
  const cats: {key:'bakery'|'wine'|'lunch'|'evening';label:PublicUiKey;title:PublicUiKey;enabled:boolean}[] = [
    {key:'bakery',label:'offerCatBakery',title:'offerTitleBakery',enabled:content.sections.bakery},
    {key:'wine',label:'offerCatWine',title:'offerTitleWine',enabled:content.sections.wine},
    {key:'lunch',label:'offerCatLunch',title:'offerTitleLunch',enabled:content.sections.lunch},
    {key:'evening',label:'offerCatEvening',title:'offerTitleEvening',enabled:content.sections.evening},
  ];
  const menu = content.menuItems.filter(item => item.active);
  const visibleCats = cats.filter(category => category.enabled);
  return <main className="inner-page offer-page">
    <PageIntro kicker={t('offerPageKicker')} title={t('offerPageTitle')} text={t('offerPageText')} kickerKey="offerPageKicker" titleKey="offerPageTitle" textKey="offerPageText"/>
    <div className="offer-category-nav content-wrap">{visibleCats.map(({key,label})=><span className="inline-edit-wrap" key={key}><a href={`#${key}`} data-testid={`link-skupina-${key}`}>{t(label)}<ArrowDown size={14}/></a><EditPencil label="Názov kategórie" onClick={() => editUiKey(label, 'Názov kategórie ponuky')} /></span>)}</div>
    {visibleCats.map(({key,label,title}) => {
      const items = content.offerings.filter(x => x.active && x.category === key);
      const count = items.length;
      return <section className={`offer-section section-${key}`} id={key} key={key}><div className="content-wrap">
        <div className="offer-section-head">
          <div>
            <span className="section-kicker inline-edit-wrap">{t(label)}<EditPencil label="Štítok sekcie" onClick={() => editUiKey(label, 'Štítok sekcie ponuky')} /></span>
            <h2 className="serif inline-block-heading">{t(title)}<EditPencil label="Nadpis sekcie" onClick={() => editUiKey(title, 'Nadpis sekcie ponuky')} /></h2>
          </div>
          {isAdmin && editMode && (
            <button type="button" className="btn-outline inline-add-card-btn" onClick={() => addOffering(key)} data-testid={`button-inline-add-${key}`}>
              <Plus size={15}/> Pridať kartu
            </button>
          )}
        </div>
        {count > 0 ? (
          <div className="offer-list" data-count={count === 1 ? '1' : count === 2 ? '2' : 'many'}>
            {items.map((item,i)=><OfferingCard key={item.id} item={item} index={i}/>)}
          </div>
        ) : (
          <p className="empty-inline" data-testid={`empty-${key}`}>{t('offerEmptyItem')}</p>
        )}
      {key === 'lunch' && menu.length > 0 && <div className="menu-board">
        <div className="menu-title">
          <span className="section-kicker inline-edit-wrap">{t('menuKicker')}<EditPencil label="Štítok menu" onClick={() => editUiKey('menuKicker', 'Krátky nadpis jedálneho lístka')} /></span>
          <h3 className="serif inline-block-heading">{t('menuTitle')}<EditPencil label="Nadpis menu" onClick={() => editUiKey('menuTitle', 'Nadpis jedálneho lístka')} /></h3>
        </div>
        {menu.map(item=><div className="menu-row" key={item.id} data-testid={`menu-item-${item.id}`}>
          <div>
            <small className="inline-edit-wrap">{item.category}<EditPencil label="Kategória jedla" onClick={() => editMenuItemField(item.id, 'category', 'Kategória jedla')} /></small>
            <h4 className="inline-block-heading">{item.title}<EditPencil label="Názov jedla" onClick={() => editMenuItemField(item.id, 'title', 'Názov jedla')} /></h4>
            <p className="inline-block-copy">{item.description}<EditPencil label="Popis jedla" onClick={() => editMenuItemField(item.id, 'description', 'Popis jedla', true)} /></p>
          </div>
          <b className="inline-edit-wrap">{item.price}<EditPencil label="Cena" onClick={() => editMenuItemField(item.id, 'price', 'Cena jedla')} /></b>
        </div>)}
      </div>}
    </div></section>;
    })}
    <ContactBand content={content}/>
  </main>;
}
function GalleryPage() {
  return <PageData page={(content, t) => <GalleryPageInner content={content} t={t} />}/>;
}
function GalleryPageInner({ content, t }: { content: SiteContent; t: (key: PublicUiKey) => string }) {
  const { editUiKey, editGalleryImage, editGalleryCaption } = useInlineEdit();
  const photos = content.gallery.filter(x => x.active);
  return <main className="inner-page gallery-page">
    <PageIntro kicker={t('galleryPageKicker')} title={t('galleryPageTitle')} text={t('galleryPageText')} kickerKey="galleryPageKicker" titleKey="galleryPageTitle" textKey="galleryPageText"/>
    {photos.length ? <div className="gallery-grid content-wrap">{photos.map((item,i)=><figure key={item.id} className={`gallery-item gallery-item-${i%5}`} data-testid={`gallery-item-${item.id}`}>
      <EditPencil label="Zmeniť fotku" variant="image" onClick={() => editGalleryImage(item.id, 'Fotografia v galérii')} testId={`pencil-gallery-image-${item.id}`} />
      <img src={item.imageUrl} alt={item.caption || content.siteName}/>
      <figcaption className="inline-gallery-caption"><span>{item.caption}</span><EditPencil label="Popis fotky" light onClick={() => editGalleryCaption(item.id, 'Popis fotografie')} testId={`pencil-gallery-caption-${item.id}`} /></figcaption>
    </figure>)}</div> : <div className="empty-gallery content-wrap">
      <Camera size={34}/>
      <h2 className="serif inline-block-heading">{t('galleryEmptyTitle')}<EditPencil label="Nadpis prázdnej galérie" onClick={() => editUiKey('galleryEmptyTitle', 'Nadpis prázdnej galérie')} /></h2>
      <p className="inline-block-copy">{t('galleryEmptyText')}<EditPencil label="Text prázdnej galérie" onClick={() => editUiKey('galleryEmptyText', 'Text prázdnej galérie')} /></p>
      <span className="inline-edit-wrap"><Link href="/kontakt" className="btn" data-testid="button-galeria-kontakt">{t('galleryContact')} <ArrowRight size={15}/></Link><EditPencil label="Tlačidlo v galérii" onClick={() => editUiKey('galleryContact', 'Odkaz na kontakt z galérie')} /></span>
    </div>}
    <ContactBand content={content}/>
  </main>;
}
function ContactPage() {
  return <PageData page={(content, t, language) => <ContactPageInner content={content} t={t} language={language} />}/>;
}
function ContactPageInner({ content, t, language }: { content: SiteContent; t: (key: PublicUiKey) => string; language: LanguageCode }) {
  const { editUiKey, editContactField, editOpeningHour } = useInlineEdit();
  const {contact, openingHours} = content;
  const mapConfig = resolveMapConfig(contact);
  return <main className="inner-page contact-page">
    <PageIntro kicker={t('contactPageKicker')} title={t('contactPageTitle')} text={t('contactPageText')} kickerKey="contactPageKicker" titleKey="contactPageTitle" textKey="contactPageText"/>
    <section className="contact-layout content-wrap"><div className="contact-details">
      <div className="contact-detail"><span className="detail-icon"><MapPin/></span><div><span className="section-kicker inline-edit-wrap">{t('contactFindUs')}<EditPencil label="Nájdete nás" onClick={() => editUiKey('contactFindUs', 'Nájdete nás')} /></span><p className="inline-edit-wrap">{contact.address || t('addressMissing')}<EditPencil label="Adresa" onClick={() => editContactField('address', 'Adresa')} testId="pencil-contact-address" /></p></div></div>
      <div className="contact-detail"><span className="detail-icon"><Phone/></span><div><span className="section-kicker inline-edit-wrap">{t('contactCall')}<EditPencil label="Zavolajte" onClick={() => editUiKey('contactCall', 'Zavolajte')} /></span><p className="inline-edit-wrap">{contact.phone ? <a href={`tel:${contact.phone}`}>{contact.phone}</a> : <span>—</span>}<EditPencil label="Telefón" onClick={() => editContactField('phone', 'Telefón')} testId="pencil-contact-phone" /></p></div></div>
      <div className="contact-detail"><span className="detail-icon"><Mail/></span><div><span className="section-kicker inline-edit-wrap">{t('contactWrite')}<EditPencil label="Napíšte nám" onClick={() => editUiKey('contactWrite', 'Napíšte nám')} /></span><p className="inline-edit-wrap">{contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : <span>—</span>}<EditPencil label="E-mail" onClick={() => editContactField('email', 'E-mail')} testId="pencil-contact-email" /></p></div></div>
      <div className="hours-card">
        <div className="hours-title"><Clock3/><h2 className="serif inline-block-heading">{t('hoursTitle')}<EditPencil label="Nadpis otváracích hodín" onClick={() => editUiKey('hoursTitle', 'Nadpis otváracích hodín')} /></h2></div>
        {Object.entries(openingHours).map(([day,time])=><div key={day}><span>{DAY_LABELS[language][day] || day}</span><span className="inline-edit-wrap"><b>{time || t('closed')}</b><EditPencil label={DAY_LABELS[language][day] || day} onClick={() => editOpeningHour(day, `Otváracie hodiny – ${DAY_LABELS[language][day] || day}`)} testId={`pencil-hours-${day}`} /></span></div>)}
      </div>
    </div><div className="map-wrap">
      {mapConfig.embedSrc ? <iframe title={t('mapTitle')} src={mapConfig.embedSrc} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen data-testid="map-location"/> : mapConfig.externalUrl ? <div className="map-empty map-link-card"><MapPin size={38}/><h3 className="serif">{t('mapTitle')}</h3>{contact.address && <p>{contact.address}</p>}<a className="btn" target="_blank" rel="noreferrer" href={mapConfig.externalUrl} data-testid="button-open-google-maps">{t('openMap')} <ExternalLink size={15}/></a></div> : <div className="map-empty"><MapPin size={34}/><h3 className="serif">{t('mapPreparing')}</h3><p>{t('mapPreparingText')}</p></div>}
      <div className="map-label"><span className="inline-edit-wrap"><i/> {t('mapLabel')}<EditPencil label="Označenie mapy" onClick={() => editUiKey('mapLabel', 'Označenie mapy')} /></span>{mapConfig.externalUrl && <span className="inline-edit-wrap"><a target="_blank" rel="noreferrer" href={mapConfig.externalUrl} data-testid="link-open-map">{t('openMap')} <ExternalLink size={13}/></a><EditPencil label="Tlačidlo Otvoriť mapu" onClick={() => editUiKey('openMap', 'Tlačidlo Otvoriť mapu')} /></span>}</div>
    </div></section>
    {content.sections.holidayHours && <HolidayHoursBand content={content}/>}
    <div className="contact-bottom content-wrap"><span className="inline-edit-wrap">{t('contactBottom')}<EditPencil label="Záverečný text kontaktu" onClick={() => editUiKey('contactBottom', 'Záverečný text kontaktu')} /></span><Heart size={17}/></div>
  </main>;
}

function NotFoundPage() {
  return <PageData page={(content, t) => <NotFoundPageInner t={t} />}/>;
}
function NotFoundPageInner({ t }: { t: (key: PublicUiKey) => string }) {
  const { editUiKey } = useInlineEdit();
  return <main className="inner-page not-found-page content-wrap">
    <span className="section-kicker inline-edit-wrap">{t('notFoundKicker')}<EditPencil label="Štítok 404" onClick={() => editUiKey('notFoundKicker', 'Krátky text 404 stránky')} /></span>
    <h1 className="serif inline-block-heading">{t('notFoundTitle')}<EditPencil label="Nadpis 404" onClick={() => editUiKey('notFoundTitle', 'Nadpis nenájdenej stránky')} /></h1>
    <p className="inline-block-copy">{t('notFoundText')}<EditPencil label="Text 404" onClick={() => editUiKey('notFoundText', 'Text nenájdenej stránky', true)} /></p>
    <span className="inline-edit-wrap"><Link className="btn" href="/" data-testid="button-not-found-home">{t('backHome')} <ArrowRight size={16}/></Link><EditPencil label="Tlačidlo späť na úvod" onClick={() => editUiKey('backHome', 'Odkaz späť na úvod')} /></span>
  </main>;
}

function CareersPage() {
  return <PageData page={(content, t) => <CareersPageInner content={content} t={t} />}/>;
}
function CareersPageInner({ content, t }: { content: SiteContent; t: (key: PublicUiKey) => string }) {
  const { editUiKey, editJobField } = useInlineEdit();
  const jobs = (content.jobs ?? []).filter(item => item.active);
  return <main className="inner-page careers-page">
    <PageIntro kicker={t('careersPageKicker')} title={t('careersPageTitle')} text={t('careersPageText')} kickerKey="careersPageKicker" titleKey="careersPageTitle" textKey="careersPageText"/>
    {jobs.length ? <section className="careers-list content-wrap" aria-label={t('careersPageTitle')}>
      {jobs.map(job => {
        const targetEmail = (job.contactEmail || content.contact.email || '').trim();
        const subject = encodeURIComponent(`Pracovná ponuka: ${job.title}`);
        return <article className="career-card" key={job.id} data-testid={`career-item-${job.id}`}>
          <div className="career-card-head">
            <h2 className="serif inline-block-heading">{job.title}<EditPencil label="Názov pozície" onClick={() => editJobField(job.id, 'title', 'Názov pracovnej pozície')} testId={`pencil-job-title-${job.id}`} /></h2>
            {(job.employmentType || job.location || job.salary) && <div className="career-meta">
              {job.employmentType && <span className="inline-edit-wrap"><Briefcase size={14}/> <span>{job.employmentType}</span><EditPencil label="Typ úväzku" onClick={() => editJobField(job.id, 'employmentType', 'Typ úväzku')} /></span>}
              {job.location && <span className="inline-edit-wrap"><MapPin size={14}/> <span>{job.location}</span><EditPencil label="Miesto práce" onClick={() => editJobField(job.id, 'location', 'Miesto práce')} /></span>}
              {job.salary && <span className="inline-edit-wrap career-salary"><b>{job.salary}</b><EditPencil label="Odmena / mzda" onClick={() => editJobField(job.id, 'salary', 'Odmena / mzda')} /></span>}
            </div>}
          </div>
          {job.description && <p className="career-description inline-block-copy">{job.description}<EditPencil label="Popis pozície" onClick={() => editJobField(job.id, 'description', 'Popis pozície', true)} testId={`pencil-job-desc-${job.id}`} /></p>}
          {job.requirements && <div className="career-requirements">
            <span className="section-kicker inline-edit-wrap">{t('careersRequirementsLabel')}<EditPencil label="Nadpis požiadaviek" onClick={() => editUiKey('careersRequirementsLabel', 'Nadpis požiadaviek')} /></span>
            <p className="inline-block-copy">{job.requirements}<EditPencil label="Požiadavky a benefity" onClick={() => editJobField(job.id, 'requirements', 'Požiadavky a benefity', true)} /></p>
          </div>}
          <div className="career-actions">
            {targetEmail ? (
              <span className="inline-edit-wrap">
                <a className="btn" href={`mailto:${targetEmail}?subject=${subject}`} data-testid={`button-apply-${job.id}`}>{t('careersApplyLabel')} <ArrowRight size={15}/></a>
                <EditPencil label="Tlačidlo Mám záujem" onClick={() => editUiKey('careersApplyLabel', 'Tlačidlo Mám záujem')} />
              </span>
            ) : content.contact.phone ? (
              <a className="btn" href={`tel:${content.contact.phone}`} data-testid={`button-apply-${job.id}`}>{content.contact.phone} <Phone size={15}/></a>
            ) : (
              <Link className="btn" href="/kontakt" data-testid={`button-apply-${job.id}`}>{t('careersContactLink')} <ArrowRight size={15}/></Link>
            )}
          </div>
        </article>;
      })}
    </section> : <div className="empty-careers content-wrap" data-testid="empty-careers">
      <Briefcase size={34}/>
      <h2 className="serif inline-block-heading">{t('careersEmptyTitle')}<EditPencil label="Nadpis prázdnych ponúk" onClick={() => editUiKey('careersEmptyTitle', 'Nadpis bez otvorených pozícií')} /></h2>
      <p className="inline-block-copy">{t('careersEmptyText')}<EditPencil label="Text prázdnych ponúk" onClick={() => editUiKey('careersEmptyText', 'Text bez otvorených pozícií', true)} /></p>
      <span className="inline-edit-wrap"><Link href="/kontakt" className="btn" data-testid="button-careers-kontakt">{t('careersContactLink')} <ArrowRight size={15}/></Link><EditPencil label="Tlačidlo na kontakt" onClick={() => editUiKey('careersContactLink', 'Odkaz na kontakt z pracovných ponúk')} /></span>
    </div>}
    <ContactBand content={content}/>
  </main>;
}

function AdminRoute() {
  const sessionQuery = useQuery({ queryKey:['admin-session'], queryFn:getAdminSession, retry:false });
  const qc = useQueryClient();
  const [session, setSession] = useState<AdminSession | null>(null);
  useEffect(() => {
    document.title = 'Chleboteka';
    upsertMetaTag('name', 'robots', 'noindex, nofollow');
  }, []);
  useEffect(() => { if (sessionQuery.data) setSession(sessionQuery.data); }, [sessionQuery.data]);
  if (sessionQuery.isLoading) return <main className="admin-screen"><LoadingState label="Overujeme prístup…" /></main>;
  if (sessionQuery.isError) return <main className="admin-screen"><AdminAuthShell><ErrorState message={sessionQuery.error instanceof Error ? sessionQuery.error.message : 'Server neodpovedá.'} retry={() => void sessionQuery.refetch()} /></AdminAuthShell></main>;
  const activeSession = session || sessionQuery.data;
  if (!activeSession) return <main className="admin-screen"><AdminAuthShell><ErrorState message="Nepodarilo sa načítať stav prihlásenia." retry={() => void sessionQuery.refetch()}/></AdminAuthShell></main>;
  if (!activeSession.authenticated) return <AdminAuth session={activeSession} onSuccess={s => {setSession(s); void qc.invalidateQueries({queryKey:['admin-session']});}}/>;
  if (activeSession.mustChangePassword) return <AdminPasswordChange session={activeSession} onSuccess={s => {setSession(s); void qc.invalidateQueries({queryKey:['admin-session']});}}/>;
  return <AdminEditor session={activeSession} onLogout={() => {setSession({...activeSession,authenticated:false});void qc.invalidateQueries({queryKey:['admin-session']});}} />;
}
function AdminAuthShell({children}: {children:ReactNode}) {
  return <div className="admin-auth-wrap"><Link href="/" className="back-site" data-testid="link-back-site"><ArrowDown className="back-arrow"/> Späť na stránku</Link><div className="auth-brand"><Brand/><span className="admin-label">CHLEBOTEKA</span></div>{children}</div>;
}
function AdminAuth({session,onSuccess}:{session:AdminSession;onSuccess:(s:AdminSession)=>void}) {
  const [password,setPassword]=useState(''); const [error,setError]=useState(''); const [busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setError('');setBusy(true);try{onSuccess(await loginAdmin(password,session.csrfToken));}catch(err){setError(err instanceof Error?err.message:'Prihlásenie sa nepodarilo.');}finally{setBusy(false);}};
  return <main className="admin-screen"><AdminAuthShell><section className="auth-card"><div className="auth-icon"><LockKeyhole/></div><span className="section-kicker">Len pre správcu</span><h1 className="serif">Vitajte späť.</h1><p>Zadajte heslo a upravte, čo je u nás nové.</p>
    <form onSubmit={submit} className="auth-form"><input type="text" name="username" autoComplete="username" value="admin" tabIndex={-1} aria-hidden="true" readOnly style={{position:'absolute',width:1,height:1,padding:0,margin:-1,overflow:'hidden',clip:'rect(0,0,0,0)',whiteSpace:'nowrap',border:0}}/><label><span className="field-label">Heslo</span><input className="input-field" type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)} data-testid="input-admin-password"/></label>{error&&<p className="form-error" role="alert" data-testid="status-auth-error">{error}</p>}<button className="btn auth-submit" disabled={busy} data-testid="button-admin-login">{busy?<LoaderCircle className="spin"/>:'Prihlásiť sa'} <ArrowRight size={16}/></button></form>
    <small className="auth-hint"><KeyRound size={14}/> Po prvom prihlásení nastavíte vlastné heslo.</small>
  </section></AdminAuthShell></main>;
}
function AdminPasswordChange({session,onSuccess}:{session:AdminSession;onSuccess:(s:AdminSession)=>void}) {
  const [next,setNext]=useState('');const [confirm,setConfirm]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  const submit=async(e:React.FormEvent)=>{e.preventDefault();setError('');if(next===''){setError('Heslo nesmie byť prázdne.');return;}if(next!==confirm){setError('Heslá sa nezhodujú.');return;}setBusy(true);try{await changeAdminPassword('',next,session.csrfToken);onSuccess(await getAdminSession());}catch(err){setError(err instanceof Error?err.message:'Zmenu hesla sa nepodarilo uložiť.');}finally{setBusy(false);}};
  return <main className="admin-screen"><AdminAuthShell><section className="auth-card"><div className="auth-icon"><LockKeyhole/></div><span className="section-kicker">Prvé prihlásenie</span><h1 className="serif">Zmeňte predvolené heslo.</h1><p>Nastavte si heslo ľubovoľnej dĺžky, ktoré si zapamätáte.</p>
    <form onSubmit={submit} className="auth-form"><input type="text" name="username" autoComplete="username" value="admin" tabIndex={-1} aria-hidden="true" readOnly style={{position:'absolute',width:1,height:1,padding:0,margin:-1,overflow:'hidden',clip:'rect(0,0,0,0)',whiteSpace:'nowrap',border:0}}/><label><span className="field-label">Nové heslo</span><input className="input-field" type="password" autoComplete="new-password" required value={next} onChange={e=>setNext(e.target.value)} data-testid="input-first-new-password"/></label><label><span className="field-label">Zopakujte nové heslo</span><input className="input-field" type="password" autoComplete="new-password" required value={confirm} onChange={e=>setConfirm(e.target.value)} data-testid="input-first-confirm-password"/></label>{error&&<p className="form-error" role="alert" data-testid="status-first-password-error">{error}</p>}<button className="btn auth-submit" disabled={busy} data-testid="button-first-password-change">{busy?<LoaderCircle className="spin"/>:'Uložiť heslo a pokračovať'} <ArrowRight size={16}/></button></form>
  </section></AdminAuthShell></main>;
}
type TabKey='sections'|'notices'|'popups'|'cookies'|'offerings'|'lunch'|'gallery'|'jobs'|'languages'|'settings';
function AdminEditor({session,onLogout}:{session:AdminSession;onLogout:()=>void}) {
  const siteQuery=useQuery({queryKey:['admin-site'],queryFn:getAdminSite});
  const [content,setContent]=useState<SiteContent|null>(null); const [tab,setTab]=useState<TabKey>('sections'); const [message,setMessage]=useState(''); const [hasError,setHasError]=useState(false); const [draftPending,setDraftPending]=useState<SiteContent|null>(null);
  useEffect(()=>{
    if(!siteQuery.data||content)return;
    setContent(siteQuery.data);
    const draft=readAdminDraft();
    if(draft&&JSON.stringify(draft)!==JSON.stringify(siteQuery.data)){
      setDraftPending(draft);
    }
  },[siteQuery.data,content]);
  const save=useMutation({
    mutationFn:(value:SiteContent)=>saveAdminSite(value,session.csrfToken),
    onSuccess:data=>{
      setContent(data);
      clearAdminDraft();
      setDraftPending(null);
      setHasError(false);
      void queryClient.invalidateQueries({queryKey:['public-site']});
      setMessage('Zmeny boli uložené.');
      window.setTimeout(()=>setMessage(''),3500);
    },
    onError:err=>{
      setHasError(true);
      setMessage(err instanceof Error?err.message:'Uloženie sa nepodarilo.');
    },
  });
  const logout=async()=>{try{await logoutAdmin(session.csrfToken);setStoredInlineEditMode(false);onLogout();}catch(err){setHasError(true);setMessage(err instanceof Error?err.message:'Odhlásenie sa nepodarilo.');}};
  if(siteQuery.isLoading)return <main className="admin-screen"><LoadingState label="Načítavame obsah stránky…"/></main>;
  if(siteQuery.isError||!content)return <main className="admin-screen"><AdminAuthShell><ErrorState message={siteQuery.error instanceof Error?siteQuery.error.message:'Obsah stránky sa nepodarilo načítať.'} retry={()=>void siteQuery.refetch()}/></AdminAuthShell></main>;
  const update=(patch:Partial<SiteContent>)=>setContent(prev=>{if(!prev)return prev;const next={...prev,...patch};writeAdminDraft(next);return next;});
  const restoreDraft=()=>{if(!draftPending)return;setContent(draftPending);setDraftPending(null);setHasError(false);setMessage('Neuložené zmeny boli obnovené. Kliknite na „Uložiť zmeny“.');};
  const discardDraft=()=>{clearAdminDraft();setDraftPending(null);};
  const nav:[TabKey,string,typeof Eye][]=[['sections','Sekcie a úpravy',SlidersHorizontal],['notices','Oznamy',ArrowUpRight],['popups','Vyskakovacie okná',Eye],['cookies','Cookies a súkromie',Cookie],['offerings','Ponuka',Wheat],['lunch','Obedové menu',Utensils],['gallery','Galéria',Camera],['jobs','Pracovné ponuky',Briefcase],['languages','Jazyky',Languages],['settings','Mapa, siete a SEO',MapPin]];
  return <div className="admin-shell">
    <aside className="admin-sidebar"><Brand content={content}/><div className="admin-side-title">SPRÁVA OBSAHU</div><nav>{nav.map(([id,label,Icon])=><button className={tab===id?'admin-nav-item selected':'admin-nav-item'} onClick={()=>setTab(id)} key={id} data-testid={`admin-tab-${id}`}><Icon size={17}/>{label}</button>)}</nav><div className="admin-sidebar-bottom"><span className="admin-user"><i/>{session.username}</span><button className="admin-nav-item logout" onClick={logout} data-testid="button-logout"><LogOut size={17}/>Odhlásiť sa</button><Link href="/" className="view-site" onClick={()=>setStoredInlineEditMode(true)} data-testid="link-preview-site"><ExternalLink size={14}/>Upravovať na webe</Link></div></aside>
    <main className="admin-main"><header className="admin-topbar"><div><span className="section-kicker">CHLEBOTEKA</span><h1 className="serif">{nav.find(n=>n[0]===tab)?.[1]}</h1></div><button className="btn save-button" onClick={()=>save.mutate(content)} disabled={save.isPending} data-testid="button-save-site">{save.isPending?<LoaderCircle className="spin"/>:<Save size={17}/>} Uložiť zmeny</button></header>
      {message&&<div className={hasError?'admin-alert error':'admin-alert'} role="status" data-testid="status-save">{!hasError&&save.isSuccess&&<Check size={16}/>} {message}<button onClick={()=>setMessage('')} aria-label="Zavrieť správu"><X size={15}/></button></div>}
      <div className="admin-workspace">
        {draftPending&&<div className="draft-banner" role="status" data-testid="draft-banner"><span>Máte neuložené zmeny z poslednej úpravy v tomto prehliadači.</span><div className="draft-banner-actions"><button type="button" className="btn save-button" onClick={restoreDraft} data-testid="button-restore-draft">Obnoviť zmeny</button><button type="button" className="btn-outline draft-discard-btn" onClick={discardDraft} data-testid="button-discard-draft">Zahodiť</button></div></div>}
        {tab==='sections'&&<SectionsOverviewEditor content={content} update={update}/>}
        {tab==='notices'&&<CollectionEditor title="Horné oznamy" description="Píšte krátke textové správy. Každý oznam môžete prepínačom zapnúť alebo vypnúť, upraviť aj zmazať." rows={content.notices} create={()=>({id:makeId(),text:'Novinka z Chlebotéky',active:true})} onChange={rows=>update({notices:rows})} fields={[{key:'text',label:'Text'}]}/>}
        {tab==='popups'&&<CollectionEditor title="Vyskakovacie okná" description="Každé vyskakovacie okno môžete zapnúť alebo vypnúť a nastaviť čas v sekundách, po ktorom sa samo zatvorí (návštevník ho môže kedykoľvek zavrieť tlačidlom X alebo Zavrieť)." rows={content.popups} create={()=>({id:makeId(),title:'Novinka z nášho domu',body:'',imageUrl:'',buttonLabel:'',buttonUrl:'',active:true,showOnEveryPage:true,durationSeconds:15})} onChange={rows=>update({popups:rows})} fields={[{key:'title',label:'Nadpis'},{key:'body',label:'Text',multiline:true},{key:'durationSeconds',label:'Čas zobrazenia (sekundy)',type:'number',min:1,max:300},{key:'imageUrl',label:'Obrázok',upload:true},{key:'buttonLabel',label:'Text tlačidla'},{key:'buttonUrl',label:'Odkaz tlačidla'}]} session={session}/>}
        {tab==='cookies'&&<CookiesEditor content={content} update={update}/>}
        {tab==='offerings'&&<CollectionEditor<Offering> title="Karty ponuky" description="Tu môžete pridávať, mazať, zapínať/vypínať karty a meniť ich kategóriu. Texty a fotky upravíte najpohodlnejšie ceruzkou priamo na úvodnej stránke alebo v sekcii Ponuka (vrátane kategórie Večerné posedenie)." rows={content.offerings} create={()=>({id:makeId(),title:'Nová ponuka',description:'',imageUrl:'',category:'bakery',active:true})} onChange={rows=>update({offerings:rows})} fields={[{key:'title',label:'Názov'},{key:'category',label:'Kategória',options:[{value:'bakery',label:'Pekáreň'},{value:'wine',label:'Víno a syry'},{value:'lunch',label:'Obed'},{value:'evening',label:'Večerné posedenie'}]}]}/>}
        {tab==='lunch'&&<CollectionEditor title="Jedálny lístok" description="Pridávajte, vypínajte alebo mažte denné jedlá. Názvy, popisy a ceny môžete meniť aj ceruzkou priamo na stránke Ponuka." rows={content.menuItems} create={()=>({id:makeId(),title:'Nové jedlo',description:'',price:'',category:'Hlavné jedlo',active:true})} onChange={rows=>update({menuItems:rows})} fields={[{key:'title',label:'Názov'},{key:'price',label:'Cena'},{key:'category',label:'Kategória'}]}/>}
        {tab==='gallery'&&<CollectionEditor title="Fotogaléria" description="Tu pridávajte, zapínajte/vypínajte alebo mažte fotografie. Popis a výmenu fotky môžete urobiť aj ceruzkou priamo na webe." rows={content.gallery} create={()=>({id:makeId(),imageUrl:'',caption:'',active:true})} onChange={rows=>update({gallery:rows})} fields={[{key:'imageUrl',label:'Obrázok',upload:true},{key:'caption',label:'Popis'}]} session={session}/>}
        {tab==='jobs'&&<CollectionEditor<JobOffer> title="Pracovné ponuky" description="Odkaz na pracovné ponuky sa zobrazuje iba v hornom menu (nie na úvodnej stránke). Každú pozíciu môžete zapnúť, vypnúť, upraviť alebo zmazať." rows={content.jobs ?? []} create={()=>({id:makeId(),title:'Nová pracovná pozícia',employmentType:'Plný úväzok',location:'',salary:'',description:'',requirements:'',contactEmail:content.contact.email||'',active:true})} onChange={rows=>update({jobs:rows})} fields={[{key:'title',label:'Názov pozície'},{key:'employmentType',label:'Typ úväzku'},{key:'location',label:'Miesto práce'},{key:'salary',label:'Mzda / odmena'},{key:'contactEmail',label:'Kontaktný e-mail (nepovinné)'},{key:'description',label:'Popis pozície',multiline:true},{key:'requirements',label:'Požiadavky a čo ponúkame',multiline:true}]}/>}
        {tab==='languages'&&<LanguageEditor content={content} update={update}/>}
        {tab==='settings'&&<SettingsEditor content={content} update={update} session={session}/>}
      </div>
    </main>
  </div>;
}
function makeId(){return typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}`;}
function SectionsOverviewEditor({content,update}:{content:SiteContent;update:(p:Partial<SiteContent>)=>void}) {
  const sections:[SectionKey,string][]=[['hero','Úvodná fotografia'],['about','Náš príbeh'],['bakery','Pekáreň'],['wine','Víno'],['lunch','Obed'],['evening','Večerné posedenie'],['gallery','Galéria'],['holidayHours','Sviatky – Otváracie hodiny'],['careers','Pracovné ponuky (len v hornom menu)'],['contact','Kontakt']];
  return <div className="editor-stack">
    <div className="editor-panel admin-visual-cta">
      <PanelHeading title="Úprava textov a obrázkov priamo na stránke" description="Ikony ceruzky a spodná lišta sa zobrazujú výlučne vám, keď ste prihlásený do administrácie — bežní návštevníci ich nikdy nevidia a nemôžu nič meniť. Otvorte stránku nižšie pre zapnutie úprav:" />
      <div className="admin-visual-links">
        <Link href="/" className="btn" onClick={()=>setStoredInlineEditMode(true)} data-testid="link-visual-home">Otvoriť úvodnú stránku <ArrowRight size={16}/></Link>
        <Link href="/ponuka" className="btn-outline admin-visual-sub" onClick={()=>setStoredInlineEditMode(true)}>Ponuka</Link>
        <Link href="/galeria" className="btn-outline admin-visual-sub" onClick={()=>setStoredInlineEditMode(true)}>Galéria</Link>
        <Link href="/pracovne-ponuky" className="btn-outline admin-visual-sub" onClick={()=>setStoredInlineEditMode(true)}>Pracovné ponuky</Link>
        <Link href="/kontakt" className="btn-outline admin-visual-sub" onClick={()=>setStoredInlineEditMode(true)}>Kontakt a hodiny</Link>
      </div>
    </div>
    <div className="editor-panel">
      <PanelHeading title="Viditeľnosť sekcií" description="Sekcie môžete zapnúť alebo vypnúť bez toho, aby ste vymazali ich obsah." />
      <div className="toggle-grid">{sections.map(([key,label])=><label className="toggle-row" key={key}><span>{label}</span><input type="checkbox" checked={content.sections[key]} onChange={e=>update({sections:{...content.sections,[key]:e.target.checked}})} data-testid={`toggle-section-${key}`}/><i/></label>)}</div>
    </div>
  </div>;
}
function CookiesEditor({content,update}:{content:SiteContent;update:(p:Partial<SiteContent>)=>void}) {
  const cookieNotice = content.cookieNotice;
  const patchCookie = (patch: Partial<SiteContent['cookieNotice']>) =>
    update({ cookieNotice: { ...cookieNotice, ...patch } });
  return <div className="editor-stack">
    <div className="editor-panel">
      <PanelHeading title="Spodná cookies lišta" description="Zobrazí sa v spodnej časti stránky pri prvej návšteve. Po kliknutí na Súhlasím alebo Nesúhlasím sa lišta skryje a znova nevyskakuje."/>
      <div className="form-grid">
        <label className="toggle-row">
          <span>Zobrazovať cookies lištu</span>
          <input type="checkbox" checked={cookieNotice.enabled} onChange={e => patchCookie({ enabled: e.target.checked })} data-testid="toggle-cookie-enabled"/>
          <i/>
        </label>
        <Field label="Text cookies lišty" value={cookieNotice.bannerText} onChange={v => patchCookie({ bannerText: v })} multiline testId="input-cookie-banner-text"/>
        <div className="form-grid two">
          <Field label="Tlačidlo Súhlasím" value={cookieNotice.acceptLabel} onChange={v => patchCookie({ acceptLabel: v })} testId="input-cookie-accept-label"/>
          <Field label="Tlačidlo Nesúhlasím" value={cookieNotice.declineLabel} onChange={v => patchCookie({ declineLabel: v })} testId="input-cookie-decline-label"/>
        </div>
      </div>
    </div>
    <div className="editor-panel">
      <PanelHeading title="Pätička — Cookies / Spracovanie osobných údajov" description="Odkaz vedľa textu o autorských právach v spodnej časti stránky a okno s podrobnou informáciou po kliknutí."/>
      <div className="form-grid">
        <div className="form-grid two">
          <Field label="Názov odkazu v pätičke" value={cookieNotice.privacyLinkLabel} onChange={v => patchCookie({ privacyLinkLabel: v })} testId="input-privacy-link-label"/>
          <Field label="Nadpis informačného okna" value={cookieNotice.privacyTitle} onChange={v => patchCookie({ privacyTitle: v })} testId="input-privacy-title"/>
        </div>
        <Field label="Text o cookies a spracovaní osobných údajov" value={cookieNotice.privacyBody} onChange={v => patchCookie({ privacyBody: v })} multiline testId="input-privacy-body"/>
      </div>
    </div>
  </div>;
}
function SettingsEditor({content,update,session}:{content:SiteContent;update:(p:Partial<SiteContent>)=>void;session:AdminSession}) {
  const [current,setCurrent]=useState('');const [next,setNext]=useState('');const [confirm,setConfirm]=useState('');const [passMessage,setPassMessage]=useState('');const [busy,setBusy]=useState(false);
  const changePassword=async(e:React.FormEvent)=>{e.preventDefault();setPassMessage('');if(next===''){setPassMessage('Heslo nesmie byť prázdne.');return;}if(next!==confirm){setPassMessage('Heslá sa nezhodujú.');return;}setBusy(true);try{await changeAdminPassword(current,next,session.csrfToken);setCurrent('');setNext('');setConfirm('');setPassMessage('Heslo bolo zmenené.');}catch(err){setPassMessage(err instanceof Error?err.message:'Zmenu hesla sa nepodarilo uložiť.');}finally{setBusy(false);}};
  return <div className="editor-stack">
    <div className="editor-panel"><PanelHeading title="Mapa na stránke Kontakt" description="Adresu, telefón, e-mail a otváracie hodiny upravíte ceruzkou priamo na stránke Kontakt. Tu nastavíte odkaz z Google Maps alebo súradnice mapy."/><div className="form-grid">
      <label className="field-wrap">
        <span className="field-label">Google Maps URL link (alebo iframe kód)</span>
        <input className="input-field" value={content.contact.mapUrl ?? ''} onChange={e=>update({contact:{...content.contact,mapUrl:extractMapUrlInput(e.target.value)}})} placeholder="https://www.google.com/maps/..." data-testid="input-map-url"/>
        <small className="field-hint">Vložte odkaz z Google Maps (zdieľanie, adresu miesta alebo kód „Vložiť mapu“ — odkaz sa vytiahne automaticky). Ak pole zostane prázdne, použije sa mapa podľa súradníc.</small>
      </label>
      <div className="form-grid two">
        <Field label="Zemepisná šírka (nepovinné)" type="number" value={content.contact.latitude ?? ''} onChange={v=>update({contact:{...content.contact,latitude:v===''?null:Number(v)}})} testId="input-latitude"/>
        <Field label="Zemepisná dĺžka (nepovinné)" type="number" value={content.contact.longitude ?? ''} onChange={v=>update({contact:{...content.contact,longitude:v===''?null:Number(v)}})} testId="input-longitude"/>
        <Field label="Zväčšenie mapy" type="number" value={content.contact.mapZoom} onChange={v=>update({contact:{...content.contact,mapZoom:Number(v)}})} testId="input-map-zoom"/>
      </div>
    </div></div>
    <div className="editor-panel"><PanelHeading title="Sociálne siete (hlavička aj pätička)" description="Po vyplnení odkazu sa ikony Instagram a Facebook automaticky zobrazia v hornom menu aj v pätičke stránky."/><div className="form-grid two">
      <Field label="Instagram URL" value={content.instagramUrl} onChange={v=>update({instagramUrl:v})} testId="input-instagram"/>
      <Field label="Facebook URL" value={content.facebookUrl} onChange={v=>update({facebookUrl:v})} testId="input-facebook"/>
    </div></div>
    <div className="editor-panel"><PanelHeading title="Vyhľadávanie (SEO)" description="Metadáta pre zdieľanie a vyhľadávače."/><div className="form-grid"><Field label="SEO titulok" value={content.seoTitle} onChange={v=>update({seoTitle:v})} testId="input-seo-title"/><Field label="SEO popis" value={content.seoDescription} onChange={v=>update({seoDescription:v})} multiline testId="input-seo-description"/></div></div>
    <div className="editor-panel"><PanelHeading title="Zmena hesla" description="Heslo môže mať ľubovoľnú dĺžku, musí však byť vyplnené."/><form className="password-grid" onSubmit={changePassword}><Field label="Aktuálne heslo" type="password" value={current} onChange={setCurrent} testId="input-current-password"/><Field label="Nové heslo" type="password" value={next} onChange={setNext} testId="input-new-password"/><Field label="Zopakujte nové heslo" type="password" value={confirm} onChange={setConfirm} testId="input-confirm-password"/><button className="btn" disabled={busy} data-testid="button-change-password">{busy?<LoaderCircle className="spin"/>:<KeyRound size={16}/>} Zmeniť heslo</button>{passMessage&&<p role="status" className="password-message" data-testid="status-password">{passMessage}</p>}</form></div>
  </div>;
}
type FieldOption=string|{value:string;label:string};
type FieldDef={key:string;label:string;type?:string;multiline?:boolean;options?:FieldOption[];upload?:boolean;min?:number;max?:number};
function CollectionEditor<T extends {id:string;active:boolean}>({title,description,rows,create,onChange,fields,session}: {title:string;description:string;rows:T[];create:()=>T;onChange:(rows:T[])=>void;fields:FieldDef[];session?:AdminSession}) {
  const patch=(id:string,key:string,value:unknown)=>onChange(rows.map(row=>row.id===id?{...row,[key]:value}:row));
  const remove=(id:string)=>onChange(rows.filter(row=>row.id!==id));
  return <div className="editor-stack"><div className="editor-panel collection-top"><PanelHeading title={title} description={description}/><button className="btn add-button" onClick={()=>onChange([...rows,create()])} data-testid="button-add-item"><Plus size={17}/> Pridať</button></div>
    {!rows.length?<div className="admin-empty" data-testid="empty-admin-list"><span><Plus/></span><h3 className="serif">Zatiaľ tu nič nie je.</h3><p>Pridajte prvú položku a zobrazí sa na webe.</p><button className="btn" onClick={()=>onChange([create()])} data-testid="button-add-first">Pridať položku</button></div>:
    rows.map((row,index)=><article className={`collection-row${row.active?'':' is-inactive'}`} key={row.id} data-testid={`admin-row-${row.id}`}><div className="collection-row-head"><span className="collection-index">{String(index+1).padStart(2,'0')}</span><label className="toggle-row collection-toggle"><span className="collection-toggle-label">{row.active?<Eye size={15}/>:<EyeOff size={15}/>}{row.active?'Zapnuté':'Vypnuté'}</span><input type="checkbox" checked={row.active} onChange={e=>patch(row.id,'active',e.target.checked)} data-testid={`toggle-active-${row.id}`}/><i/></label><button className="icon-action danger" onClick={()=>remove(row.id)} aria-label="Odstrániť položku" data-testid={`button-delete-${row.id}`}><Trash2 size={16}/></button></div>
      <div className="form-grid two">{fields.map(field=>{const value=(row as Record<string,unknown>)[field.key];if(field.upload&&session)return <ImageField key={field.key} label={field.label} value={String(value??'')} onChange={v=>patch(row.id,field.key,v)} session={session} testId={`input-${field.key}-${row.id}`}/>;if(field.options)return <label className="field-wrap" key={field.key}><span className="field-label">{field.label}</span><select className="input-field" value={String(value??'')} onChange={e=>patch(row.id,field.key,e.target.value)} data-testid={`input-${field.key}-${row.id}`}>{field.options.map(o=>{const optVal=typeof o==='string'?o:o.value;const optLabel=typeof o==='string'?o:o.label;return <option key={optVal} value={optVal}>{optLabel}</option>;})}</select></label>;return <Field key={field.key} label={field.label} value={value as string|number??''} type={field.type} multiline={field.multiline} min={field.min} max={field.max} onChange={v=>patch(row.id,field.key,field.type==='number'?(v===''?field.min??1:Number(v)):v)} testId={`input-${field.key}-${row.id}`}/>})}</div>
    </article>)}</div>;
}
function PanelHeading({title,description}:{title:string;description:string}){return <div className="panel-heading"><div><h2 className="serif">{title}</h2><p>{description}</p></div></div>;}
function Field({label,value,onChange,type='text',multiline=false,min,max,testId}:{label:string;value:string|number;onChange:(v:string)=>void;type?:string;multiline?:boolean;min?:number;max?:number;testId:string}) {
  return <label className="field-wrap"><span className="field-label">{label}</span>{multiline?<textarea className="input-field" rows={3} value={value} onChange={e=>onChange(e.target.value)} data-testid={testId}/>:<input className="input-field" type={type} min={min} max={max} value={value} onChange={e=>onChange(e.target.value)} data-testid={testId}/>}</label>;
}
function ImageField({label,value,onChange,session,testId}:{label:string;value:string;onChange:(v:string)=>void;session:AdminSession;testId:string}) {
  const [uploading,setUploading]=useState(false);const [error,setError]=useState('');
  const upload=async(file?:File)=>{if(!file)return;setError('');setUploading(true);try{const result=await uploadAdminImage(file,session.csrfToken,value);onChange(result.url);}catch(err){setError(err instanceof Error?err.message:'Nahratie obrázka sa nepodarilo.');}finally{setUploading(false);}};
  return <div className="field-wrap image-field"><span className="field-label">{label}</span><div className="image-input-row">{value&&<img src={value} alt={`Náhľad: ${label}`} data-testid={`preview-${testId}`}/>}<input className="input-field" value={value} onChange={e=>onChange(e.target.value)} placeholder="URL obrázka" data-testid={testId}/><label className="upload-button with-label" title="Nahrať alebo zmeniť obrázok"><Upload size={15}/><span>{value?'Zmeniť':'Nahrať'}</span><input type="file" accept="image/*" onChange={e=>{const file=e.target.files?.[0];e.target.value='';void upload(file);}} aria-label={`Nahrať: ${label}`} data-testid={`upload-${testId}`}/></label>{value&&<button type="button" className="upload-remove-button" title="Odstrániť obrázok" aria-label={`Odstrániť: ${label}`} onClick={()=>onChange('')} data-testid={`remove-${testId}`}><Trash2 size={16}/></button>}</div>{uploading&&<small className="upload-state">Nahrávame…</small>}{error&&<small className="form-error">{error}</small>}</div>;
}

function Router() {
  return <RoutedErrorBoundary><Switch>
    <Route path="/" component={HomePage}/><Route path="/ponuka" component={OfferPage}/><Route path="/galeria" component={GalleryPage}/><Route path="/pracovne-ponuky" component={CareersPage}/><Route path="/kontakt" component={ContactPage}/><Route path="/admin" component={AdminRoute}/><Route component={NotFoundPage}/>
  </Switch></RoutedErrorBoundary>;
}
function RoutedErrorBoundary({children}:{children:ReactNode}) {
  const [location]=useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}
function App() {
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/,'')}><Router/></WouterRouter><Toaster/></TooltipProvider></QueryClientProvider>;
}
export default App;
