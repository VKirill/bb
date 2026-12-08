import {
  Fragment,
  useEffect,
  useRef,
  type ReactNode,
  type RefObject,
} from "react";
import type { SystemExecutionOptionsModelLoadError } from "@bb/server-contract";
import {
  DEFAULT_SERVICE_TIER,
  type ProviderOptionDescriptor,
  type ReasoningLevel,
  type ServiceTier,
} from "@bb/domain";
import { Icon, type IconName } from "@bb/shared-ui/icon";
import { COARSE_POINTER_ICON_SIZE_SHRINK_CLASS } from "@bb/shared-ui/coarse-pointer-sizing";
import { Popover, PopoverAnchor, PopoverContent } from "@bb/shared-ui/popover";
import { Switch } from "@bb/shared-ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@bb/shared-ui/toggle-group";
import { LIST_HOVER_TRANSITION } from "@bb/shared-ui/motion";
import {
  MENU_ITEM_LAST_HOVERED_CLASS,
  MenuHoverProvider,
  useMenuItemHover,
} from "@bb/shared-ui/menu-item-hover";
import { cn } from "@bb/shared-ui/lib/utils";
import type {
  SessionOptionChoice,
  SessionOptionMenuSection,
} from "./SessionOptionsMenu";
import { useIsCompactViewport } from "@bb/shared-ui/hooks/use-compact-viewport";
import {
  stripModelBrandPrefix,
  type ProviderPickerOption,
} from "./model-brand-prefix";
import type { PickerOption } from "@bb/shared-ui/option-picker";
import { PickerLoadingRows } from "./PickerLoadingRows";
import { Skeleton } from "@bb/shared-ui/skeleton";
import type { ModelPickerOption } from "./model-picker-option";
import {
  MODEL_PICKER_MENU_WIDTH_CLASS_NAME,
  splitModelLabelTag,
} from "./model-picker-menu";
import {
  formatModelLoadErrorTitle,
  ModelLoadErrorMessage,
} from "./model-load-error-message";
import type { ModelNavRow, MoreModelsOpenedBy } from "./ModelReasoningPicker";
import { isNonImeKey } from "@bb/shared-ui/lib/ime-keyboard";
import type { VkFavoriteCopy } from "./vk-favorite-models";
import { vkModelLeafLabel } from "./vk-model-groups";

const MENU_ROW_FOCUS_VISIBLE_CLASS =
  "focus-visible:bg-state-hover focus-visible:text-foreground";

const REASONING_PLACEHOLDER_KEYS = ["low", "medium", "high"] as const;

/** VK EXPERIMENTAL: favorite models and accordion groups. */
export interface VkModelMenuProps {
  favoritesEnabled: boolean;
  favoriteCopy: VkFavoriteCopy;
  isFavorite: (model: string) => boolean;
  onToggleFavorite: (model: string) => void;
  onToggleGroup: (groupId: string) => void;
  hideModelLabel: boolean;
}

// VK EXPERIMENTAL: a fixed list height, about six models, then scroll.
const MODEL_PICKER_LIST_HEIGHT_CLASS_NAME = "h-52 shrink-0";

export interface ModelReasoningMenuProps {
  listRef: RefObject<HTMLDivElement | null>;
  providerId: string;
  provider: ProviderPickerOption | undefined;
  providerLabel: string;
  listboxId: string | undefined;
  optionId: (index: number) => string;
  modelIsLoading: boolean;
  isShowingModelError: boolean;
  hasModelOptions: boolean;
  modelLoadError: SystemExecutionOptionsModelLoadError | null;
  modelLoadFailed: boolean;
  navRows: readonly ModelNavRow[];
  highlightedIndex: number;
  isSearching: boolean;
  showMoreModels: boolean;
  onToggleMoreModels: () => void;
  moreModelOptions: readonly ModelPickerOption[];
  moreModelsOpenedBy: MoreModelsOpenedBy | null;
  onMoreModelsOpenedByChange: (openedBy: MoreModelsOpenedBy | null) => void;
  isPreviewing: boolean;
  modelValue: string;
  selectionBlocked: boolean;
  onModelSelect: (model: string) => void;
  showReasoningSection: boolean;
  showReasoningPlaceholder: boolean;
  reasoningValue: ReasoningLevel | "";
  reasoningOptions: readonly PickerOption<ReasoningLevel>[];
  onReasoningSelect: (level: ReasoningLevel) => void;
  serviceTierOptions: readonly ProviderOptionDescriptor[];
  serviceTierValue: ServiceTier | undefined;
  onServiceTierChange: (value: ServiceTier) => void;
  agentSections: readonly SessionOptionMenuSection[];
  onAgentOptionChange: (optionId: string, value: SessionOptionChoice) => void;
  onStartHandoff: (() => void) | null;
  vk?: VkModelMenuProps;
}

