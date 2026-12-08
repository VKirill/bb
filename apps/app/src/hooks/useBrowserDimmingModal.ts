import { useSyncExternalStore } from "react";
import {
  useBrowserDimmingModal,
  useBrowserDimmingModal as useBrowserDimmingOverlay,
  useIsBrowserDimmingModalOpen as useSharedIsBrowserDimmingModalOpen,
} from "@bb/shared-ui/hooks/use-browser-dimming-modal";

export { useBrowserDimmingModal, useBrowserDimmingOverlay };

const overlaySelector = [
  '[role="dialog"][data-state="open"]',
  '[role="alertdialog"][data-state="open"]',
  '[data-bb-browser-dimming="true"]',
].join(", ");

function overlayOpen(): boolean {
  return (
    typeof document !== "undefined" &&
    document.querySelector(overlaySelector) !== null
  );
}

function subscribeOverlays(notify: () => void): () => void {
  if (typeof document === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["role", "data-state", "data-bb-browser-dimming"],
  });
  return () => observer.disconnect();
}

export function useIsBrowserDimmingModalOpen(): boolean {
  const sharedOpen = useSharedIsBrowserDimmingModalOpen();
  const external = useSyncExternalStore(
    subscribeOverlays,
    overlayOpen,
    () => false,
  );
  return sharedOpen || external;
}
