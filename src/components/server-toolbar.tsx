import { lazy, Suspense, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Import, ListFilter, Plus, RefreshCw, Rows3, X } from "lucide-react";
import { Button } from "@/ui/components/button";
import { Input } from "@/ui/components/input";
import { Dialog, DialogContent, DialogTrigger } from "@/ui/components/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/ui/components/tooltip";
import { useActiveOption } from "@/hooks/use-active-option";
import { NO_FILTERS, filterChips, type FilterChip, type Filters, type Option } from "@/lib/filter";
import { countryName } from "@/lib/countries";
import { cn } from "@/lib/utils";

const FilterMenu = lazy(() => import("@/components/filter-menu").then((module) => ({ default: module.FilterMenu })));

type Props = {
  title: string;
  total: number;
  players: number;
  compact: boolean;
  onCompact: () => void;
  filters: Filters;
  onChange: (filters: Filters) => void;
  maps: Option[];
  versions: Option[];
  /** The DayZ version on this computer, when known. */
  gameVersion: string | null;
  /** Countries in the list by code, A to Z by name. */
  countries: Option[];
  /** Mods in the list, busiest first. */
  mods: Option[];
  /** Servers the filters match, for the Filters menu. */
  shown: number;
  refreshing: boolean;
  onRefresh: () => void;
  /** What refreshing does in this list, for the button's label. */
  refreshLabel: string;
  /** Opens Add server, for finding a server by its address. */
  onImport?: () => void;
  onAddServer: () => void;
};

export function ServerToolbar({
  title,
  total,
  players,
  compact,
  onCompact,
  filters,
  onChange,
  maps,
  versions,
  gameVersion,
  countries,
  mods,
  shown,
  refreshing,
  onRefresh,
  refreshLabel,
  onImport,
  onAddServer,
}: Props) {
  const { t, i18n } = useLingui();
  const set = (patch: Partial<Filters>) => onChange({ ...filters, ...patch });
  const locale = i18n.locale;
  const chips = useMemo(() => filterChips(filters, (code) => countryName(code, locale)), [filters, locale]);
  const reset = () => onChange({ ...NO_FILTERS, search: filters.search });
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const handleRefresh = (event: KeyboardEvent) => {
      if (event.key !== "F5" || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (!refreshing && !document.querySelector('[role="dialog"],[role="alertdialog"]')) onRefresh();
    };
    window.addEventListener("keydown", handleRefresh);
    return () => window.removeEventListener("keydown", handleRefresh);
  }, [refreshing, onRefresh]);

  return (
    <div className="signal-tools">
      <h1 className="font-display max-sm:sr-only">{title}</h1>
      <ServerListStatus
        shown={shown}
        total={total}
        players={players}
        refreshing={refreshing}
        refreshLabel={refreshLabel}
        onRefresh={onRefresh}
      />
      {chips.length > 0 && (
        <ChipStrip
          chips={chips}
          onRemove={(chip) => set(chip.clear)}
          onClear={reset}
          onMore={() => setMenuOpen(true)}
        />
      )}
      {onImport && (
        <Button
          variant="outline"
          size="icon"
          className="shrink-0"
          title={t`Import DZSA favourites`}
          aria-label={t`Import DZSA favourites`}
          onClick={onImport}
        >
          <Import aria-hidden />
        </Button>
      )}
      <SmartSearch filters={filters} onChange={set} maps={maps} versions={versions} mods={mods} />
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" className="signal-control" title={t`Filters`} aria-label={t`Filters`}>
            <ListFilter className="lg:hidden" aria-hidden />
            <span className="max-lg:sr-only">
              <Trans>Filters</Trans>
            </span>
            {chips.length > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground xl:sr-only">
                {chips.length}
              </span>
            )}
          </Button>
        </DialogTrigger>
        <Suspense fallback={null}>
          <DialogContent className="signal-dialog signal-filters" aria-describedby={undefined}>
            <FilterMenu
              filters={filters}
              onApply={(next) => {
                onChange(next);
                setMenuOpen(false);
              }}
              maps={maps}
              versions={versions}
              gameVersion={gameVersion}
              countries={countries}
              mods={mods}
            />
          </DialogContent>
        </Suspense>
      </Dialog>
      <Button variant="outline" className="signal-control" onClick={onAddServer} title={t`Join by IP`}>
        <Plus aria-hidden className="lg:hidden" />
        <span aria-hidden className="max-lg:hidden">
          ＋
        </span>
        <span className="max-lg:sr-only">
          <Trans>Join by IP</Trans>
        </span>
      </Button>
      <Button
        variant="outline"
        className="signal-control"
        aria-pressed={compact}
        onClick={onCompact}
        title={compact ? t`Standard view` : t`Compact view`}
      >
        <Rows3 className="lg:hidden" aria-hidden />
        <span className="max-lg:sr-only">{compact ? t`Standard view` : t`Compact view`}</span>
      </Button>
    </div>
  );
}

