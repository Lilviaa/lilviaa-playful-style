import { useCallback, useEffect, useState } from "react";
import {
  FREEBIES_SELECTION_STORAGE_KEY,
  FREEBIES_SELECTION_UPDATED_EVENT,
  clearStoredFreebieSelection,
  readStoredFreebieSelection,
  writeStoredFreebieSelection,
} from "./freebies-selection-storage";
import type { FreebieSelectedGift } from "./freebies-types";

export function useFreebieSelection() {
  const [selectedGift, setSelectedGift] = useState<FreebieSelectedGift | null>(() =>
    readStoredFreebieSelection(),
  );

  useEffect(() => {
    if (typeof window === "undefined") return;

    const handleSync = (event: Event) => {
      const custom = event as CustomEvent<FreebieSelectedGift | null>;
      setSelectedGift(custom.detail ?? readStoredFreebieSelection());
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key === FREEBIES_SELECTION_STORAGE_KEY) {
        setSelectedGift(readStoredFreebieSelection());
      }
    };

    window.addEventListener(FREEBIES_SELECTION_UPDATED_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(FREEBIES_SELECTION_UPDATED_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const selectGift = useCallback((gift: FreebieSelectedGift) => {
    setSelectedGift(gift);
    writeStoredFreebieSelection(gift);
  }, []);

  const removeGift = useCallback(() => {
    setSelectedGift(null);
    clearStoredFreebieSelection();
  }, []);

  return {
    selectedGift,
    selectGift,
    replaceGift: selectGift,
    removeGift,
    clearGift: removeGift,
  };
}
