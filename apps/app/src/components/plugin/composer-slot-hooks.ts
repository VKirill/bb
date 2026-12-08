import { useMemo } from "react";
import type { PluginComposerScope } from "@get-bb/plugin-sdk";
import {
  useVkExcludedPluginIds,
  type VkComposerPlace,
} from "@/hooks/queries/vk-excluded-plugins-queries";
import {
  usePluginComposerHost,
  type PluginComposerHost,
} from "./plugin-composer-host";
import {
  resolveComposerActions,
  resolveComposerPopups,
  resolveComposerBanners,
  resolveComposerDraftObservers,
  resolveComposerEditorEffects,
  resolveComposerPlusMenuItems,
  resolveComposerSendMenuItems,
} from "@/lib/plugin-slot-resolvers";
import {
  usePluginSlotKind,
  type PluginComposerCustomizationSlot,
} from "@/lib/plugin-slots";

type ComposerScopeKind = PluginComposerScope["kind"] | null;

type ComposerRegistrations = readonly PluginComposerCustomizationSlot[];

/**
 * VK EXPERIMENTAL: the place of the composer this slot renders in, from the
 * host's explicit place or, failing that, its scope.
 */
export function vkPlaceOf(
  host: PluginComposerHost | null,
): VkComposerPlace | null {
  if (host === null) return null;
  if (host.vkPlace) return host.vkPlace;
  const scope = host.scope;
  switch (scope.kind) {
    case "thread":
    case "queued-message":
      return { threadId: scope.threadId };
    case "new-thread":
      return { projectId: scope.projectId };
    default:
      return null;
  }
}

function useResolvedComposerSlot<T>(
  scopeKind: ComposerScopeKind,
  resolve: (
    registrations: ComposerRegistrations,
    kind: PluginComposerScope["kind"],
  ) => T,
  empty: () => T,
): T {
  const registrations = usePluginSlotKind("composerCustomizations");
  // VK EXPERIMENTAL: plugins the place's session policy leaves out show no
  // composer UI there.
  const excluded = useVkExcludedPluginIds(vkPlaceOf(usePluginComposerHost()));
  return useMemo(() => {
    if (scopeKind === null) return empty();
    const visible =
      excluded.size === 0
        ? registrations
        : registrations.filter((entry) => !excluded.has(entry.pluginId));
    return resolve(visible, scopeKind);
  }, [empty, excluded, registrations, resolve, scopeKind]);
}

const emptyList = () => [];

export function useResolvedComposerActions(scopeKind: ComposerScopeKind) {
  return useResolvedComposerSlot(scopeKind, resolveComposerActions, emptyList);
}

export function useResolvedComposerBanners(scopeKind: ComposerScopeKind) {
  return useResolvedComposerSlot(scopeKind, resolveComposerBanners, emptyList);
}

export function useResolvedComposerContributions(
  scopeKind: PluginComposerScope["kind"],
  mountsScopedContributions: boolean,
) {
  const registrations = usePluginSlotKind("composerCustomizations");
  return useMemo(
    () => ({
      plusMenuItems: resolveComposerPlusMenuItems(registrations, scopeKind),
      popups: resolveComposerPopups(registrations, scopeKind),
      sendMenuItems: mountsScopedContributions
        ? resolveComposerSendMenuItems(registrations, scopeKind)
        : [],
      effects: mountsScopedContributions
        ? resolveComposerEditorEffects(registrations, scopeKind)
        : [],
      observers: mountsScopedContributions
        ? resolveComposerDraftObservers(registrations, scopeKind)
        : [],
    }),
    [mountsScopedContributions, registrations, scopeKind],
  );
}