export function ModelReasoningMenu({
  listRef,
  providerId,
  provider,
  providerLabel,
  listboxId,
  optionId,
  modelIsLoading,
  isShowingModelError,
  hasModelOptions,
  modelLoadError,
  modelLoadFailed,
  navRows,
  highlightedIndex,
  isSearching,
  showMoreModels,
  onToggleMoreModels,
  moreModelOptions,
  moreModelsOpenedBy,
  onMoreModelsOpenedByChange,
  isPreviewing,
  modelValue,
  selectionBlocked,
  onModelSelect,
  showReasoningSection,
  showReasoningPlaceholder,
  reasoningValue,
  reasoningOptions,
  onReasoningSelect,
  serviceTierOptions,
  serviceTierValue,
  onServiceTierChange,
  agentSections,
  onAgentOptionChange,
  onStartHandoff,
  vk,
}: ModelReasoningMenuProps) {
  const brandPrefix = provider?.brandPrefix;
  const singleServiceTier =
    serviceTierOptions.length === 1 ? serviceTierOptions[0] : undefined;
  const singleServiceTierText = singleServiceTier
    ? `${singleServiceTier.label} mode`
    : "";
  const selectedServiceTier = serviceTierOptions.some(
    (option) => option.id === serviceTierValue,
  )
    ? serviceTierValue
    : DEFAULT_SERVICE_TIER;

  return (
    <MenuHoverProvider>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div
          ref={listRef}
          key={providerId || "no-provider"}
          role={listboxId ? "listbox" : undefined}
          id={listboxId}
          aria-label={listboxId ? "Models" : undefined}
          className={cn(
            "min-h-0 overflow-y-auto overscroll-contain px-1 pb-1 pt-0",
            MODEL_PICKER_LIST_HEIGHT_CLASS_NAME,
          )}
        >
          {isShowingModelError || vk?.hideModelLabel ? null : (
            <MenuSectionLabel>Model</MenuSectionLabel>
          )}
          {modelIsLoading ? (
            <PickerLoadingRows
              label="Loading models"
              rowDataAttribute="data-model-loading-row"
            />
          ) : hasModelOptions ? (
            <>
              {navRows.map((row, index) => {
                const active = highlightedIndex === index;
                const domId = optionId(index);
                if (row.kind === "more-submenu") {
                  return (
                    <MoreModelsSubmenu
                      key="more-submenu"
                      id={domId}
                      isActive={active}
                      openedBy={moreModelsOpenedBy}
                      onOpenedByChange={onMoreModelsOpenedByChange}
                      activeBrandPrefix={brandPrefix}
                      isPreviewing={isPreviewing}
                      modelValue={modelValue}
                      options={moreModelOptions}
                      onSelect={onModelSelect}
                      vk={vk}
                    />
                  );
                }
                if (row.kind === "section") {
                  return (
                    <MenuSectionLabel key={`section-${row.id}`}>
                      {row.id === "favorites"
                        ? vk?.favoriteCopy.favorites
                        : vk?.favoriteCopy.all}
                    </MenuSectionLabel>
                  );
                }
                if (row.kind === "group") {
                  return (
                    <ProviderGroupRow
                      key={`group-${row.id}`}
                      id={domId}
                      label={row.label}
                      count={row.count}
                      expanded={row.expanded}
                      depth={row.depth}
                      isActive={active}
                      onToggle={() => vk?.onToggleGroup(row.id)}
                    />
                  );
                }
                if (row.kind === "more-toggle") {
                  return (
                    <MoreModelsToggleRow
                      key="more-toggle"
                      id={domId}
                      isActive={active}
                      expanded={showMoreModels}
                      onToggle={onToggleMoreModels}
                    />
                  );
                }
                const option = row.option;
                const strippedLabel = stripModelBrandPrefix(
                  option.label,
                  brandPrefix,
                );
                return (
                  <MenuRowButton
                    key={`${row.list ?? "all"}:${option.value}`}
                    id={domId}
                    role={listboxId ? "option" : undefined}
                    isActive={active}
                    inset={row.inset}
                    deepInset={(row.depth ?? 0) > 1}
                    label={
                      row.inset
                        ? vkModelLeafLabel(strippedLabel, row.depth ?? 1)
                        : strippedLabel
                    }
                    qualifier={option.routeProviderId}
                    selected={!isPreviewing && option.value === modelValue}
                    disabled={selectionBlocked || option.disabled === true}
                    disabledReason={option.disabledReason}
                    {...vkFavoriteRowProps(vk, option.value)}
                    onClick={() => onModelSelect(option.value)}
                  />
                );
              })}
              {isSearching && navRows.length === 0 ? (
                <div
                  className={cn(
                    "px-2 text-xs text-muted-foreground",
                    "py-[0.3125rem] max-md:pointer-coarse:py-2",
                  )}
                >
                  No models match your search
                </div>
              ) : null}
            </>
          ) : (
            <div
              className={cn(
                "px-2 text-xs leading-relaxed text-muted-foreground",
                "pb-2 pt-1.5 max-md:pointer-coarse:pb-3 max-md:pointer-coarse:pt-2",
              )}
              title={
                modelLoadError
                  ? formatModelLoadErrorTitle({
                      error: modelLoadError,
                      providerLabel,
                    })
                  : undefined
              }
            >
              {modelLoadError ? (
                <ModelLoadErrorMessage
                  error={modelLoadError}
                  providerLabel={providerLabel}
                  {...(provider?.installUrl === undefined
                    ? {}
                    : { installUrl: provider.installUrl })}
                />
              ) : modelLoadFailed ? (
                "Could not load models."
              ) : (
                "No models available"
              )}
            </div>
          )}
        </div>

        {showReasoningSection ? (
          <>
            <div className="shrink-0 border-t border-border" />
            <div className="shrink-0 px-2 py-2.5">
              <MenuSectionLabel className="mb-2 px-1 py-0">
                Reasoning
              </MenuSectionLabel>
              <ToggleGroup
                type="single"
                aria-label="Reasoning"
                value={reasoningValue}
                onValueChange={(value) => {
                  const option = reasoningOptions.find(
                    (candidate) => candidate.value === value,
                  );
                  if (option) onReasoningSelect(option.value);
                }}
                disabled={selectionBlocked}
                className="flex gap-1"
              >
                {reasoningOptions.map((option) => (
                  <ToggleGroupItem
                    key={option.value}
                    value={option.value}
                    aria-label={option.label}
                    className={cn(
                      "h-6 min-w-0 flex-auto shrink-0 whitespace-nowrap rounded-sm px-1 text-xs font-normal shadow-none hover:bg-state-hover hover:text-foreground data-[state=on]:bg-state-active data-[state=on]:text-foreground data-[state=on]:hover:bg-state-active",
                      "max-md:pointer-coarse:h-9 max-md:pointer-coarse:text-sm",
                      LIST_HOVER_TRANSITION,
                    )}
                  >
                    {option.label === "Medium" ||
                    option.label === "Extra High" ? (
                      <>
                        <span className="max-[360px]:hidden">
                          {option.label}
                        </span>
                        <span className="hidden max-[360px]:inline">
                          {option.label === "Medium" ? "Med" : "XHigh"}
                        </span>
                      </>
                    ) : (
                      option.label
                    )}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </>
        ) : showReasoningPlaceholder ? (
          <>
            <div className="shrink-0 border-t border-border" />
            <div
              role="status"
              aria-label="Loading reasoning levels"
              className="shrink-0 px-2 py-2.5"
            >
              <MenuSectionLabel className="mb-2 px-1 py-0">
                Reasoning
              </MenuSectionLabel>
              <div aria-hidden className="flex gap-1">
                {REASONING_PLACEHOLDER_KEYS.map((key) => (
                  <Skeleton
                    key={key}
                    data-reasoning-loading-placeholder="menu"
                    className="h-6 min-w-0 flex-auto rounded-sm max-md:pointer-coarse:h-9"
                  />
                ))}
              </div>
            </div>
          </>
        ) : null}

        {singleServiceTier ? (
          <>
            <div className="shrink-0 border-t border-border" />
            <div className="shrink-0 p-1">
              <div
                className="flex items-center justify-between gap-3 rounded-sm px-2 py-[0.3125rem] text-xs"
                title={singleServiceTier.description}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Icon
                    name={singleServiceTier.icon ?? "Zap"}
                    className="size-4 fill-current text-muted-foreground"
                  />
                  <span>{singleServiceTierText}</span>
                </span>
                <Switch
                  checked={selectedServiceTier === singleServiceTier.id}
                  onCheckedChange={(enabled) =>
                    onServiceTierChange(
                      enabled ? singleServiceTier.id : DEFAULT_SERVICE_TIER,
                    )
                  }
                  aria-label={singleServiceTierText}
                  className={cn(LIST_HOVER_TRANSITION, "[&>span]:size-3.5")}
                />
              </div>
            </div>
          </>
        ) : serviceTierOptions.length > 1 ? (
          <>
            <div className="shrink-0 border-t border-border" />
            <div className="shrink-0 px-2 py-2.5">
              <MenuSectionLabel className="mb-2 px-1 py-0">
                Speed
              </MenuSectionLabel>
              <ToggleGroup
                type="single"
                aria-label="Speed"
                value={selectedServiceTier}
                onValueChange={(value) => {
                  if (
                    value === DEFAULT_SERVICE_TIER ||
                    serviceTierOptions.some((option) => option.id === value)
                  ) {
                    onServiceTierChange(value);
                  }
                }}
                className="flex flex-wrap gap-1"
              >
                {[
                  { id: DEFAULT_SERVICE_TIER, label: "Default" },
                  ...serviceTierOptions,
                ].map((option: ProviderOptionDescriptor) => (
                  <ToggleGroupItem
                    key={option.id}
                    value={option.id}
                    title={option.description}
                    className={cn(
                      "h-6 min-w-0 flex-auto shrink-0 whitespace-nowrap rounded-sm px-1 text-xs font-normal shadow-none hover:bg-state-hover hover:text-foreground data-[state=on]:bg-state-active data-[state=on]:text-foreground data-[state=on]:hover:bg-state-active",
                      "max-md:pointer-coarse:h-9 max-md:pointer-coarse:text-sm",
                      LIST_HOVER_TRANSITION,
                    )}
                  >
                    {option.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
          </>
        ) : null}

        {agentSections.map((section) => {
          const note = section.appliesOnNextTurn ? (
            <span className="ml-1.5 font-normal text-subtle-foreground">
              from the next turn
            </span>
          ) : null;
          const on = section.items.find((item) => item.value === true);
          if (on !== undefined) {
            return (
              <Fragment key={section.id}>
                <div className="shrink-0 border-t border-border" />
                <div className="shrink-0 p-1">
                  <div
                    className="flex items-center justify-between gap-3 rounded-sm px-2 py-[0.3125rem] text-xs"
                    title={section.description ?? undefined}
                  >
                    <span className="min-w-0 truncate">
                      {section.label}
                      {note}
                    </span>
                    <Switch
                      checked={on.selected}
                      onCheckedChange={(enabled) =>
                        onAgentOptionChange(section.id, enabled)
                      }
                      aria-label={section.label}
                      className={cn(LIST_HOVER_TRANSITION, "[&>span]:size-3.5")}
                    />
                  </div>
                </div>
              </Fragment>
            );
          }
          return (
            <Fragment key={section.id}>
              <div className="shrink-0 border-t border-border" />
              <div className="shrink-0 px-2 py-2.5">
                <MenuSectionLabel className="mb-2 px-1 py-0">
                  {section.label}
                  {note}
                </MenuSectionLabel>
                <ToggleGroup
                  type="single"
                  aria-label={section.label}
                  value={section.items.find((item) => item.selected)?.key ?? ""}
                  onValueChange={(key) => {
                    const item = section.items.find(
                      (candidate) => candidate.key === key,
                    );
                    if (item !== undefined) {
                      onAgentOptionChange(section.id, item.value);
                    }
                  }}
                  className="flex flex-wrap gap-1"
                >
                  {section.items.map((item) => (
                    <ToggleGroupItem
                      key={item.key}
                      value={item.key}
                      title={item.description ?? undefined}
                      className={cn(
                        "h-6 min-w-0 flex-auto shrink-0 whitespace-nowrap rounded-sm px-1 text-xs font-normal shadow-none hover:bg-state-hover hover:text-foreground data-[state=on]:bg-state-active data-[state=on]:text-foreground data-[state=on]:hover:bg-state-active",
                        "max-md:pointer-coarse:h-9 max-md:pointer-coarse:text-sm",
                        LIST_HOVER_TRANSITION,
                      )}
                    >
                      {item.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
            </Fragment>
          );
        })}

        {onStartHandoff ? (
          <>
            <div className="shrink-0 border-t border-border" />
            <div className="shrink-0 p-1">
              <MenuActionButton
                label="Hand off to new thread"
                iconName="MessageSquarePlus"
                onClick={onStartHandoff}
              />
            </div>
          </>
        ) : null}
      </div>
    </MenuHoverProvider>
  );
}

function MenuSectionLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "sticky top-0 z-10 bg-background px-2 text-xs font-medium text-muted-foreground",
        "pb-[0.3125rem] pt-2 max-md:pointer-coarse:pb-1.5",
        className,
      )}
    >
      {children}
    </div>
  );
}

function ProviderGroupRow({
  label,
  count,
  expanded,
  onToggle,
  isActive,
  id,
  depth = 0,
}: {
  label: string;
  count: number;
  expanded: boolean;
  onToggle: () => void;
  isActive?: boolean;
  id?: string;
  depth?: number;
}) {
  const { hoverProps } = useMenuItemHover();
  const isCompactViewport = useIsCompactViewport();
  return (
    <button
      type="button"
      id={id}
      onClick={onToggle}
      aria-expanded={expanded}
      className={cn(
        "relative mt-0.5 flex w-full cursor-default select-none items-center gap-2 rounded-sm px-2 text-xs outline-none hover:bg-state-hover hover:text-foreground",
        LIST_HOVER_TRANSITION,
        MENU_ITEM_LAST_HOVERED_CLASS,
        isActive && "bg-state-active",
        isCompactViewport ? "py-2" : "py-1.5",
        depth > 0 && "mt-0 pl-7",
      )}
      {...hoverProps}
    >
      <Icon
        name="ChevronRight"
        className={cn(
          "size-3.5 shrink-0 text-muted-foreground transition-transform duration-150",
          expanded && "rotate-90 text-foreground",
        )}
      />
      <span
        className={cn(
          "min-w-0 flex-1 truncate text-left",
          depth === 0 && "font-medium",
        )}
      >
        {label}
      </span>
      <span className="shrink-0 tabular-nums text-muted-foreground">
        {count}
      </span>
    </button>
  );
}

export function vkFavoriteRowProps(
  vk: VkModelMenuProps | undefined,
  model: string,
) {
  if (!vk?.favoritesEnabled) return {};
  return {
    favorite: vk.isFavorite(model),
    favoriteAddLabel: vk.favoriteCopy.add,
    favoriteRemoveLabel: vk.favoriteCopy.remove,
    onToggleFavorite: () => vk.onToggleFavorite(model),
  };
}

function MoreModelsToggleRow({
  expanded,
  onToggle,
  isActive,
  id,
}: {
  expanded: boolean;
  onToggle: () => void;
  isActive?: boolean;
  id?: string;
}) {
  const { hoverProps } = useMenuItemHover();
  return (
    <button
      type="button"
      id={id}
      onClick={onToggle}
      aria-expanded={expanded}
      className={cn(
        "relative flex w-full cursor-default select-none items-center gap-1 rounded-sm px-2 text-xs text-muted-foreground outline-none hover:bg-state-hover hover:text-foreground",
        LIST_HOVER_TRANSITION,
        MENU_ITEM_LAST_HOVERED_CLASS,
        MENU_ROW_FOCUS_VISIBLE_CLASS,
        isActive && "bg-state-active",
        "py-[0.3125rem] max-md:pointer-coarse:py-2",
      )}
      {...hoverProps}
    >
      <span>{expanded ? "Fewer models" : "More models"}</span>
      <Icon
        name={expanded ? "ChevronUp" : "ChevronDown"}
        className="size-3.5 shrink-0"
      />
    </button>
  );
}

function MoreModelsSubmenu({
  id,
  isActive,
  openedBy,
  onOpenedByChange,
  activeBrandPrefix,
  isPreviewing,
  modelValue,
  options,
  onSelect,
  vk,
}: {
  id: string;
  isActive: boolean;
  openedBy: MoreModelsOpenedBy | null;
  onOpenedByChange: (openedBy: MoreModelsOpenedBy | null) => void;
  activeBrandPrefix: string | undefined;
  isPreviewing: boolean;
  modelValue: string;
  options: readonly ModelPickerOption[];
  onSelect: (value: string) => void;
  vk?: VkModelMenuProps;
}) {
  const { isLastHovered, hoverProps } = useMenuItemHover();
  const contentRef = useRef<HTMLDivElement | null>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const open = openedBy !== null;

  useEffect(() => {
    if (openedBy === "hover" && !isLastHovered) {
      onOpenedByChange(null);
    }
  }, [openedBy, isLastHovered, onOpenedByChange]);

  useEffect(() => {
    if (!open) return;
    const focused = document.activeElement;
    returnFocusRef.current = focused instanceof HTMLElement ? focused : null;
  }, [open]);

  useEffect(() => {
    if (openedBy !== "activation") return;
    const timer = window.setTimeout(() => {
      contentRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [openedBy]);

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next) onOpenedByChange(null);
      }}
    >
      <PopoverAnchor asChild>
        <button
          type="button"
          id={id}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => onOpenedByChange("activation")}
          onPointerEnter={(event) => {
            hoverProps.onPointerEnter(event);
            onOpenedByChange("hover");
          }}
          onKeyDown={(event) => {
            hoverProps.onKeyDown(event);

            if (
              isNonImeKey(event, "Enter") ||
              event.key === " " ||
              event.key === "Spacebar" ||
              event.key === "ArrowRight"
            ) {
              event.preventDefault();
              onOpenedByChange("activation");
              return;
            }

            if (isNonImeKey(event, "Escape") || event.key === "ArrowLeft") {
              event.preventDefault();
              onOpenedByChange(null);
            }
          }}
          className={cn(
            "relative flex w-full cursor-default select-none items-center gap-1 rounded-sm px-2 py-[0.3125rem] text-xs text-muted-foreground outline-none hover:bg-state-hover hover:text-foreground",
            LIST_HOVER_TRANSITION,
            MENU_ITEM_LAST_HOVERED_CLASS,
            MENU_ROW_FOCUS_VISIBLE_CLASS,
            isActive && "bg-state-active",
          )}
          data-last-hovered={hoverProps["data-last-hovered"]}
        >
          <span>More models</span>
          <Icon name="ChevronRight" className="size-3.5 shrink-0" />
        </button>
      </PopoverAnchor>
      <PopoverContent
        ref={contentRef}
        side="right"
        align="start"
        sideOffset={6}
        className={cn(
          "max-h-[min(20rem,var(--radix-popover-content-available-height),calc(100dvh-0.5rem))] overflow-y-auto overscroll-contain p-1 data-[state=closed]:animate-none",
          MODEL_PICKER_MENU_WIDTH_CLASS_NAME,
        )}
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = returnFocusRef.current;
          const focused = document.activeElement;
          if (
            target?.isConnected &&
            (focused === null ||
              focused === document.body ||
              focused.contains(target))
          ) {
            target.focus();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowRight") {
            event.preventDefault();
            event.stopPropagation();
            return;
          }

          if (isNonImeKey(event, "Escape") || event.key === "ArrowLeft") {
            event.preventDefault();
            event.stopPropagation();
            onOpenedByChange(null);
            return;
          }
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          // VK EXPERIMENTAL: skip the favorite star (tabIndex -1) beside each row.
          const items = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              'button:not([tabindex="-1"])',
            ),
          );
          if (items.length === 0) return;
          event.preventDefault();
          const index = items.findIndex(
            (item) => item === document.activeElement,
          );
          const step = event.key === "ArrowDown" ? 1 : -1;
          const next =
            index < 0
              ? step > 0
                ? 0
                : items.length - 1
              : (index + step + items.length) % items.length;
          items[next]?.focus();
        }}
      >
        <MenuHoverProvider>
          {options.map((option) => (
            <MenuRowButton
              key={option.value}
              label={stripModelBrandPrefix(option.label, activeBrandPrefix)}
              qualifier={option.routeProviderId}
              selected={!isPreviewing && option.value === modelValue}
              {...vkFavoriteRowProps(vk, option.value)}
              onClick={() => onSelect(option.value)}
            />
          ))}
        </MenuHoverProvider>
      </PopoverContent>
    </Popover>
  );
}

function MenuRowButton({
  label,
  qualifier,
  selected,
  disabled = false,
  disabledReason,
  onClick,
  isActive,
  id,
  role,
  favorite = false,
  favoriteAddLabel,
  favoriteRemoveLabel,
  onToggleFavorite,
  inset = false,
  deepInset = false,
}: {
  label: string;
  qualifier?: string;
  selected: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onClick: () => void;
  isActive?: boolean;
  id?: string;
  role?: React.AriaRole;
  favorite?: boolean;
  favoriteAddLabel?: string;
  favoriteRemoveLabel?: string;
  onToggleFavorite?: () => void;
  inset?: boolean;
  /** VK EXPERIMENTAL: a model inside a subgroup. */
  deepInset?: boolean;
}) {
  const { hoverProps } = useMenuItemHover();
  const { base, tag } = splitModelLabelTag(label);
  const rowClassName = cn(
    "relative flex w-full cursor-default select-none items-center justify-between gap-1 rounded-sm px-2 text-xs outline-none hover:bg-state-hover hover:text-foreground",
    LIST_HOVER_TRANSITION,
    MENU_ITEM_LAST_HOVERED_CLASS,
    isActive && "bg-state-active",
    disabled && "cursor-not-allowed opacity-60",
    // Upstream MENU_ROW_FOCUS_VISIBLE_CLASS, moved to the wrapper: the inner button holds focus.
    "has-[button:focus-visible]:bg-state-hover has-[button:focus-visible]:text-foreground",
    "py-[0.3125rem] max-md:pointer-coarse:py-2",
    inset && (deepInset ? "pl-12" : "pl-7"),
  );
  return (
    <div
      className={rowClassName}
      data-last-hovered={hoverProps["data-last-hovered"]}
    >
      <button
        type="button"
        id={id}
        role={role}
        disabled={disabled}
        aria-selected={role === "option" ? Boolean(isActive) : undefined}
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left outline-none"
        {...hoverProps}
      >
        <span
          className="truncate"
          title={
            disabledReason ?? (qualifier ? `${label} · ${qualifier}` : label)
          }
        >
          {base}
          {tag ? (
            <span className="ml-1.5 text-subtle-foreground">{tag}</span>
          ) : null}
          {qualifier ? (
            <span className="ml-1.5 text-subtle-foreground">{qualifier}</span>
          ) : null}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          <Icon
            name="Check"
            className={cn(
              COARSE_POINTER_ICON_SIZE_SHRINK_CLASS,
              "text-subtle-foreground",
              selected ? "opacity-100" : "opacity-0",
            )}
          />
        </span>
      </button>
      {onToggleFavorite ? (
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={favorite ? favoriteRemoveLabel : favoriteAddLabel}
          aria-pressed={favorite}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggleFavorite();
          }}
          className={cn(
            "shrink-0 rounded-sm p-0.5 text-muted-foreground outline-none hover:text-foreground",
            favorite && "text-foreground",
          )}
        >
          <Icon
            name="Star"
            className={cn(
              COARSE_POINTER_ICON_SIZE_SHRINK_CLASS,
              favorite && "fill-current",
            )}
          />
        </button>
      ) : null}
    </div>
  );
}

function MenuActionButton({
  label,
  iconName,
  onClick,
}: {
  label: string;
  iconName: IconName;
  onClick: () => void;
}) {
  const { hoverProps } = useMenuItemHover();
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "relative flex w-full cursor-default select-none items-center gap-2 rounded-sm px-2 text-xs outline-none hover:bg-state-hover hover:text-foreground",
        LIST_HOVER_TRANSITION,
        MENU_ITEM_LAST_HOVERED_CLASS,
        MENU_ROW_FOCUS_VISIBLE_CLASS,
        "py-[0.3125rem] max-md:pointer-coarse:py-2",
      )}
      {...hoverProps}
    >
      <Icon name={iconName} className="size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}
