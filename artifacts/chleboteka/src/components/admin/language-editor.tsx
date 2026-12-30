import { useState } from "react";
import { Check, Languages } from "lucide-react";
import type {
  EditableLanguage,
  LanguageTranslation,
  LocalizedItemText,
  SiteContent,
} from "@/lib/api";
import {
  DEFAULT_PUBLIC_UI_COPY,
  EDITABLE_LOCALES,
  LOCALE_META,
  PUBLIC_UI_TEXT_GROUPS,
} from "@/lib/localization";

type LanguageEditorProps = {
  content: SiteContent;
  update: (patch: Partial<SiteContent>) => void;
};

type ItemCollection = "notices" | "popups" | "offerings" | "menuItems" | "gallery" | "jobs";

type TranslationField = {
  key: string;
  label: string;
  value: string;
  multiline?: boolean;
};

type TranslationRow = {
  id: string;
  source: string;
  fields: TranslationField[];
};

function Field({
  label,
  value,
  multiline = false,
  onChange,
}: {
  label: string;
  value: string;
  multiline?: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      {multiline ? (
        <textarea
          className="input-field"
          rows={3}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          className="input-field"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

function PanelHeading({ title, description }: { title: string; description: string }) {
  return (
    <div className="panel-heading">
      <div>
        <h2 className="serif">{title}</h2>
        <p>{description}</p>
      </div>
    </div>
  );
}

function TranslationItems({
  title,
  rows,
  onChange,
}: {
  title: string;
  rows: TranslationRow[];
  onChange: (id: string, key: string, value: string) => void;
}) {
  if (!rows.length) return null;
  return (
    <section className="editor-panel">
      <PanelHeading title={title} description="Preklady sa používajú pri zvolenom jazyku webu." />
      <div className="translation-items">
        {rows.map((row) => (
          <div className="translation-item" key={row.id}>
            <p className="translation-source">{row.source}</p>
            <div className="form-grid two">
              {row.fields.map((field) => (
                <Field
                  key={`${row.id}-${field.key}`}
                  label={field.label}
                  value={field.value}
                  multiline={field.multiline}
                  onChange={(value) => onChange(row.id, field.key, value)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default function LanguageEditor({ content, update }: LanguageEditorProps) {
  const [locale, setLocale] = useState<EditableLanguage>("en");
  const current = content.translations[locale];

  const updateCurrent = (patch: Partial<LanguageTranslation>) => {
    update({
      translations: {
        ...content.translations,
        [locale]: { ...current, ...patch },
      },
    });
  };

  const updateItem = (collection: ItemCollection, id: string, key: string, value: string) => {
    const itemMap = current[collection] as Record<string, LocalizedItemText>;
    updateCurrent({
      [collection]: {
        ...itemMap,
        [id]: { ...(itemMap[id] ?? {}), [key]: value },
      },
    } as Partial<LanguageTranslation>);
  };

  const setField = (key: string, value: string) => {
    updateCurrent({ fields: { ...current.fields, [key]: value } });
  };

  const setUiText = (key: string, value: string) => {
    updateCurrent({ ui: { ...current.ui, [key]: value } });
  };

  const noticeRows: TranslationRow[] = content.notices.map((item) => ({
    id: item.id,
    source: `SK · ${item.text}`,
    fields: [{
      key: "text",
      label: "Preklad oznamu",
      value: current.notices[item.id]?.text || item.text,
      multiline: true,
    }],
  }));
  const popupRows: TranslationRow[] = content.popups.map((item) => ({
    id: item.id,
    source: `SK · ${item.title}`,
    fields: [
      { key: "title", label: "Nadpis", value: current.popups[item.id]?.title || item.title },
      { key: "body", label: "Text", value: current.popups[item.id]?.body || item.body, multiline: true },
      { key: "buttonLabel", label: "Text tlačidla", value: current.popups[item.id]?.buttonLabel || item.buttonLabel },
    ],
  }));
  const offeringRows: TranslationRow[] = content.offerings.map((item) => ({
    id: item.id,
    source: `SK · ${item.title}`,
    fields: [
      { key: "title", label: "Názov", value: current.offerings[item.id]?.title || item.title },
      { key: "description", label: "Popis", value: current.offerings[item.id]?.description || item.description, multiline: true },
    ],
  }));
  const menuRows: TranslationRow[] = content.menuItems.map((item) => ({
    id: item.id,
    source: `SK · ${item.title}`,
    fields: [
      { key: "title", label: "Názov jedla", value: current.menuItems[item.id]?.title || item.title },
      { key: "description", label: "Popis", value: current.menuItems[item.id]?.description || item.description, multiline: true },
      { key: "category", label: "Kategória", value: current.menuItems[item.id]?.category || item.category },
    ],
  }));
  const galleryRows: TranslationRow[] = content.gallery.map((item) => ({
    id: item.id,
    source: `SK · ${item.caption || "Popis fotografie"}`,
    fields: [{
      key: "caption",
      label: "Popis fotografie",
      value: current.gallery[item.id]?.caption || item.caption,
    }],
  }));
  const jobRows: TranslationRow[] = (content.jobs ?? []).map((item) => ({
    id: item.id,
    source: `SK · ${item.title || "Pracovná pozícia"}`,
    fields: [
      { key: "title", label: "Názov pozície", value: current.jobs?.[item.id]?.title || item.title },
      { key: "employmentType", label: "Typ úväzku", value: current.jobs?.[item.id]?.employmentType || item.employmentType },
      { key: "location", label: "Miesto práce", value: current.jobs?.[item.id]?.location || item.location },
      { key: "salary", label: "Odmena", value: current.jobs?.[item.id]?.salary || item.salary },
      { key: "description", label: "Popis", value: current.jobs?.[item.id]?.description || item.description, multiline: true },
      { key: "requirements", label: "Požiadavky a benefity", value: current.jobs?.[item.id]?.requirements || item.requirements, multiline: true },
    ],
  }));

  return (
    <div className="editor-stack">
      <section className="editor-panel">
        <PanelHeading
          title="Dostupné jazyky"
          description="Slovenčina zostáva vždy zapnutá. Ostatné jazyky sa zobrazia vo verejnom prepínači."
        />
        <div className="language-enable-grid">
          <div className="toggle-row language-locked" aria-label="Slovenčina je vždy zapnutá">
            <span><span className="language-flag">🇸🇰</span> Slovenčina</span>
            <span className="language-enabled-check"><Check size={15} /> Vždy zapnutá</span>
          </div>
          {EDITABLE_LOCALES.map((code) => {
            const enabled = content.enabledLanguages.includes(code);
            return (
              <label className="toggle-row" key={code}>
                <span><span className="language-flag">{LOCALE_META[code].flag}</span> {LOCALE_META[code].name}</span>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => update({
                    enabledLanguages: event.target.checked
                      ? [...content.enabledLanguages, code]
                      : content.enabledLanguages.filter((language) => language !== code),
                  })}
                  data-testid={`toggle-language-${code}`}
                />
                <i />
              </label>
            );
          })}
        </div>
      </section>

      <section className="editor-panel">
        <PanelHeading
          title="Upraviť preklady"
          description="Preklady predvoleného obsahu sú pripravené. Tu ich môžeš upraviť; nové položky zatiaľ zobrazujú slovenský text, kým ich nepreložíš."
        />
        <div className="language-tabs" role="tablist" aria-label="Jazyk prekladu">
          {EDITABLE_LOCALES.map((code) => (
            <button
              className={locale === code ? "language-tab active" : "language-tab"}
              type="button"
              role="tab"
              aria-selected={locale === code}
              key={code}
              onClick={() => setLocale(code)}
              data-testid={`tab-translation-${code}`}
            >
              <span>{LOCALE_META[code].flag}</span> {LOCALE_META[code].name}
            </button>
          ))}
        </div>

        <div className="translation-section">
          <h3 className="translation-heading"><Languages size={17} /> Obsah stránky</h3>
          <div className="form-grid two">
            {[
              ["siteName", "Názov podniku", false],
              ["tagline", "Krátky podpis", false],
              ["heroTitle", "Nadpis úvodu", true],
              ["heroDescription", "Text úvodu", true],
              ["aboutTitle", "Nadpis príbehu", false],
              ["aboutText", "Text príbehu", true],
              ["seoTitle", "SEO titulok", false],
              ["seoDescription", "SEO popis", true],
              ["cookieBannerText", "Cookies lišta – text", true],
              ["cookieAcceptLabel", "Cookies lišta – tlačidlo Súhlasím", false],
              ["cookieDeclineLabel", "Cookies lišta – tlačidlo Nesúhlasím", false],
              ["privacyLinkLabel", "Pätička – odkaz Cookies / Osobné údaje", false],
              ["privacyTitle", "Okno Cookies / Osobné údaje – nadpis", false],
              ["privacyBody", "Okno Cookies / Osobné údaje – text", true],
              ["holidayHoursTitle", "Sviatky – nadpis", false],
              ["holidayHoursText", "Sviatky – text", true],
            ].map(([key, label, multiline]) => (
              <Field
                key={String(key)}
                label={String(label)}
                value={current.fields[String(key)] || ""}
                multiline={Boolean(multiline)}
                onChange={(value) => setField(String(key), value)}
              />
            ))}
          </div>
        </div>

        <div className="translation-section">
          <h3 className="translation-heading"><Languages size={17} /> Texty rozhrania</h3>
          {PUBLIC_UI_TEXT_GROUPS.map((group) => (
            <div className="translation-ui-group" key={group.title}>
              <h4>{group.title}</h4>
              <div className="form-grid two">
                {group.fields.map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    value={current.ui[key] || DEFAULT_PUBLIC_UI_COPY[locale][key]}
                    multiline={key === "footerPitch" || key === "storyTextFallback" || key === "offerPageText" || key === "galleryPageText" || key === "contactPageText" || key === "mapPreparingText"}
                    onChange={(value) => setUiText(key, value)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <TranslationItems title="Horné oznamy" rows={noticeRows} onChange={(id, key, value) => updateItem("notices", id, key, value)} />
      <TranslationItems title="Popup okná" rows={popupRows} onChange={(id, key, value) => updateItem("popups", id, key, value)} />
      <TranslationItems title="Ponuka" rows={offeringRows} onChange={(id, key, value) => updateItem("offerings", id, key, value)} />
      <TranslationItems title="Obedové menu" rows={menuRows} onChange={(id, key, value) => updateItem("menuItems", id, key, value)} />
      <TranslationItems title="Galéria" rows={galleryRows} onChange={(id, key, value) => updateItem("gallery", id, key, value)} />
      <TranslationItems title="Pracovné ponuky" rows={jobRows} onChange={(id, key, value) => updateItem("jobs", id, key, value)} />
    </div>
  );
}