/**
 * The filters that are on, on one line. Chips that don't fit fold into a "+N more" chip that opens the Filters
 * menu, so the toolbar never grows a second row. Widths come from an invisible copy of every chip.
 */
function ChipStrip({
  chips,
  onRemove,
  onClear,
  onMore,
}: {
  chips: FilterChip[];
  onRemove: (chip: FilterChip) => void;
  onClear: () => void;
  onMore: () => void;
}) {
  const { t } = useLingui();
  const strip = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLUListElement>(null);
  const [fit, setFit] = useState({ shown: chips.length, clear: true });

  useLayoutEffect(() => {
    const container = strip.current;
    const copies = measure.current;
    if (!container || !copies) return;
    const update = () => {
      if (!container.clientWidth) return;
      const gap = parseFloat(getComputedStyle(copies).columnGap);
      const widths = [...copies.children].map((child) => (child as HTMLElement).offsetWidth + gap);
      const [clearWidth, moreWidth] = widths.splice(-2);
      const room = container.clientWidth + gap;
      const total = (count: number) => widths.slice(0, count).reduce((sum, width) => sum + width, 0);
      const fitting = (reserve: number) => {
        let shown = chips.length;
        while (shown > 0 && total(shown) + (shown < chips.length ? moreWidth : 0) + reserve > room) shown -= 1;
        return shown;
      };
      // Clear all goes first when room is short: chips matter more, and the menu has Reset filters.
      const withClear = fitting(clearWidth);
      const withoutClear = fitting(0);
      const clear =
        withClear === withoutClear &&
        total(withClear) + (withClear < chips.length ? moreWidth : 0) + clearWidth <= room;
      const shown = clear ? withClear : withoutClear;
      setFit((last) => (last.shown === shown && last.clear === clear ? last : { shown, clear }));
    };
    update();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    });
    observer.observe(container);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [chips]);

  const hidden = chips.length - fit.shown;
  return (
    <div ref={strip} className="signal-chips relative flex items-center overflow-hidden py-1">
      <ul aria-label={t`Filters on`} className="flex items-center gap-1.5 whitespace-nowrap">
        {chips.slice(0, fit.shown).map((chip) => (
          <Chip key={chip.key} chip={chip} onRemove={() => onRemove(chip)} />
        ))}
        {hidden > 0 && (
          <li>
            <button
              type="button"
              onClick={onMore}
              aria-label={t`${plural(hidden, { one: "# more filter on, open Filters", other: "# more filters on, open Filters" })}`}
              className="signal-control"
            >
              <MoreLabel hidden={hidden} />
            </button>
          </li>
        )}
        {fit.clear && (
          <li>
            <ClearAll onClick={onClear} />
          </li>
        )}
      </ul>
      {/* Laid out but never seen or reached, only measured. */}
      <ul ref={measure} aria-hidden inert className="invisible absolute top-0 left-0 flex gap-1.5 whitespace-nowrap">
        {chips.map((chip) => (
          <Chip key={chip.key} chip={chip} onRemove={() => {}} />
        ))}
        <li>
          <ClearAll onClick={() => {}} />
        </li>
        <li className="signal-control">
          <MoreLabel hidden={chips.length} />
        </li>
      </ul>
    </div>
  );
}

