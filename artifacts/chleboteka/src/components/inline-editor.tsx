import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Link } from "wouter";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  Eye,
  EyeOff,
  LoaderCircle,
  LogOut,
  Pencil,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  type AdminSession,
  type EditableLanguage,
  type LanguageCode,
  type SiteContent,
  logoutAdmin,
  saveAdminSite,
  uploadAdminImage,
} from "@/lib/api";
import { DEFAULT_PUBLIC_UI_COPY, type PublicUiKey } from "@/lib/localization";

export const ADMIN_DRAFT_KEY = "chleboteka-admin-draft";
export const INLINE_EDIT_MODE_KEY = "chleboteka-inline-edit-active";

export function readStoredInlineEditMode(): boolean {
  try {
    return window.localStorage.getItem(INLINE_EDIT_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setStoredInlineEditMode(enabled: boolean) {
  try {
    if (enabled) {
      window.localStorage.setItem(INLINE_EDIT_MODE_KEY, "1");
    } else {
      window.localStorage.removeItem(INLINE_EDIT_MODE_KEY);
    }
  } catch {
    // Ignore storage issues.
  }
}

export function readAdminDraft(): SiteContent | null {
  try {
    const raw = window.localStorage.getItem(ADMIN_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as SiteContent) : null;
  } catch {
    return null;
  }
}

export function writeAdminDraft(value: SiteContent) {
  try {
    window.localStorage.setItem(ADMIN_DRAFT_KEY, JSON.stringify(value));
  } catch {
    // Ignore storage quota or private mode issues.
  }
}

export function clearAdminDraft() {
  try {
    window.localStorage.removeItem(ADMIN_DRAFT_KEY);
  } catch {
    // Ignore storage issues.
  }
}

type ActiveEdit =
  | {
      kind: "text";
      label: string;
      value: string;
      multiline?: boolean;
      defaultValue?: string;
      placeholder?: string;
      onApply: (next: string) => void;
    }
  | {
      kind: "image";
      label: string;
      value: string;
      onApply: (next: string) => void;
    };

type InlineEditContextValue = {
  isAdmin: boolean;
  editMode: boolean;
  setEditMode: (next: boolean) => void;
  language: LanguageCode;
  draft: SiteContent | null;
  dirty: boolean;
  saving: boolean;
  statusMessage: string;
  statusError: boolean;
  updateDraft: (updater: (prev: SiteContent) => SiteContent) => void;
  openTextEditor: (opts: {
    label: string;
    value: string;
    multiline?: boolean;
    defaultValue?: string;
    placeholder?: string;
    onApply: (next: string) => void;
  }) => void;
  openImageEditor: (opts: {
    label: string;
    value: string;
    onApply: (next: string) => void;
  }) => void;
  editUiKey: (key: PublicUiKey, label: string, multiline?: boolean) => void;
  editSiteField: (
    field:
      | "siteName"
      | "tagline"
      | "heroTitle"
      | "heroDescription"
      | "aboutTitle"
      | "aboutText",
    label: string,
    multiline?: boolean,
  ) => void;
  editHolidayField: (field: "title" | "text", label: string, multiline?: boolean) => void;
  editOfferingField: (id: string, field: "title" | "description", label: string, multiline?: boolean) => void;
  editMenuItemField: (
    id: string,
    field: "title" | "description" | "price" | "category",
    label: string,
    multiline?: boolean,
  ) => void;
  editGalleryCaption: (id: string, label?: string) => void;
  editJobField: (
    id: string,
    field:
      | "title"
      | "employmentType"
      | "location"
      | "salary"
      | "description"
      | "requirements"
      | "contactEmail",
    label: string,
    multiline?: boolean,
  ) => void;
  editContactField: (field: "address" | "phone" | "email", label: string) => void;
  editOpeningHour: (day: string, label: string) => void;
  editSiteImage: (field: "logoUrl" | "heroImageUrl", label: string) => void;
  editHolidayImage: (label: string) => void;
  editOfferingImage: (id: string, label: string) => void;
  addOffering: (category: "bakery" | "wine" | "lunch" | "evening") => void;
  editGalleryImage: (id: string, label: string) => void;
  saveChanges: () => void;
  discardChanges: () => void;
};

const InlineEditContext = createContext<InlineEditContextValue>({
  isAdmin: false,
  editMode: false,
  setEditMode: () => undefined,
  language: "sk",
  draft: null,
  dirty: false,
  saving: false,
  statusMessage: "",
  statusError: false,
  updateDraft: () => undefined,
  openTextEditor: () => undefined,
  openImageEditor: () => undefined,
  editUiKey: () => undefined,
  editSiteField: () => undefined,
  editHolidayField: () => undefined,
  editOfferingField: () => undefined,
  editMenuItemField: () => undefined,
  editGalleryCaption: () => undefined,
  editJobField: () => undefined,
  editContactField: () => undefined,
  editOpeningHour: () => undefined,
  editSiteImage: () => undefined,
  editHolidayImage: () => undefined,
  editOfferingImage: () => undefined,
  addOffering: () => undefined,
  editGalleryImage: () => undefined,
  saveChanges: () => undefined,
  discardChanges: () => undefined,
});

export function useInlineEdit() {
  return useContext(InlineEditContext);
}

function patchTranslationField(
  content: SiteContent,
  locale: EditableLanguage,
  key: string,
  value: string,
): SiteContent {
  const current = content.translations[locale];
  return {
    ...content,
    translations: {
      ...content.translations,
      [locale]: {
        ...current,
        fields: {
          ...current.fields,
          [key]: value,
        },
      },
    },
  };
}

function patchTranslationUi(
  content: SiteContent,
  locale: EditableLanguage,
  key: string,
  value: string,
): SiteContent {
  const current = content.translations[locale];
  const nextUi = { ...current.ui };
  const defaultVal = DEFAULT_PUBLIC_UI_COPY[locale][key as PublicUiKey] ?? "";
  if (value === "" || value === defaultVal) {
    delete nextUi[key];
  } else {
    nextUi[key] = value;
  }
  return {
    ...content,
    translations: {
      ...content.translations,
      [locale]: {
        ...current,
        ui: nextUi,
      },
    },
  };
}

function patchTranslationItem(
  content: SiteContent,
  locale: EditableLanguage,
  collection: "offerings" | "menuItems" | "gallery" | "jobs",
  id: string,
  field: string,
  value: string,
): SiteContent {
  const current = content.translations[locale];
  const map = current[collection] ?? {};
  return {
    ...content,
    translations: {
      ...content.translations,
      [locale]: {
        ...current,
        [collection]: {
          ...map,
          [id]: {
            ...(map[id] ?? {}),
            [field]: value,
          },
        },
      },
    },
  };
}

export function InlineEditProvider({
  baseContent,
  session,
  language,
  children,
}: {
  baseContent: SiteContent;
  session: AdminSession | undefined;
  language: LanguageCode;
  children: (effectiveContent: SiteContent) => ReactNode;
}) {
  const qc = useQueryClient();
  const isAdmin = Boolean(session?.authenticated && !session?.mustChangePassword);
  const [editMode, setEditModeState] = useState<boolean>(() => readStoredInlineEditMode());
  const [draft, setDraft] = useState<SiteContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [statusError, setStatusError] = useState(false);
  const [activeEdit, setActiveEdit] = useState<ActiveEdit | null>(null);

  useEffect(() => {
    if (!isAdmin) {
      setDraft(null);
      setDirty(false);
      setActiveEdit(null);
      setEditModeState(false);
      return;
    }
    const stored = readAdminDraft();
    if (stored && JSON.stringify(stored) !== JSON.stringify(baseContent)) {
      setDraft(stored);
      setDirty(true);
    } else if (!dirty) {
      setDraft(baseContent);
    }
  }, [isAdmin, baseContent]);

  const setEditMode = useCallback((next: boolean) => {
    setEditModeState(next);
    setStoredInlineEditMode(next);
  }, []);

  const handleLogout = useCallback(async () => {
    if (!session) return;
    try {
      await logoutAdmin(session.csrfToken);
      setStoredInlineEditMode(false);
      clearAdminDraft();
      setEditModeState(false);
      setDraft(null);
      setDirty(false);
      setActiveEdit(null);
      qc.setQueryData<AdminSession>(["admin-session"], {
        ...session,
        authenticated: false,
        username: null,
        mustChangePassword: false,
      });
      void qc.invalidateQueries({ queryKey: ["admin-session"] });
    } catch (err) {
      setStatusError(true);
      setStatusMessage(
        err instanceof Error ? err.message : "Odhlásenie sa nepodarilo.",
      );
    }
  }, [qc, session]);

  const updateDraft = useCallback(
    (updater: (prev: SiteContent) => SiteContent) => {
      setDraft((prev) => {
        const current = prev ?? baseContent;
        const next = updater(current);
        writeAdminDraft(next);
        setDirty(true);
        setStatusError(false);
        setStatusMessage("");
        return next;
      });
    },
    [baseContent],
  );

  const saveMutation = useMutation({
    mutationFn: (value: SiteContent) => {
      if (!session) throw new Error("Nie ste prihlásený.");
      return saveAdminSite(value, session.csrfToken);
    },
    onSuccess: (saved) => {
      setDraft(saved);
      setDirty(false);
      clearAdminDraft();
      setStatusError(false);
      setStatusMessage("Zmeny boli uložené.");
      qc.setQueryData(["public-site"], {
        ...saved,
        notices: saved.notices.filter((item) => item.active),
        popups: saved.popups.filter((item) => item.active),
        offerings: saved.offerings.filter((item) => item.active),
        menuItems: saved.menuItems.filter((item) => item.active),
        gallery: saved.gallery.filter((item) => item.active),
        jobs: (saved.jobs ?? []).filter((item) => item.active),
      });
      qc.setQueryData(["admin-site"], saved);
      window.setTimeout(() => setStatusMessage(""), 3200);
    },
    onError: (err) => {
      setStatusError(true);
      setStatusMessage(
        err instanceof Error ? err.message : "Uloženie sa nepodarilo.",
      );
    },
  });

  const saveChanges = useCallback(() => {
    const target = draft ?? baseContent;
    saveMutation.mutate(target);
  }, [baseContent, draft, saveMutation]);

  const discardChanges = useCallback(() => {
    clearAdminDraft();
    setDraft(baseContent);
    setDirty(false);
    setStatusError(false);
    setStatusMessage("Neuložené zmeny boli zahodené.");
    window.setTimeout(() => setStatusMessage(""), 2500);
  }, [baseContent]);

  const openTextEditor = useCallback(
    (opts: Omit<Extract<ActiveEdit, { kind: "text" }>, "kind">) => {
      setActiveEdit({ kind: "text", ...opts });
    },
    [],
  );

  const openImageEditor = useCallback(
    (opts: Omit<Extract<ActiveEdit, { kind: "image" }>, "kind">) => {
      setActiveEdit({ kind: "image", ...opts });
    },
    [],
  );

  const currentContent = isAdmin && draft ? draft : baseContent;

  const editUiKey = useCallback(
    (key: PublicUiKey, label: string, multiline = false) => {
      const defaultValue = DEFAULT_PUBLIC_UI_COPY[language][key] ?? "";
      const currentValue =
        language === "sk"
          ? currentContent.uiTexts?.[key] || defaultValue
          : currentContent.translations?.[language]?.ui?.[key] || defaultValue;
      openTextEditor({
        label,
        value: currentValue,
        defaultValue,
        multiline,
        onApply: (next) => {
          if (language === "sk") {
            updateDraft((prev) => {
              const uiTexts = { ...(prev.uiTexts ?? {}) };
              if (next === "" || next === defaultValue) {
                delete uiTexts[key];
              } else {
                uiTexts[key] = next;
              }
              return { ...prev, uiTexts };
            });
          } else {
            updateDraft((prev) => patchTranslationUi(prev, language, key, next));
          }
        },
      });
    },
    [currentContent, language, openTextEditor, updateDraft],
  );

  const editSiteField = useCallback(
    (
      field:
        | "siteName"
        | "tagline"
        | "heroTitle"
        | "heroDescription"
        | "aboutTitle"
        | "aboutText",
      label: string,
      multiline = false,
    ) => {
      const value =
        language === "sk"
          ? currentContent[field]
          : currentContent.translations?.[language]?.fields?.[field] ||
            currentContent[field];
      openTextEditor({
        label,
        value,
        multiline,
        onApply: (next) => {
          if (language === "sk") {
            updateDraft((prev) => ({ ...prev, [field]: next }));
          } else {
            updateDraft((prev) => patchTranslationField(prev, language, field, next));
          }
        },
      });
    },
    [currentContent, language, openTextEditor, updateDraft],
  );

  const editHolidayField = useCallback(
    (field: "title" | "text", label: string, multiline = false) => {
      const trKey = field === "title" ? "holidayHoursTitle" : "holidayHoursText";
      const value =
        language === "sk"
          ? currentContent.holidayHours?.[field] ?? ""
          : currentContent.translations?.[language]?.fields?.[trKey] ||
            currentContent.holidayHours?.[field] ||
            "";
      openTextEditor({
        label,
        value,
        multiline,
        onApply: (next) => {
          if (language === "sk") {
            updateDraft((prev) => ({
              ...prev,
              holidayHours: { ...prev.holidayHours, [field]: next },
            }));
          } else {
            updateDraft((prev) => patchTranslationField(prev, language, trKey, next));
          }
        },
      });
    },
    [currentContent, language, openTextEditor, updateDraft],
  );

  const editOfferingField = useCallback(
    (id: string, field: "title" | "description", label: string, multiline = false) => {
      const item = currentContent.offerings.find((x) => x.id === id);
      if (!item) return;
      const value =
        language === "sk"
          ? item[field]
          : currentContent.translations?.[language]?.offerings?.[id]?.[field] ||
            item[field];
      openTextEditor({
        label,
        value,
        multiline,
        onApply: (next) => {
          if (language === "sk") {
            updateDraft((prev) => ({
              ...prev,
              offerings: prev.offerings.map((row) =>
                row.id === id ? { ...row, [field]: next } : row,
              ),
            }));
          } else {
            updateDraft((prev) =>
              patchTranslationItem(prev, language, "offerings", id, field, next),
            );
          }
        },
      });
    },
    [currentContent, language, openTextEditor, updateDraft],
  );

  const editMenuItemField = useCallback(
    (
      id: string,
      field: "title" | "description" | "price" | "category",
      label: string,
      multiline = false,
    ) => {
      const item = currentContent.menuItems.find((x) => x.id === id);
      if (!item) return;
      const value =
        language === "sk" || field === "price"
          ? item[field]
          : currentContent.translations?.[language]?.menuItems?.[id]?.[field] ||
            item[field];
      openTextEditor({
        label,
        value,
        multiline,
        onApply: (next) => {
          if (language === "sk" || field === "price") {
            updateDraft((prev) => ({
              ...prev,
              menuItems: prev.menuItems.map((row) =>
                row.id === id ? { ...row, [field]: next } : row,
              ),
            }));
          } else {
            updateDraft((prev) =>
              patchTranslationItem(prev, language, "menuItems", id, field, next),
            );
          }
        },
      });
    },
    [currentContent, language, openTextEditor, updateDraft],
  );

  const editGalleryCaption = useCallback(
    (id: string, label = "Popis fotografie") => {
      const item = currentContent.gallery.find((x) => x.id === id);
      if (!item) return;
      const value =
        language === "sk"
          ? item.caption
          : currentContent.translations?.[language]?.gallery?.[id]?.caption ||
            item.caption;
      openTextEditor({
        label,
        value,
        onApply: (next) => {
          if (language === "sk") {
            updateDraft((prev) => ({
              ...prev,
              gallery: prev.gallery.map((row) =>
                row.id === id ? { ...row, caption: next } : row,
              ),
            }));
          } else {
            updateDraft((prev) =>
              patchTranslationItem(prev, language, "gallery", id, "caption", next),
            );
          }
        },
      });
    },
    [currentContent, language, openTextEditor, updateDraft],
  );

  const editJobField = useCallback(
    (
      id: string,
      field:
        | "title"
        | "employmentType"
        | "location"
        | "salary"
        | "description"
        | "requirements"
        | "contactEmail",
      label: string,
      multiline = false,
    ) => {
      const item = (currentContent.jobs ?? []).find((x) => x.id === id);
      if (!item) return;
      const value =
        language === "sk" || field === "contactEmail"
          ? item[field]
          : currentContent.translations?.[language]?.jobs?.[id]?.[field] ||
            item[field];
      openTextEditor({
        label,
        value,
        multiline,
        onApply: (next) => {
          if (language === "sk" || field === "contactEmail") {
            updateDraft((prev) => ({
              ...prev,
              jobs: (prev.jobs ?? []).map((row) =>
                row.id === id ? { ...row, [field]: next } : row,
              ),
            }));
          } else {
            updateDraft((prev) =>
              patchTranslationItem(prev, language, "jobs", id, field, next),
            );
          }
        },
      });
    },
    [currentContent, language, openTextEditor, updateDraft],
  );

  const editContactField = useCallback(
    (field: "address" | "phone" | "email", label: string) => {
      openTextEditor({
        label,
        value: currentContent.contact[field] ?? "",
        onApply: (next) => {
          updateDraft((prev) => ({
            ...prev,
            contact: { ...prev.contact, [field]: next },
          }));
        },
      });
    },
    [currentContent.contact, openTextEditor, updateDraft],
  );

  const editOpeningHour = useCallback(
    (day: string, label: string) => {
      openTextEditor({
        label,
        value: currentContent.openingHours[day] ?? "",
        placeholder: "Napr. 8:00 – 18:00 alebo Zatvorené",
        onApply: (next) => {
          updateDraft((prev) => ({
            ...prev,
            openingHours: { ...prev.openingHours, [day]: next },
          }));
        },
      });
    },
    [currentContent.openingHours, openTextEditor, updateDraft],
  );

  const editSiteImage = useCallback(
    (field: "logoUrl" | "heroImageUrl", label: string) => {
      openImageEditor({
        label,
        value: currentContent[field] ?? "",
        onApply: (next) => {
          updateDraft((prev) => ({ ...prev, [field]: next }));
        },
      });
    },
    [currentContent, openImageEditor, updateDraft],
  );

  const editHolidayImage = useCallback(
    (label: string) => {
      openImageEditor({
        label,
        value: currentContent.holidayHours?.imageUrl ?? "",
        onApply: (next) => {
          updateDraft((prev) => ({
            ...prev,
            holidayHours: { ...prev.holidayHours, imageUrl: next },
          }));
        },
      });
    },
    [currentContent.holidayHours?.imageUrl, openImageEditor, updateDraft],
  );

  const editOfferingImage = useCallback(
    (id: string, label: string) => {
      const item = currentContent.offerings.find((x) => x.id === id);
      if (!item) return;
      openImageEditor({
        label,
        value: item.imageUrl ?? "",
        onApply: (next) => {
          updateDraft((prev) => ({
            ...prev,
            offerings: prev.offerings.map((row) =>
              row.id === id ? { ...row, imageUrl: next } : row,
            ),
          }));
        },
      });
    },
    [currentContent.offerings, openImageEditor, updateDraft],
  );

  const addOffering = useCallback(
    (category: "bakery" | "wine" | "lunch" | "evening") => {
      const id =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const defaultsByCat: Record<
        "bakery" | "wine" | "lunch" | "evening",
        { title: string; description: string; imageUrl: string }
      > = {
        bakery: {
          title: "Nová ponuka z pekárne",
          description: "Krátky popis pečiva alebo koláča.",
          imageUrl: "",
        },
        wine: {
          title: "Nová ponuka vína",
          description: "Krátky popis vína alebo delikates.",
          imageUrl: "",
        },
        lunch: {
          title: "Nová obedová ponuka",
          description: "Krátky popis obedového jedla.",
          imageUrl: "",
        },
        evening: {
          title: "Nová večerná ponuka",
          description: "Krátky popis večerného posedenia.",
          imageUrl: "",
        },
      };
      const template = defaultsByCat[category];
      updateDraft((prev) => ({
        ...prev,
        offerings: [
          ...prev.offerings,
          {
            id,
            title: template.title,
            description: template.description,
            imageUrl: template.imageUrl,
            category,
            active: true,
          },
        ],
      }));
    },
    [updateDraft],
  );

  const editGalleryImage = useCallback(
    (id: string, label: string) => {
      const item = currentContent.gallery.find((x) => x.id === id);
      if (!item) return;
      openImageEditor({
        label,
        value: item.imageUrl ?? "",
        onApply: (next) => {
          updateDraft((prev) => ({
            ...prev,
            gallery: prev.gallery.map((row) =>
              row.id === id ? { ...row, imageUrl: next } : row,
            ),
          }));
        },
      });
    },
    [currentContent.gallery, openImageEditor, updateDraft],
  );

  const value = useMemo<InlineEditContextValue>(
    () => ({
      isAdmin,
      editMode,
      setEditMode,
      language,
      draft: currentContent,
      dirty,
      saving: saveMutation.isPending,
      statusMessage,
      statusError,
      updateDraft,
      openTextEditor,
      openImageEditor,
      editUiKey,
      editSiteField,
      editHolidayField,
      editOfferingField,
      editMenuItemField,
      editGalleryCaption,
      editJobField,
      editContactField,
      editOpeningHour,
      editSiteImage,
      editHolidayImage,
      editOfferingImage,
      addOffering,
      editGalleryImage,
      saveChanges,
      discardChanges,
    }),
    [
      isAdmin,
      editMode,
      setEditMode,
      language,
      currentContent,
      dirty,
      saveMutation.isPending,
      statusMessage,
      statusError,
      updateDraft,
      openTextEditor,
      openImageEditor,
      editUiKey,
      editSiteField,
      editHolidayField,
      editOfferingField,
      editMenuItemField,
      editGalleryCaption,
      editJobField,
      editContactField,
      editOpeningHour,
      editSiteImage,
      editHolidayImage,
      editOfferingImage,
      addOffering,
      editGalleryImage,
      saveChanges,
      discardChanges,
    ],
  );

  return (
    <InlineEditContext.Provider value={value}>
      {children(currentContent)}
      {isAdmin && (
        <InlineEditBar
          editMode={editMode}
          onToggleMode={() => setEditMode(!editMode)}
          dirty={dirty}
          saving={saveMutation.isPending}
          statusMessage={statusMessage}
          statusError={statusError}
          onSave={saveChanges}
          onDiscard={discardChanges}
          onLogout={() => void handleLogout()}
        />
      )}
      {isAdmin && activeEdit && session && (
        <InlineEditModal
          activeEdit={activeEdit}
          csrfToken={session.csrfToken}
          onClose={() => setActiveEdit(null)}
        />
      )}
    </InlineEditContext.Provider>
  );
}

export function EditPencil({
  label,
  onClick,
  variant = "inline",
  light = false,
  testId,
}: {
  label: string;
  onClick: () => void;
  variant?: "inline" | "image";
  light?: boolean;
  testId?: string;
}) {
  const { isAdmin, editMode } = useInlineEdit();
  if (!isAdmin || !editMode) return null;
  const className =
    variant === "image"
      ? "inline-image-pencil"
      : `inline-pencil-btn${light ? " is-light" : ""}`;
  return (
    <button
      type="button"
      className={className}
      title={`Upraviť: ${label}`}
      aria-label={`Upraviť: ${label}`}
      data-testid={testId}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
    >
      <Pencil size={variant === "image" ? 13 : 11} />
      {variant === "image" && <span>{label}</span>}
    </button>
  );
}

function InlineEditBar({
  editMode,
  onToggleMode,
  dirty,
  saving,
  statusMessage,
  statusError,
  onSave,
  onDiscard,
  onLogout,
}: {
  editMode: boolean;
  onToggleMode: () => void;
  dirty: boolean;
  saving: boolean;
  statusMessage: string;
  statusError: boolean;
  onSave: () => void;
  onDiscard: () => void;
  onLogout: () => void;
}) {
  return (
    <div className="inline-edit-bar" role="region" aria-label="Režim úprav stránky (len pre prihláseného správcu)" data-testid="inline-edit-bar">
      <button
        type="button"
        className={`inline-bar-toggle${editMode ? " is-on" : ""}`}
        onClick={onToggleMode}
        data-testid="button-toggle-inline-edit"
      >
        {editMode ? <Eye size={15} /> : <EyeOff size={15} />}
        <span>{editMode ? "Úpravy zapnuté" : "Zapnúť úpravy"}</span>
      </button>
      {statusMessage && (
        <span className={`inline-bar-status${statusError ? " is-error" : ""}`} role="status">
          {!statusError && <Check size={14} />}
          {statusMessage}
        </span>
      )}
      {dirty && (
        <>
          <span className="inline-bar-dirty">Neuložené zmeny</span>
          <button
            type="button"
            className="inline-bar-discard"
            onClick={onDiscard}
            disabled={saving}
            data-testid="button-inline-discard"
          >
            Zahodiť
          </button>
          <button
            type="button"
            className="inline-bar-save"
            onClick={onSave}
            disabled={saving}
            data-testid="button-inline-save"
          >
            {saving ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />}
            Uložiť zmeny
          </button>
        </>
      )}
      <Link href="/admin" className="inline-bar-admin" data-testid="link-inline-admin">
        <SlidersHorizontal size={14} />
        <span>Chleboteka</span>
      </Link>
      <button
        type="button"
        className="inline-bar-logout"
        onClick={onLogout}
        title="Odhlásiť sa z administrácie"
        aria-label="Odhlásiť sa z administrácie"
        data-testid="button-inline-logout"
      >
        <LogOut size={14} />
        <span>Odhlásiť sa</span>
      </button>
    </div>
  );
}

function InlineEditModal({
  activeEdit,
  csrfToken,
  onClose,
}: {
  activeEdit: ActiveEdit;
  csrfToken: string;
  onClose: () => void;
}) {
  const [textVal, setTextVal] = useState(activeEdit.value);
  const [imageVal, setImageVal] = useState(activeEdit.value);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleUpload = async (file?: File) => {
    if (!file) return;
    setUploadError("");
    setUploading(true);
    try {
      const result = await uploadAdminImage(file, csrfToken, imageVal);
      setImageVal(result.url);
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Nahratie obrázka sa nepodarilo.",
      );
    } finally {
      setUploading(false);
    }
  };

  const apply = (event?: React.FormEvent) => {
    event?.preventDefault();
    if (activeEdit.kind === "text") {
      activeEdit.onApply(textVal);
    } else {
      activeEdit.onApply(imageVal);
    }
    onClose();
  };

  return (
    <div
      className="popup-backdrop inline-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="inline-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={`Upraviť: ${activeEdit.label}`}
        onSubmit={apply}
        data-testid="inline-edit-modal"
      >
        <button
          type="button"
          className="popup-close"
          onClick={onClose}
          aria-label="Zavrieť"
        >
          <X size={18} />
        </button>
        <span className="section-kicker">Priama úprava</span>
        <h3 className="serif">{activeEdit.label}</h3>

        {activeEdit.kind === "text" ? (
          <div className="inline-modal-body">
            {activeEdit.multiline ? (
              <textarea
                className="input-field"
                rows={4}
                value={textVal}
                placeholder={activeEdit.placeholder}
                onChange={(event) => setTextVal(event.target.value)}
                autoFocus
                data-testid="inline-modal-input"
              />
            ) : (
              <input
                className="input-field"
                type="text"
                value={textVal}
                placeholder={activeEdit.placeholder}
                onChange={(event) => setTextVal(event.target.value)}
                autoFocus
                data-testid="inline-modal-input"
              />
            )}
            {activeEdit.defaultValue !== undefined && textVal !== activeEdit.defaultValue && (
              <button
                type="button"
                className="ui-field-reset"
                onClick={() => setTextVal(activeEdit.defaultValue ?? "")}
              >
                <RotateCcw size={12} /> Obnoviť pôvodný text
              </button>
            )}
          </div>
        ) : (
          <div className="inline-modal-body">
            {imageVal ? (
              <div className="inline-modal-preview">
                <img src={imageVal} alt={activeEdit.label} />
              </div>
            ) : (
              <div className="inline-modal-preview is-empty">
                <span>Bez nahratého obrázka</span>
              </div>
            )}
            <div className="image-input-row">
              <input
                className="input-field"
                value={imageVal}
                onChange={(event) => setImageVal(event.target.value)}
                placeholder="URL obrázka"
                data-testid="inline-modal-image-input"
              />
              <label className="upload-button with-label">
                <Upload size={15} />
                <span>{imageVal ? "Zmeniť" : "Nahrať"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    void handleUpload(file);
                  }}
                  aria-label={`Nahrať: ${activeEdit.label}`}
                  data-testid="inline-modal-image-upload"
                />
              </label>
              {imageVal && (
                <button
                  type="button"
                  className="upload-remove-button"
                  title="Odstrániť obrázok"
                  onClick={() => setImageVal("")}
                  data-testid="inline-modal-image-remove"
                >
                  <Trash2 size={16} />
                </button>
              )}
            </div>
            {uploading && <small className="upload-state">Nahrávame…</small>}
            {uploadError && <small className="form-error">{uploadError}</small>}
          </div>
        )}

        <div className="inline-modal-actions">
          <button type="button" className="btn-outline popup-dismiss-btn" onClick={onClose}>
            Zrušiť
          </button>
          <button type="submit" className="btn" disabled={uploading} data-testid="button-inline-apply">
            <Check size={16} /> Použiť
          </button>
        </div>
      </form>
    </div>
  );
}
