import { useEffect } from "react";

import type { RpcClient } from "./use-electrobun-rpc";

interface AppConfigHandlers {
  setTheme: (theme: string) => void;
  setScanlines: (v: boolean) => void;
  setCosmicEnabled: (v: boolean) => void;
  setAmbientDrift: (v: boolean) => void;
}

/**
 * Loads the initial app config from the desktop on mount and subscribes to live config changes.
 */
export function useAppConfig(rpc: RpcClient, handlers: AppConfigHandlers) {
  const { setTheme, setScanlines, setCosmicEnabled, setAmbientDrift } = handlers;

  useEffect(() => {
    rpc.getConfig().then((config) => {
      if (config.theme !== undefined) setTheme(config.theme);
      setScanlines(config.scanlines ?? false);
      setCosmicEnabled(config.cosmicProgress?.enabled ?? false);
      setAmbientDrift(config.cosmicProgress?.ambientDrift ?? true);
    });
  }, [rpc, setTheme, setScanlines, setCosmicEnabled, setAmbientDrift]);

  useEffect(() => {
    return rpc.subscribe(
      "configChanged",
      (data: {
        theme?: string;
        scanlines: boolean;
        cosmicProgress?: { enabled: boolean; ambientDrift: boolean };
      }) => {
        if (data.theme !== undefined) setTheme(data.theme);
        setScanlines(data.scanlines ?? false);
        setCosmicEnabled(data.cosmicProgress?.enabled ?? false);
        setAmbientDrift(data.cosmicProgress?.ambientDrift ?? true);
      },
    );
  }, [rpc, setTheme, setScanlines, setCosmicEnabled, setAmbientDrift]);
}
