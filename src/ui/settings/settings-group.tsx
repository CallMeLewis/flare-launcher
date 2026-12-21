import { createContext, useContext, useId, type ReactNode } from "react";
import { Label } from "../components/label";

export const SettingsSearch = createContext({ query: "", category: "" });

function normalise(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function matchesSetting(query: string, terms: string[]) {
  const text = normalise(terms.join(" "));
  return normalise(query)
    .trim()
    .split(/\s+/)
    .every((word) => text.includes(word));
}

/** Match the displayed labels and explicit keywords, never user-entered values. */
export function SettingMatch({ terms, children }: { terms: string[]; children: ReactNode }) {
  const { query, category } = useContext(SettingsSearch);
  if (!query) return children;
  return matchesSetting(query, [category, ...terms]) ? <div className="signal-match">{children}</div> : null;
}

/** A section's title and what it covers, at the top of a settings page. */
export function SectionHeading({ title, description }: { title: string; description: string }) {
  return (
    <div>
      <h3 className="text-[15px] font-semibold">{title}</h3>
      <p className="mt-0.5 text-[13px] text-muted-foreground">{description}</p>
    </div>
  );
}

/** Keep a group label for search even when the pane already names it. */
export function SettingsGroup({
  title,
  children,
  showTitle = false,
}: {
  title: string;
  showTitle?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const search = useContext(SettingsSearch);
  return (
    <section aria-labelledby={id} className="signal-group">
      <h4 id={id} className={showTitle ? "signal-group-title" : "sr-only"}>
        {title}
      </h4>
      <SettingsSearch.Provider value={{ ...search, category: search.category + " " + title }}>
        <div className="flex flex-col">{children}</div>
      </SettingsSearch.Provider>
    </section>
  );
}

/**
 * One setting: what it is and what it does on the left, its control on the right. The control is passed in, so it
 * points `aria-describedby` at `<id>-description` itself; a group of buttons uses `<id>-label` as its name.
 */
export function SettingRow({
  id,
  label,
  description,
  keywords = [],
  children,
}: {
  id: string;
  label: string;
  description: ReactNode;
  keywords?: string[];
  children: ReactNode;
}) {
  return (
    <SettingMatch terms={[label, typeof description === "string" ? description : "", ...keywords]}>
      <div className="signal-setting flex items-center justify-between gap-6 border-b">
        <div className="min-w-0">
          <Label id={`${id}-label`} htmlFor={id} className="font-medium">
            {label}
          </Label>
          <p id={`${id}-description`} className="text-muted-foreground">
            {description}
          </p>
        </div>
        {children}
      </div>
    </SettingMatch>
  );
}

/** A setting that is only shown, such as a version: its name and description on the left, its value on the right. */
export function InfoRow({ label, description, value }: { label: string; description: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-6 px-4 py-3.5">
      <div className="min-w-0">
        <p className="text-[13px] leading-none font-medium">{label}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      <span className="data selectable shrink-0 text-xs text-muted-foreground">{value}</span>
    </div>
  );
}