function MoreLabel({ hidden }: { hidden: number }) {
  return <Trans>+{hidden} more</Trans>;
}

function Chip({ chip, onRemove }: { chip: FilterChip; onRemove: () => void }) {
  const { t, i18n } = useLingui();
  const prefix = chip.prefix && i18n._(chip.prefix);
  const label = typeof chip.label === "string" ? chip.label : i18n._(chip.label);
  return (
    <li className="signal-control">
      {prefix && chip.key !== "map" && <span className="shrink-0 text-muted-foreground">{prefix}</span>}
      <span className="truncate" title={label}>
        {label}
      </span>
      <button
        type="button"
        aria-label={prefix ? t`Remove filter: ${prefix} ${label}` : t`Remove filter: ${label}`}
        onClick={onRemove}
        className="flex size-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-accent hover:text-foreground focus-visible:outline-2"
      >
        <X className="size-3" aria-hidden />
      </button>
    </li>
  );
}

function ClearAll({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="signal-control">
      <Trans>Clear filters</Trans>
    </button>
  );
}

type SuggestionKind = "map" | "mod" | "version";
type Suggestion = { kind: SuggestionKind; label: string; count?: number; patch: Partial<Filters> };

const KIND_LABELS: Record<SuggestionKind, MessageDescriptor> = { map: msg`Map`, mod: msg`Mod`, version: msg`Version` };

const SUGGESTIONS_PER_KIND = { map: 3, mod: 4, version: 2 };

/** Suggestions for what has been typed: maps, mods and versions that can become filters. */
function suggestionsFor(
  term: string,
  filters: Filters,
  maps: Option[],
  versions: Option[],
  mods: Option[],
): Suggestion[] {
  const matching = (options: Option[], limit: number, skip: (value: string) => boolean) =>
    options.filter(({ value }) => !skip(value) && value.toLowerCase().includes(term)).slice(0, limit);
  return [
    ...matching(maps, SUGGESTIONS_PER_KIND.map, (map) => map === filters.map).map((option) => ({
      kind: "map" as const,
      label: option.value,
      count: option.count,
      patch: { map: option.value },
    })),
    ...(filters.mods === "vanilla"
      ? []
      : matching(mods, SUGGESTIONS_PER_KIND.mod, (mod) => filters.requiredMods.includes(mod)).map((option) => ({
          kind: "mod" as const,
          label: option.value,
          count: option.count,
          patch: { requiredMods: [...filters.requiredMods, option.value] },
        }))),
    // Only a number looks like a version; letters would match nothing useful.
    ...(/^\d/.test(term)
      ? matching(versions, SUGGESTIONS_PER_KIND.version, (version) => version === filters.version).map((option) => ({
          kind: "version" as const,
          label: option.value,
          count: option.count,
          patch: { version: option.value },
        }))
      : []),
  ];
}

/**
 * The search box. Typing at least two letters also offers maps, mods and versions; choosing one turns it into a
 * filter, shown as a chip, and clears what was typed. Enter on its own keeps the typed text as a plain search.
 */
