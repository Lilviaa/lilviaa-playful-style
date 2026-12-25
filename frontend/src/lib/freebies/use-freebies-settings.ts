import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  FREEBIES_SETTINGS_UPDATED_EVENT,
  IS_FREEBIES_MOCK_ENABLED,
  freebiesService,
} from "./freebies-service";
import type { FreebiesSettings, SaveFreebiesSettingsInput } from "./freebies-types";

export const FREEBIES_SETTINGS_QUERY_KEY = ["freebies-settings"] as const;
export const FREEBIES_REWARD_PRODUCTS_QUERY_KEY = ["freebies-reward-products"] as const;

export function useFreebiesSettings() {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleSync = (event: Event) => {
      const custom = event as CustomEvent<FreebiesSettings>;
      if (custom.detail) {
        queryClient.setQueryData(FREEBIES_SETTINGS_QUERY_KEY, custom.detail);
      } else {
        queryClient.invalidateQueries({ queryKey: FREEBIES_SETTINGS_QUERY_KEY });
      }
    };
    const handleStorage = (event: StorageEvent) => {
      if (event.key && event.key.includes("lilviaa-freebies-settings")) {
        queryClient.invalidateQueries({ queryKey: FREEBIES_SETTINGS_QUERY_KEY });
      }
    };

    window.addEventListener(FREEBIES_SETTINGS_UPDATED_EVENT, handleSync);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener(FREEBIES_SETTINGS_UPDATED_EVENT, handleSync);
      window.removeEventListener("storage", handleStorage);
    };
  }, [queryClient]);

  return useQuery({
    queryKey: FREEBIES_SETTINGS_QUERY_KEY,
    queryFn: () => freebiesService.getSettings(),
    staleTime: IS_FREEBIES_MOCK_ENABLED ? 30 * 1000 : 5 * 60 * 1000,
  });
}

export function useSaveFreebiesSettings() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SaveFreebiesSettingsInput) => freebiesService.saveSettings(input),
    onSuccess: (updated) => {
      queryClient.setQueryData(FREEBIES_SETTINGS_QUERY_KEY, updated);
      queryClient.invalidateQueries({ queryKey: FREEBIES_REWARD_PRODUCTS_QUERY_KEY });
    },
  });
}

export function useFreebiesRewardProducts(freebiesCategoryId?: string | null, enabled = true) {
  return useQuery({
    queryKey: [...FREEBIES_REWARD_PRODUCTS_QUERY_KEY, freebiesCategoryId ?? "default"],
    queryFn: () => freebiesService.getRewardProducts(freebiesCategoryId),
    enabled,
    staleTime: 60 * 1000,
  });
}
