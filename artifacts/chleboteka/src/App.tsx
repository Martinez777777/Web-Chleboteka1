import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { Route, Switch, useLocation, Link, Router as WouterRouter } from 'wouter';
import { ArrowDown, ArrowRight, ArrowUpRight, Check, ChevronDown, Clock3, Instagram, MapPin, Menu, Phone, X, Wine, Wheat, Utensils, Camera, Heart, LoaderCircle, LockKeyhole, LogOut, Plus, Save, Trash2, Upload, Pencil, Eye, EyeOff, ExternalLink, KeyRound, Facebook, Mail, Languages } from 'lucide-react';
import LanguageEditor from '@/components/admin/language-editor';
import {
  type SiteContent, type SectionKey, type Notice, type Popup, type Offering, type MenuItem, type GalleryItem, type AdminSession, type LanguageCode, type EditableLanguage,
  getPublicSite, getAdminSession, loginAdmin, logoutAdmin, getAdminSite, saveAdminSite, changeAdminPassword, uploadAdminImage,
} from '@/lib/api';
import { DAY_LABELS, LOCALE_META, getPublicUiText, localizeSiteContent, type PublicUiKey } from '@/lib/localization';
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
function Brand({ content, inverse = false }: { content?: SiteContent; inverse?: boolean }) {
  const { t } = usePublicLocale();
  return <Link href="/" className={`brand ${inverse ? 'brand-inverse' : ''}`} data-testid="link-home">
    {content?.logoUrl ? <img src={content.logoUrl} alt={content.siteName || 'Chlebotéka'} /> : <span className="brand-mark"><Wheat size={22} strokeWidth={1.7} /></span>}
    <span><b>{content?.siteName || 'Chlebotéka'}</b><small>{content?.tagline || t('brandTaglineFallback')}</small></span>
  </Link>;
}
function Header({ content }: { content?: SiteContent }) {
  const { language, changeLanguage, availableLanguages, t } = usePublicLocale();
  const [open, setOpen] = useState(false);
  const [location] = useLocation();
  useEffect(() => setOpen(false), [location]);
  const links: [string, PublicUiKey][] = [['/', 'homeNav'], ['/ponuka', 'offerNav'], ['/galeria', 'galleryNav'], ['/kontakt', 'contactNav']];
  return <header className="site-header">
    <div className="header-inner"><Brand content={content} />
      <nav className={`main-nav ${open ? 'nav-open' : ''}`} aria-label={t('navigation')}>
        {links.map(([href, key]) => <Link key={href} href={href} className={location === href ? 'nav-link active' : 'nav-link'} data-testid={`link-nav-${key}`}>{t(key)}</Link>)}
        <Link className="nav-book" href="/kontakt" data-testid="link-stol">{t('visit')} <ArrowUpRight size={15} /></Link>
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
function Footer({ content }: { content?: SiteContent }) {
  const { t } = usePublicLocale();
  return <footer className="site-footer">
    <div className="footer-top"><Brand content={content} inverse /><p>{t('footerPitch')}</p><Link href="/kontakt" className="footer-cta" data-testid="link-footer-kontakt">{t('footerContact')} <ArrowUpRight size={16} /></Link></div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} {content?.siteName || 'Chlebotéka'}. {t('copyrightSuffix')}</span><div className="socials">{content?.instagramUrl && <a href={content.instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram" data-testid="link-instagram"><Instagram size={17} /></a>}{content?.facebookUrl && <a href={content.facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook" data-testid="link-facebook"><Facebook size={17} /></a>}<Link href="/admin" data-testid="link-admin">{t('adminLink')}</Link></div></div>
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
  const dismiss = () => {
    if (popupIndex + 1 < activePopups.length) setPopupIndex(index => index + 1);
    else setVisible(false);
  };
  useEffect(() => {
    if (!popup || !visible) return;
    const timer = window.setTimeout(dismiss, 15_000);
    return () => window.clearTimeout(timer);
  }, [popup, visible, location, popupIndex]);
  if (!popup || !visible) return null;
  return <div className="popup-backdrop" role="presentation"><section className="popup-card" role="dialog" aria-modal="true" aria-labelledby="popup-title" data-testid={`popup-${popup.id}`}>
    <button className="popup-close" onClick={dismiss} aria-label={t('closeNotice')} data-testid="button-popup-close"><X size={19} /></button>
    {popup.imageUrl && <img src={popup.imageUrl} alt="" />}
    <div className="popup-copy"><span className="section-kicker">{t('popupKicker')}</span><h2 id="popup-title" className="serif">{popup.title}</h2><p>{popup.body}</p>{popup.buttonLabel && popup.buttonUrl && <a className="btn" href={popup.buttonUrl}>{popup.buttonLabel}<ArrowRight size={16} /></a>}</div>
  </section></div>;
}
function PublicFrame({ children, content, language, onLanguageChange }: { children: ReactNode; content: SiteContent; language: LanguageCode; onLanguageChange: (language: LanguageCode) => void }) {
  const availableLanguages: LanguageCode[] = ['sk', ...content.enabledLanguages];
  const uiOverrides = language === 'sk' ? {} : content.translations[language]?.ui ?? {};
  return <PublicLocaleContext.Provider value={{ language, changeLanguage: onLanguageChange, availableLanguages, uiOverrides }}><NoticeStrip content={content} /><Header content={content} />{children}<Footer content={content}/><PopupLayer content={content} /></PublicLocaleContext.Provider>;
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
  const [language, changeLanguage] = useBrowserLanguage(data?.enabledLanguages);
  const localized = useMemo(() => data ? localizeSiteContent(data, language) : null, [data, language]);
  const t = useCallback((key: PublicUiKey) => getPublicUiText(language, key, language === 'sk' ? undefined : localized?.translations[language]?.ui), [language, localized]);
  useEffect(() => {
    if (!localized) return;
    const seo = buildSeoMetadata(localized, language, window.location.origin, location || window.location.pathname || '/');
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
  }, [language, localized, location]);
  if (isLoading) return <><Header /><main className="page-loading"><LoadingState label={t('loadingPage')} /></main></>;
  if (isError || !localized) return <><Header /><main className="page-loading"><ErrorState message={error instanceof Error ? error.message : t('errorText')} retry={() => void refetch()} /></main></>;
  return <PublicFrame content={localized} language={language} onLanguageChange={changeLanguage}>{page(localized, t, language)}</PublicFrame>;
}
function HomePage() {
  return <PageData page={(content, t) => {
    const activeOfferings = content.offerings.filter(item => item.active && content.sections[item.category]).slice(0, 3);
    const image = content.heroImageUrl || heroFallback;
    return <main>
      {content.sections.hero && <section className="hero" style={{ backgroundImage: `linear-gradient(90deg, rgba(36,26,20,.82) 0%, rgba(36,26,20,.57) 42%, rgba(36,26,20,.06) 100%), url("${image}")` }}>
        <div className="hero-content fade-up"><span className="hero-eyebrow"><i /> {t('heroEyebrow')}</span><h1 className="serif">{content.heroTitle || t('storyTitleFallback')}</h1><p>{content.heroDescription || content.tagline}</p><div className="hero-actions"><Link className="btn" href="/ponuka" data-testid="button-hero-ponuka">{t('heroOffer')} <ArrowRight size={17}/></Link><Link href="/kontakt" className="hero-text-link" data-testid="button-hero-kontakt">{t('heroCome')} <ArrowDown size={15}/></Link></div></div>
        <div className="hero-caption"><span>{t('heroBakeCaption')}</span><span>{content.contact.address || t('heroAddressFallback')}</span></div>
      </section>}
      <div className="day-ribbon"><span><Wheat size={18}/> {t('ribbonBread')}</span><span><Wine size={18}/> {t('ribbonWine')}</span><span><Utensils size={18}/> {t('ribbonLunch')}</span></div>
      {content.sections.about && <section className="story-section content-wrap"><div className="story-stamp">{t('storyStampTop')}<br/><b>{t('storyStampBottom')}</b></div><div className="story-copy"><span className="section-kicker">{t('storyKicker')}</span><h2 className="serif">{content.aboutTitle || t('storyTitleFallback')}</h2><p>{content.aboutText || t('storyTextFallback')}</p><Link className="under-link" href="/ponuka" data-testid="link-pribeh">{t('storyLink')} <ArrowRight size={16}/></Link></div></section>}
      {(content.sections.bakery || content.sections.wine || content.sections.lunch) && <section className="offer-preview">
        <div className="section-heading content-wrap"><div><span className="section-kicker">{t('offerPreviewKicker')}</span><h2 className="serif">{t('offerPreviewTitle')}</h2></div><Link href="/ponuka" className="round-link" aria-label={t('allOfferAria')} data-testid="link-cela-ponuka"><ArrowUpRight/></Link></div>
        <div className="preview-grid content-wrap">{activeOfferings.length ? activeOfferings.map((item, i) => <OfferingCard key={item.id} item={item} index={i}/>) : <div className="empty-note" data-testid="empty-offerings">{t('offerEmpty')}</div>}</div>
      </section>}
      {content.sections.lunch && <section className="lunch-band"><div className="lunch-inner content-wrap"><div><span className="section-kicker">{t('lunchKicker')}</span><h2 className="serif">{t('lunchTitle')}</h2><p>{t('lunchText')}</p></div><Link className="btn btn-light" href="/ponuka" data-testid="link-denne-menu">{t('lunchMenuLink')} <ArrowRight size={16}/></Link></div></section>}
      {content.sections.gallery && <GalleryTeaser content={content}/>}
      {content.sections.contact && <ContactBand content={content}/>}
    </main>;
  }}/>;
}
function OfferingCard({ item, index }: { item: Offering; index: number }) {
  const { t } = usePublicLocale();
  return <article className={`offering-card offer-${index}`} data-testid={`card-offering-${item.id}`}>
    {item.imageUrl ? <img src={item.imageUrl} alt={item.title}/> : <div className={`offer-art art-${item.category}`}><span>{item.category === 'wine' ? <Wine/> : item.category === 'lunch' ? <Utensils/> : <Wheat/>}</span></div>}
    <div className="offering-copy"><span className="section-kicker">{({ bakery:t('catBakery'), wine:t('catWine'), lunch:t('catLunch'), evening:t('catEvening') } as Record<string,string>)[item.category]}</span><h3 className="serif">{item.title}</h3><p>{item.description}</p></div>
  </article>;
}
function GalleryTeaser({ content }: { content: SiteContent }) {
  const { t } = usePublicLocale();
  const items = content.gallery.filter(item => item.active).slice(0, 3);
  if (!items.length) return null;
  return <section className="gallery-teaser content-wrap"><div className="gallery-heading"><div><span className="section-kicker">{t('galleryKicker')}</span><h2 className="serif">{t('galleryTitle')}</h2></div><Link className="under-link" href="/galeria" data-testid="link-galeria-vsetko">{t('galleryAll')} <ArrowRight size={16}/></Link></div><div className="teaser-photos">{items.map((item, i) => <Link href="/galeria" key={item.id} className={`teaser-photo photo-${i}`} data-testid={`link-foto-${item.id}`}><img src={item.imageUrl} alt={item.caption || content.siteName} /><span>{item.caption}</span></Link>)}</div></section>;
}
function ContactBand({ content }: { content: SiteContent }) {
  const { t } = usePublicLocale();
  return <section className="contact-band"><div className="contact-band-inner content-wrap"><div><span className="section-kicker">{t('contactBandKicker')}</span><h2 className="serif">{t('contactBandTitle')}</h2></div><div className="contact-quick">{content.contact.address && <p><MapPin size={17}/>{content.contact.address}</p>}{content.contact.phone && <a href={`tel:${content.contact.phone}`}><Phone size={17}/>{content.contact.phone}</a>}<Link className="contact-link" href="/kontakt" data-testid="link-kontakt-detail">{t('contactBandLink')} <ArrowRight size={16}/></Link></div></div></section>;
}
function PageIntro({ kicker, title, text }: { kicker: string; title: string; text?: string }) {
  return <div className="page-intro content-wrap"><span className="section-kicker">{kicker}</span><h1 className="serif">{title}</h1>{text && <p>{text}</p>}</div>;
}
function OfferPage() {
  return <PageData page={(content, t) => {
    const cats: {key:string;label:PublicUiKey;title:PublicUiKey;enabled:boolean}[] = [
      {key:'bakery',label:'offerCatBakery',title:'offerTitleBakery',enabled:content.sections.bakery},
      {key:'wine',label:'offerCatWine',title:'offerTitleWine',enabled:content.sections.wine},
      {key:'lunch',label:'offerCatLunch',title:'offerTitleLunch',enabled:content.sections.lunch},
      {key:'evening',label:'offerCatEvening',title:'offerTitleEvening',enabled:content.sections.evening},
    ];
    const menu = content.menuItems.filter(item => item.active);
    const visibleCats = cats.filter(category => category.enabled);
    return <main className="inner-page offer-page"><PageIntro kicker={t('offerPageKicker')} title={t('offerPageTitle')} text={t('offerPageText')}/>
      <div className="offer-category-nav content-wrap">{visibleCats.map(({key,label})=><a key={key} href={`#${key}`} data-testid={`link-skupina-${key}`}>{t(label)}<ArrowDown size={14}/></a>)}</div>
      {visibleCats.map(({key,label,title}) => <section className={`offer-section section-${key}`} id={key} key={key}><div className="content-wrap"><span className="section-kicker">{t(label)}</span><h2 className="serif">{t(title)}</h2>
        <div className="offer-list">{content.offerings.filter(x => x.active && x.category === key).map((item,i)=><OfferingCard key={item.id} item={item} index={i}/>)}</div>
        {!content.offerings.some(x => x.active && x.category === key) && <p className="empty-inline" data-testid={`empty-${key}`}>{t('offerEmptyItem')}</p>}
        {key === 'lunch' && menu.length > 0 && <div className="menu-board"><div className="menu-title"><span className="section-kicker">{t('menuKicker')}</span><h3 className="serif">{t('menuTitle')}</h3></div>{menu.map(item=><div className="menu-row" key={item.id} data-testid={`menu-item-${item.id}`}><div><small>{item.category}</small><h4>{item.title}</h4><p>{item.description}</p></div><b>{item.price}</b></div>)}</div>}
      </div></section>)}
      <ContactBand content={content}/>
    </main>;
  }}/>;
}
function GalleryPage() {
  return <PageData page={(content, t) => {
    const photos = content.gallery.filter(x => x.active);
    return <main className="inner-page gallery-page"><PageIntro kicker={t('galleryPageKicker')} title={t('galleryPageTitle')} text={t('galleryPageText')}/>
      {photos.length ? <div className="gallery-grid content-wrap">{photos.map((item,i)=><figure key={item.id} className={`gallery-item gallery-item-${i%5}`} data-testid={`gallery-item-${item.id}`}><img src={item.imageUrl} alt={item.caption || content.siteName}/>{item.caption && <figcaption>{item.caption}</figcaption>}</figure>)}</div> : <div className="empty-gallery content-wrap"><Camera size={34}/><h2 className="serif">{t('galleryEmptyTitle')}</h2><p>{t('galleryEmptyText')}</p><Link href="/kontakt" className="btn" data-testid="button-galeria-kontakt">{t('galleryContact')} <ArrowRight size={15}/></Link></div>}
      <ContactBand content={content}/>
    </main>;
  }}/>;
}
function ContactPage() {
  return <PageData page={(content, t, language) => {
    const {contact, openingHours} = content;
    const mapRadius = .035 / Math.pow(2, Math.max(0, contact.mapZoom - 13));
    const mapSrc = contact.latitude !== null && contact.longitude !== null ? `https://www.openstreetmap.org/export/embed.html?bbox=${contact.longitude-mapRadius}%2C${contact.latitude-mapRadius}%2C${contact.longitude+mapRadius}%2C${contact.latitude+mapRadius}&layer=mapnik&marker=${contact.latitude}%2C${contact.longitude}` : '';
    return <main className="inner-page contact-page"><PageIntro kicker={t('contactPageKicker')} title={t('contactPageTitle')} text={t('contactPageText')}/>
      <section className="contact-layout content-wrap"><div className="contact-details">
        <div className="contact-detail"><span className="detail-icon"><MapPin/></span><div><span className="section-kicker">{t('contactFindUs')}</span><p>{contact.address || t('addressMissing')}</p></div></div>
        {contact.phone && <div className="contact-detail"><span className="detail-icon"><Phone/></span><div><span className="section-kicker">{t('contactCall')}</span><a href={`tel:${contact.phone}`}>{contact.phone}</a></div></div>}
        {contact.email && <div className="contact-detail"><span className="detail-icon"><Mail/></span><div><span className="section-kicker">{t('contactWrite')}</span><a href={`mailto:${contact.email}`}>{contact.email}</a></div></div>}
        <div className="hours-card"><div className="hours-title"><Clock3/><h2 className="serif">{t('hoursTitle')}</h2></div>{Object.entries(openingHours).map(([day,time])=><div key={day}><span>{DAY_LABELS[language][day] || day}</span><b>{time || t('closed')}</b></div>)}</div>
      </div><div className="map-wrap">{mapSrc ? <iframe title={t('mapTitle')} src={mapSrc} loading="lazy" referrerPolicy="no-referrer-when-downgrade" data-testid="map-location"/> : <div className="map-empty"><MapPin size={34}/><h3 className="serif">{t('mapPreparing')}</h3><p>{t('mapPreparingText')}</p></div>}<div className="map-label"><span><i/> {t('mapLabel')}</span>{contact.latitude !== null && contact.longitude !== null && <a target="_blank" rel="noreferrer" href={`https://www.openstreetmap.org/?mlat=${contact.latitude}&mlon=${contact.longitude}#map=${contact.mapZoom}/${contact.latitude}/${contact.longitude}`}>{t('openMap')} <ExternalLink size={13}/></a>}</div></div></section>
      <div className="contact-bottom content-wrap"><span>{t('contactBottom')}</span><Heart size={17}/></div>
    </main>;
  }}/>;
}

function NotFoundPage() {
  return <PageData page={(content, t) => <main className="inner-page not-found-page content-wrap">
    <span className="section-kicker">404</span>
    <h1 className="serif">{t('notFoundTitle')}</h1>
    <p>{t('notFoundText')}</p>
    <Link className="btn" href="/" data-testid="button-not-found-home">{t('backHome')} <ArrowRight size={16}/></Link>
  </main>}/>;
}

function AdminRoute() {
  const sessionQuery = useQuery({ queryKey:['admin-session'], queryFn:getAdminSession, retry:false });
  const qc = useQueryClient();
  const [session, setSession] = useState<AdminSession | null>(null);
  useEffect(() => {
    document.title = 'Administrácia | Chlebotéka';
    upsertMetaTag('name', 'robots', 'noindex, nofollow');
  }, []);
  useEffect(() => { if (sessionQuery.data) setSession(sessionQuery.data); }, [sessionQuery.data]);
  if (sessionQuery.isLoading) return <main className="admin-screen"><LoadingState label="Overujeme administrátorský prístup…" /></main>;
  if (sessionQuery.isError) return <main className="admin-screen"><AdminAuthShell><ErrorState message={sessionQuery.error instanceof Error ? sessionQuery.error.message : 'Server administrácie neodpovedá.'} retry={() => void sessionQuery.refetch()} /></AdminAuthShell></main>;
  const activeSession = session || sessionQuery.data;
  if (!activeSession) return <main className="admin-screen"><AdminAuthShell><ErrorState message="Nepodarilo sa načítať stav administrátora." retry={() => void sessionQuery.refetch()}/></AdminAuthShell></main>;
  if (!activeSession.authenticated) return <AdminAuth session={activeSession} onSuccess={s => {setSession(s); void qc.invalidateQueries({queryKey:['admin-session']});}}/>;
  if (activeSession.mustChangePassword) return <AdminPasswordChange session={activeSession} onSuccess={s => {setSession(s); void qc.invalidateQueries({queryKey:['admin-session']});}}/>;
  return <AdminEditor session={activeSession} onLogout={() => {setSession({...activeSession,authenticated:false});void qc.invalidateQueries({queryKey:['admin-session']});}} />;
}
function AdminAuthShell({children}: {children:ReactNode}) {
  return <div className="admin-auth-wrap"><Link href="/" className="back-site" data-testid="link-back-site"><ArrowDown className="back-arrow"/> Späť na stránku</Link><div className="auth-brand"><Brand/><span className="admin-label">ADMINISTRÁCIA</span></div>{children}</div>;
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
type TabKey='content'|'notices'|'popups'|'offerings'|'lunch'|'gallery'|'languages'|'settings';
function AdminEditor({session,onLogout}:{session:AdminSession;onLogout:()=>void}) {
  const siteQuery=useQuery({queryKey:['admin-site'],queryFn:getAdminSite});
  const [content,setContent]=useState<SiteContent|null>(null); const [tab,setTab]=useState<TabKey>('content'); const [message,setMessage]=useState('');
  useEffect(()=>{if(siteQuery.data&&!content)setContent(siteQuery.data);},[siteQuery.data,content]);
  const save=useMutation({mutationFn:(value:SiteContent)=>saveAdminSite(value,session.csrfToken),onSuccess:data=>{setContent(data);void queryClient.invalidateQueries({queryKey:['public-site']});setMessage('Zmeny boli uložené.');window.setTimeout(()=>setMessage(''),3500);},onError:err=>setMessage(err instanceof Error?err.message:'Uloženie sa nepodarilo.')});
  const logout=async()=>{try{await logoutAdmin(session.csrfToken);onLogout();}catch(err){setMessage(err instanceof Error?err.message:'Odhlásenie sa nepodarilo.');}};
  if(siteQuery.isLoading)return <main className="admin-screen"><LoadingState label="Načítavame obsah stránky…"/></main>;
  if(siteQuery.isError||!content)return <main className="admin-screen"><AdminAuthShell><ErrorState message={siteQuery.error instanceof Error?siteQuery.error.message:'Obsah administrácie sa nepodarilo načítať.'} retry={()=>void siteQuery.refetch()}/></AdminAuthShell></main>;
  const update=(patch:Partial<SiteContent>)=>setContent(prev=>prev?{...prev,...patch}:prev);
  const nav:[TabKey,string,typeof Eye][]=[['content','Texty a sekcie',Pencil],['notices','Oznamy',ArrowUpRight],['popups','Vyskakovacie okná',Eye],['offerings','Ponuka',Wheat],['lunch','Obedové menu',Utensils],['gallery','Galéria',Camera],['languages','Jazyky',Languages],['settings','Kontakt a SEO',MapPin]];
  return <div className="admin-shell">
    <aside className="admin-sidebar"><Brand/><div className="admin-side-title">SPRÁVA OBSAHU</div><nav>{nav.map(([id,label,Icon])=><button className={tab===id?'admin-nav-item selected':'admin-nav-item'} onClick={()=>setTab(id)} key={id} data-testid={`admin-tab-${id}`}><Icon size={17}/>{label}</button>)}</nav><div className="admin-sidebar-bottom"><span className="admin-user"><i/>{session.username}</span><button className="admin-nav-item logout" onClick={logout} data-testid="button-logout"><LogOut size={17}/>Odhlásiť sa</button><Link href="/" className="view-site" data-testid="link-preview-site"><ExternalLink size={14}/>Zobraziť web</Link></div></aside>
    <main className="admin-main"><header className="admin-topbar"><div><span className="section-kicker">CHLEBOTÉKA / ADMIN</span><h1 className="serif">{nav.find(n=>n[0]===tab)?.[1]}</h1></div><button className="btn save-button" onClick={()=>save.mutate(content)} disabled={save.isPending} data-testid="button-save-site">{save.isPending?<LoaderCircle className="spin"/>:<Save size={17}/>} Uložiť zmeny</button></header>
      {message&&<div className={save.isError?'admin-alert error':'admin-alert'} role="status" data-testid="status-save">{save.isSuccess&&<Check size={16}/>} {message}<button onClick={()=>setMessage('')} aria-label="Zavrieť správu"><X size={15}/></button></div>}
      <div className="admin-workspace">
        {tab==='content'&&<ContentEditor content={content} update={update} session={session}/>}
        {tab==='notices'&&<CollectionEditor title="Horné oznamy" description="Píšte krátke textové správy. Oznamy môžete zapínať, vypínať, upravovať aj mazať." rows={content.notices} create={()=>({id:makeId(),text:'Novinka z Chlebotéky',active:true})} onChange={rows=>update({notices:rows})} fields={[{key:'text',label:'Text'}]}/>}
        {tab==='popups'&&<CollectionEditor title="Vyskakovacie okná" description="Aktívne okná sa zobrazia pri každom otvorení stránky aj pri navigácii. Každé sa zavrie po 15 sekundách alebo po kliknutí na X." rows={content.popups} create={()=>({id:makeId(),title:'Novinka z nášho domu',body:'',imageUrl:'',buttonLabel:'',buttonUrl:'',active:true,showOnEveryPage:true,durationSeconds:15})} onChange={rows=>update({popups:rows})} fields={[{key:'title',label:'Nadpis'},{key:'body',label:'Text',multiline:true},{key:'imageUrl',label:'URL obrázka'},{key:'buttonLabel',label:'Text tlačidla'},{key:'buttonUrl',label:'Odkaz tlačidla'}]} session={session}/>}
        {tab==='offerings'&&<CollectionEditor<Offering> title="Pekáreň, víno a večera" description="Karty ponuky, ktoré sa zobrazujú na úvodnej stránke a v sekcii ponuky." rows={content.offerings} create={()=>({id:makeId(),title:'Nová ponuka',description:'',imageUrl:'',category:'bakery',active:true})} onChange={rows=>update({offerings:rows})} fields={[{key:'title',label:'Názov'},{key:'description',label:'Popis',multiline:true},{key:'category',label:'Kategória',options:['bakery','wine','lunch','evening']},{key:'imageUrl',label:'Obrázok',upload:true}]} session={session}/>}
        {tab==='lunch'&&<CollectionEditor title="Jedálny lístok" description="Denné jedlá, kategória a cena. Neaktívne položky sa na webe nezobrazia." rows={content.menuItems} create={()=>({id:makeId(),title:'Nové jedlo',description:'',price:'',category:'Hlavné jedlo',active:true})} onChange={rows=>update({menuItems:rows})} fields={[{key:'title',label:'Názov'},{key:'description',label:'Popis',multiline:true},{key:'price',label:'Cena'},{key:'category',label:'Kategória'}]}/>}
        {tab==='gallery'&&<CollectionEditor title="Fotogaléria" description="Pridajte momenty z nášho domu. Obrázky sa zobrazia v galérii aj na úvodnej stránke." rows={content.gallery} create={()=>({id:makeId(),imageUrl:'',caption:'',active:true})} onChange={rows=>update({gallery:rows})} fields={[{key:'imageUrl',label:'Obrázok',upload:true},{key:'caption',label:'Popis'}]} session={session}/>}
        {tab==='languages'&&<LanguageEditor content={content} update={update}/>}
        {tab==='settings'&&<SettingsEditor content={content} update={update} session={session}/>}
      </div>
    </main>
  </div>;
}
function makeId(){return typeof crypto!=='undefined'&&'randomUUID'in crypto?crypto.randomUUID():`${Date.now()}-${Math.random().toString(36).slice(2)}`;}
function ContentEditor({content,update,session}:{content:SiteContent;update:(p:Partial<SiteContent>)=>void;session:AdminSession}) {
  const sections:[SectionKey,string][]=[['hero','Úvodná fotografia'],['about','Náš príbeh'],['bakery','Pekáreň'],['wine','Víno'],['lunch','Obed'],['evening','Večerné posedenie'],['gallery','Galéria'],['contact','Kontakt']];
  return <div className="editor-stack"><div className="editor-panel"><PanelHeading title="Úvodná stránka" description="Texty, ktoré návštevníka privítajú hneď pri dverách."/><div className="form-grid two">
    <Field label="Názov podniku" value={content.siteName} onChange={v=>update({siteName:v})} testId="input-site-name"/>
    <Field label="Krátky podpis" value={content.tagline} onChange={v=>update({tagline:v})} testId="input-tagline"/>
    <Field label="Nadpis úvodu" value={content.heroTitle} onChange={v=>update({heroTitle:v})} multiline testId="input-hero-title"/>
    <Field label="Text úvodu" value={content.heroDescription} onChange={v=>update({heroDescription:v})} multiline testId="input-hero-description"/>
    <ImageField label="Hlavná fotografia" value={content.heroImageUrl} onChange={v=>update({heroImageUrl:v})} session={session} testId="input-hero-image"/>
    <ImageField label="Logo (nepovinné)" value={content.logoUrl} onChange={v=>update({logoUrl:v})} session={session} testId="input-logo"/>
  </div></div>
  <div className="editor-panel"><PanelHeading title="O nás" description="Povedzte, kto ste a čo sa u vás deje počas dňa."/><div className="form-grid"><Field label="Nadpis príbehu" value={content.aboutTitle} onChange={v=>update({aboutTitle:v})} testId="input-about-title"/><Field label="Text príbehu" value={content.aboutText} onChange={v=>update({aboutText:v})} multiline testId="input-about-text"/></div></div>
  <div className="editor-panel"><PanelHeading title="Viditeľnosť sekcií" description="Sekcie môžete skryť bez toho, aby ste vymazali ich obsah."/><div className="toggle-grid">{sections.map(([key,label])=><label className="toggle-row" key={key}><span>{label}</span><input type="checkbox" checked={content.sections[key]} onChange={e=>update({sections:{...content.sections,[key]:e.target.checked}})} data-testid={`toggle-section-${key}`}/><i/></label>)}</div></div></div>;
}
function SettingsEditor({content,update,session}:{content:SiteContent;update:(p:Partial<SiteContent>)=>void;session:AdminSession}) {
  const [current,setCurrent]=useState('');const [next,setNext]=useState('');const [confirm,setConfirm]=useState('');const [passMessage,setPassMessage]=useState('');const [busy,setBusy]=useState(false);
  const changePassword=async(e:React.FormEvent)=>{e.preventDefault();setPassMessage('');if(next===''){setPassMessage('Heslo nesmie byť prázdne.');return;}if(next!==confirm){setPassMessage('Heslá sa nezhodujú.');return;}setBusy(true);try{await changeAdminPassword(current,next,session.csrfToken);setCurrent('');setNext('');setConfirm('');setPassMessage('Heslo bolo zmenené.');}catch(err){setPassMessage(err instanceof Error?err.message:'Zmenu hesla sa nepodarilo uložiť.');}finally{setBusy(false);}};
  const hourKeys=useMemo(()=>Object.keys(content.openingHours).length?Object.keys(content.openingHours):Object.keys(dayLabels),[content.openingHours]);
  return <div className="editor-stack">
    <div className="editor-panel"><PanelHeading title="Kontakt a poloha" description="Údaje na stránke kontaktu a v spodnej časti webu."/><div className="form-grid two">
      <Field label="Adresa" value={content.contact.address} onChange={v=>update({contact:{...content.contact,address:v}})} testId="input-address"/>
      <Field label="Telefón" value={content.contact.phone} onChange={v=>update({contact:{...content.contact,phone:v}})} testId="input-phone"/>
      <Field label="E-mail" value={content.contact.email} onChange={v=>update({contact:{...content.contact,email:v}})} testId="input-email"/>
      <Field label="Zväčšenie mapy" type="number" value={content.contact.mapZoom} onChange={v=>update({contact:{...content.contact,mapZoom:Number(v)}})} testId="input-map-zoom"/>
      <Field label="Zemepisná šírka" type="number" value={content.contact.latitude ?? ''} onChange={v=>update({contact:{...content.contact,latitude:v===''?null:Number(v)}})} testId="input-latitude"/>
      <Field label="Zemepisná dĺžka" type="number" value={content.contact.longitude ?? ''} onChange={v=>update({contact:{...content.contact,longitude:v===''?null:Number(v)}})} testId="input-longitude"/>
    </div></div>
    <div className="editor-panel"><PanelHeading title="Otváracie hodiny" description="Použite napríklad 8:00 – 18:00 alebo Zatvorené."/><div className="hours-editor">{hourKeys.map(day=><label key={day}><span>{dayLabels[day]||day}</span><input className="input-field" value={content.openingHours[day]} onChange={e=>update({openingHours:{...content.openingHours,[day]:e.target.value}})} data-testid={`input-hours-${day}`}/></label>)}</div></div>
    <div className="editor-panel"><PanelHeading title="Vyhľadávanie a sociálne siete" description="Metadáta pre zdieľanie a vyhľadávače."/><div className="form-grid"><Field label="SEO titulok" value={content.seoTitle} onChange={v=>update({seoTitle:v})} testId="input-seo-title"/><Field label="SEO popis" value={content.seoDescription} onChange={v=>update({seoDescription:v})} multiline testId="input-seo-description"/><Field label="Instagram URL" value={content.instagramUrl} onChange={v=>update({instagramUrl:v})} testId="input-instagram"/><Field label="Facebook URL" value={content.facebookUrl} onChange={v=>update({facebookUrl:v})} testId="input-facebook"/></div></div>
     <div className="editor-panel"><PanelHeading title="Zmena hesla" description="Heslo môže mať ľubovoľnú dĺžku, musí však byť vyplnené."/><form className="password-grid" onSubmit={changePassword}><Field label="Aktuálne heslo" type="password" value={current} onChange={setCurrent} testId="input-current-password"/><Field label="Nové heslo" type="password" value={next} onChange={setNext} testId="input-new-password"/><Field label="Zopakujte nové heslo" type="password" value={confirm} onChange={setConfirm} testId="input-confirm-password"/><button className="btn" disabled={busy} data-testid="button-change-password">{busy?<LoaderCircle className="spin"/>:<KeyRound size={16}/>} Zmeniť heslo</button>{passMessage&&<p role="status" className="password-message" data-testid="status-password">{passMessage}</p>}</form></div>
  </div>;
}
type FieldDef={key:string;label:string;type?:string;multiline?:boolean;options?:string[];upload?:boolean};
function CollectionEditor<T extends {id:string;active:boolean}>({title,description,rows,create,onChange,fields,session}: {title:string;description:string;rows:T[];create:()=>T;onChange:(rows:T[])=>void;fields:FieldDef[];session?:AdminSession}) {
  const patch=(id:string,key:string,value:unknown)=>onChange(rows.map(row=>row.id===id?{...row,[key]:value}:row));
  const remove=(id:string)=>onChange(rows.filter(row=>row.id!==id));
  return <div className="editor-stack"><div className="editor-panel collection-top"><PanelHeading title={title} description={description}/><button className="btn add-button" onClick={()=>onChange([...rows,create()])} data-testid="button-add-item"><Plus size={17}/> Pridať</button></div>
    {!rows.length?<div className="admin-empty" data-testid="empty-admin-list"><span><Plus/></span><h3 className="serif">Zatiaľ tu nič nie je.</h3><p>Pridajte prvú položku a zobrazí sa na webe.</p><button className="btn" onClick={()=>onChange([create()])} data-testid="button-add-first">Pridať položku</button></div>:
    rows.map((row,index)=><article className="collection-row" key={row.id} data-testid={`admin-row-${row.id}`}><div className="collection-row-head"><span className="collection-index">{String(index+1).padStart(2,'0')}</span><label className="active-toggle"><input type="checkbox" checked={row.active} onChange={e=>patch(row.id,'active',e.target.checked)} data-testid={`toggle-active-${row.id}`}/>{row.active?<Eye size={15}/>:<EyeOff size={15}/>} {row.active?'Zobrazené':'Skryté'}</label><button className="icon-action danger" onClick={()=>remove(row.id)} aria-label="Odstrániť položku" data-testid={`button-delete-${row.id}`}><Trash2 size={16}/></button></div>
      <div className="form-grid two">{fields.map(field=>{const value=(row as Record<string,unknown>)[field.key];if(field.upload&&session)return <ImageField key={field.key} label={field.label} value={String(value??'')} onChange={v=>patch(row.id,field.key,v)} session={session} testId={`input-${field.key}-${row.id}`}/>;if(field.options)return <label className="field-wrap" key={field.key}><span className="field-label">{field.label}</span><select className="input-field" value={String(value??'')} onChange={e=>patch(row.id,field.key,e.target.value)} data-testid={`input-${field.key}-${row.id}`}>{field.options.map(o=><option key={o} value={o}>{o}</option>)}</select></label>;return <Field key={field.key} label={field.label} value={value as string|number??''} type={field.type} multiline={field.multiline} onChange={v=>patch(row.id,field.key,field.type==='number'?Number(v):v)} testId={`input-${field.key}-${row.id}`}/>})}</div>
    </article>)}</div>;
}
function PanelHeading({title,description}:{title:string;description:string}){return <div className="panel-heading"><div><h2 className="serif">{title}</h2><p>{description}</p></div></div>;}
function Field({label,value,onChange,type='text',multiline=false,testId}:{label:string;value:string|number;onChange:(v:string)=>void;type?:string;multiline?:boolean;testId:string}) {
  return <label className="field-wrap"><span className="field-label">{label}</span>{multiline?<textarea className="input-field" rows={3} value={value} onChange={e=>onChange(e.target.value)} data-testid={testId}/>:<input className="input-field" type={type} value={value} onChange={e=>onChange(e.target.value)} data-testid={testId}/>}</label>;
}
function ImageField({label,value,onChange,session,testId}:{label:string;value:string;onChange:(v:string)=>void;session:AdminSession;testId:string}) {
  const [uploading,setUploading]=useState(false);const [error,setError]=useState('');
  const upload=async(file?:File)=>{if(!file)return;setError('');setUploading(true);try{const result=await uploadAdminImage(file,session.csrfToken);onChange(result.url);}catch(err){setError(err instanceof Error?err.message:'Nahratie obrázka sa nepodarilo.');}finally{setUploading(false);}};
  return <div className="field-wrap image-field"><span className="field-label">{label}</span><div className="image-input-row">{value&&<img src={value} alt={`Náhľad: ${label}`} data-testid={`preview-${testId}`}/>}<input className="input-field" value={value} onChange={e=>onChange(e.target.value)} placeholder="URL obrázka" data-testid={testId}/><label className="upload-button" title="Nahrať obrázok"><Upload size={16}/><input type="file" accept="image/*" onChange={e=>void upload(e.target.files?.[0])} aria-label={`Nahrať: ${label}`} data-testid={`upload-${testId}`}/></label></div>{uploading&&<small className="upload-state">Nahrávame…</small>}{error&&<small className="form-error">{error}</small>}</div>;
}

function Router() {
  return <RoutedErrorBoundary><Switch>
    <Route path="/" component={HomePage}/><Route path="/ponuka" component={OfferPage}/><Route path="/galeria" component={GalleryPage}/><Route path="/kontakt" component={ContactPage}/><Route path="/admin" component={AdminRoute}/><Route component={NotFoundPage}/>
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