function SmartSearch({
  filters,
  onChange,
  maps,
  versions,
  mods,
}: {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  maps: Option[];
  versions: Option[];
  mods: Option[];
}) {
  const { t, i18n } = useLingui();
  const id = useId();
  const [open, setOpen] = useState(false);
  const search = filters.search.trim();
  const term = search.toLowerCase();
  const suggestions = open && term.length >= 2 ? suggestionsFor(term, filters, maps, versions, mods) : [];
  const choose = (index: number) => {
    onChange({ ...suggestions[index].patch, search: "" });
    setOpen(false);
  };
  const { active, setActive, onKeyDown } = useActiveOption(suggestions.length, choose, () => setOpen(false));

  return (
    <div className="signal-search">
      <Input
        type="search"
        role="combobox"
        aria-label={t`Search servers`}
        aria-expanded={suggestions.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        autoComplete="off"
        spellCheck={false}
        placeholder={t`Search servers, maps or mods`}
        value={filters.search}
        onChange={(event) => {
          onChange({ search: event.target.value });
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="signal-field [&::-webkit-search-cancel-button]:hidden"
      />
      {filters.search && (
        <button
          type="button"
          aria-label={t`Clear search`}
          onClick={() => onChange({ search: "" })}
          className="absolute top-1/2 right-1 flex size-6 -translate-y-1/2 items-center justify-center rounded text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2"
        >
          <X className="size-3.5" aria-hidden />
        </button>
      )}
      {suggestions.length > 0 && (
        <div className="absolute inset-x-0 top-full z-50 mt-1 rounded-lg border bg-popover p-1 shadow-lg">
          <ul id={`${id}-list`} role="listbox" aria-label={t`Add a filter`}>
            {suggestions.map((suggestion, index) => (
              <li
                key={`${suggestion.kind}:${suggestion.label}`}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === active}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(index)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "flex h-8 cursor-pointer items-center gap-3 rounded-md px-2 text-[13px]",
                  index === active && "bg-accent",
                )}
              >
                <span className="w-14 shrink-0 text-xs font-medium text-muted-foreground">
                  {i18n._(KIND_LABELS[suggestion.kind])}
                </span>
                <span className={cn("truncate", suggestion.kind === "version" && "data text-xs")}>
                  {suggestion.label}
                </span>
                {suggestion.count !== undefined && (
                  <span className="data ml-auto shrink-0 text-xs text-muted-foreground">
                    <ServerCount servers={suggestion.count} />
                  </span>
                )}
              </li>
            ))}
          </ul>
          <p className="border-t px-2 pt-1.5 pb-1 text-[11px] text-muted-foreground">
            <Trans>Choose one to add it as a filter, or press Enter to search names for “{search}”.</Trans>
          </p>
        </div>
      )}
    </div>
  );
}

function ServerCount({ servers }: { servers: number }) {
  return <Plural value={servers} one="# server" other="# servers" />;
}

/** Keep the full summary available to screen readers even in the narrow toolbar. */
function ServerListStatus({
  shown,
  total,
  players,
  refreshing,
  onRefresh,
  refreshLabel,
}: Pick<Props, "shown" | "total" | "players" | "refreshing" | "onRefresh" | "refreshLabel">) {
  const { i18n, t } = useLingui();
  const shownCount = i18n.number(shown);
  const totalCount = i18n.number(total);
  const count = shown === total ? totalCount : t`${shownCount} of ${totalCount}`;
  const summary = t`${plural(players, { one: "# player", other: "# players" })}`;
  return (
    <div role="status" aria-atomic="true" className="signal-total shrink-0">
      <span className="sr-only">
        {count} · {summary}
      </span>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="group relative flex h-9 items-center rounded-sm hover:text-foreground focus-visible:outline-2"
            aria-label={refreshLabel}
            aria-keyshortcuts="F5"
            aria-disabled={refreshing}
            onClick={() => !refreshing && onRefresh()}
          >
            <span className="data max-lg:sr-only">{count}</span>
            <RefreshCw
              className={cn(
                "size-4 lg:absolute lg:left-full lg:ml-1",
                refreshing
                  ? "animate-spin motion-reduce:animate-none"
                  : "lg:opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
              )}
              aria-hidden
            />
          </button>
        </TooltipTrigger>
        <TooltipContent>
          {refreshLabel} (F5) · {summary}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
