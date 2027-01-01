import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { findLinks } from "../lib/links";
import { useStableActions } from "./useStableActions";

const LINK_TYPES = ["text/uri-list", "text/plain"];

/** Text fields handle pasting and dropping themselves. */
function isEditable(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  return element?.tagName === "INPUT" || element?.tagName === "TEXTAREA" || element?.isContentEditable === true;
}

/** An open dialog owns the input until it is closed. */
function isDialogOpen(): boolean {
  return document.querySelector('[aria-modal="true"]') !== null;
}

/**
 * Web only: takes a link that is pasted or dropped anywhere in the window while `enabled`.
 * Returns whether something that could be a link is being dragged over the window.
 */
export function useWebLinkIntake(enabled: boolean, onLinks: (links: string) => void): boolean {
  const [isDragging, setIsDragging] = useState(false);
  const actions = useStableActions({ onLinks });

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;
    // Dragging something that is already on the page (a thumbnail, selected text) is not an import.
    let isOwnDrag = false;

    function takeLinks(event: Event, data: DataTransfer | null) {
      const links = findLinks(data?.getData("text/uri-list") || data?.getData("text/plain") || "").join("\n");
      if (!links) return;
      event.preventDefault();
      actions.onLinks(links);
    }

    function canDrop(event: DragEvent): boolean {
      const types = Array.from(event.dataTransfer?.types ?? []);
      return (
        !isOwnDrag &&
        !types.includes("Files") &&
        LINK_TYPES.some((type) => types.includes(type)) &&
        !isEditable(event.target) &&
        !isDialogOpen()
      );
    }

    const listeners: Record<string, (event: never) => void> = {
      paste(event: ClipboardEvent) {
        if (!isEditable(event.target) && !isDialogOpen()) takeLinks(event, event.clipboardData);
      },
      dragstart() {
        isOwnDrag = true;
      },
      dragend() {
        isOwnDrag = false;
      },
      dragover(event: DragEvent) {
        const accepted = canDrop(event);
        if (accepted) event.preventDefault();
        setIsDragging(accepted);
      },
      dragleave(event: DragEvent) {
        // No related target: the pointer has left the window.
        if (!event.relatedTarget) setIsDragging(false);
      },
      drop(event: DragEvent) {
        setIsDragging(false);
        if (canDrop(event)) takeLinks(event, event.dataTransfer);
      },
    };
    const entries = Object.entries(listeners) as [string, EventListener][];
    entries.forEach(([type, listener]) => document.addEventListener(type, listener));
    return () => {
      entries.forEach(([type, listener]) => document.removeEventListener(type, listener));
      setIsDragging(false);
    };
  }, [enabled, actions]);

  return isDragging;
}
