import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAppConfig } from "./use-app-config";
import type { RpcClient } from "./use-electrobun-rpc";

// ─── Mock RPC helpers ─────────────────────────────────────────────────────────

type ConfigChangedPayload = {
  theme?: string;
  scanlines: boolean;
  cosmicProgress?: { enabled: boolean; ambientDrift: boolean };
};

function makeRpc(configOverrides: Partial<Awaited<ReturnType<RpcClient["getConfig"]>>> = {}) {
  const subscribers = new Map<string, (data: ConfigChangedPayload) => void>();

  const rpc: Pick<RpcClient, "getConfig" | "subscribe"> = {
    getConfig: vi.fn().mockResolvedValue({
      theme: "dark",
      scanlines: false,
      cosmicProgress: { enabled: false, ambientDrift: true },
      ...configOverrides,
    }),
    subscribe: vi.fn((event: string, handler: (data: ConfigChangedPayload) => void) => {
      subscribers.set(event, handler);
      return () => subscribers.delete(event);
    }),
  };

  function emit(event: string, payload: ConfigChangedPayload) {
    subscribers.get(event)?.(payload);
  }

  return { rpc: rpc as RpcClient, emit };
}

function makeHandlers() {
  return {
    setTheme: vi.fn(),
    setScanlines: vi.fn(),
    setCosmicEnabled: vi.fn(),
    setAmbientDrift: vi.fn(),
  };
}

// ─── Initial config load ──────────────────────────────────────────────────────

describe("useAppConfig initial load", () => {
  it("calls setTheme with the config theme", async () => {
    const { rpc } = makeRpc({ theme: "nasa" });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setTheme).toHaveBeenCalledWith("nasa");
  });

  it("does not call setTheme when theme is undefined in config", async () => {
    const { rpc } = makeRpc({ theme: undefined });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setTheme).not.toHaveBeenCalled();
  });

  it("calls setScanlines with the config scanlines value", async () => {
    const { rpc } = makeRpc({ scanlines: true });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setScanlines).toHaveBeenCalledWith(true);
  });

  it("calls setCosmicEnabled with the config cosmicProgress.enabled value", async () => {
    const { rpc } = makeRpc({ cosmicProgress: { enabled: true, ambientDrift: false } });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setCosmicEnabled).toHaveBeenCalledWith(true);
  });

  it("calls setAmbientDrift with the config cosmicProgress.ambientDrift value", async () => {
    const { rpc } = makeRpc({ cosmicProgress: { enabled: false, ambientDrift: false } });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setAmbientDrift).toHaveBeenCalledWith(false);
  });

  it("falls back to false for scanlines when missing from config", async () => {
    const { rpc } = makeRpc({ scanlines: undefined as unknown as boolean });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setScanlines).toHaveBeenCalledWith(false);
  });

  it("falls back to false for cosmicEnabled when cosmicProgress is absent", async () => {
    const { rpc } = makeRpc({ cosmicProgress: undefined });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setCosmicEnabled).toHaveBeenCalledWith(false);
  });

  it("falls back to true for ambientDrift when cosmicProgress is absent", async () => {
    const { rpc } = makeRpc({ cosmicProgress: undefined });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    expect(handlers.setAmbientDrift).toHaveBeenCalledWith(true);
  });
});

// ─── Live configChanged subscription ─────────────────────────────────────────

describe("useAppConfig configChanged subscription", () => {
  it("updates theme when configChanged fires with a new theme", async () => {
    const { rpc, emit } = makeRpc();
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    await act(async () => {
      emit("configChanged", { theme: "nasa", scanlines: false });
    });

    expect(handlers.setTheme).toHaveBeenLastCalledWith("nasa");
  });

  it("does not call setTheme when configChanged payload has no theme", async () => {
    const { rpc, emit } = makeRpc({ theme: "dark" });
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    handlers.setTheme.mockClear();

    await act(async () => {
      emit("configChanged", { scanlines: true });
    });

    expect(handlers.setTheme).not.toHaveBeenCalled();
  });

  it("updates scanlines from configChanged", async () => {
    const { rpc, emit } = makeRpc();
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    await act(async () => {
      emit("configChanged", { scanlines: true });
    });

    expect(handlers.setScanlines).toHaveBeenLastCalledWith(true);
  });

  it("updates cosmicEnabled from configChanged", async () => {
    const { rpc, emit } = makeRpc();
    const handlers = makeHandlers();

    await act(async () => {
      renderHook(() => useAppConfig(rpc, handlers));
    });

    await act(async () => {
      emit("configChanged", {
        scanlines: false,
        cosmicProgress: { enabled: true, ambientDrift: false },
      });
    });

    expect(handlers.setCosmicEnabled).toHaveBeenLastCalledWith(true);
  });

  it("unsubscribes from configChanged on unmount", async () => {
    const { rpc, emit } = makeRpc();
    const handlers = makeHandlers();

    const { unmount } = renderHook(() => useAppConfig(rpc, handlers));

    await act(async () => unmount());

    // After unmount, firing the event should not call handlers
    handlers.setTheme.mockClear();
    emit("configChanged", { theme: "nasa", scanlines: false });

    expect(handlers.setTheme).not.toHaveBeenCalled();
  });
});
