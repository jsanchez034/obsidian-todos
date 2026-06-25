import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useFileSubscriptions } from "./use-file-subscriptions";
import type { RpcClient } from "./use-electrobun-rpc";

// ─── Mock RPC helpers ─────────────────────────────────────────────────────────

function makeRpc() {
  const subscribers = new Map<string, (data: { path: string; content: string }) => void>();

  const rpc: Pick<RpcClient, "subscribe"> = {
    subscribe: vi.fn((event: string, handler: (data: { path: string; content: string }) => void) => {
      subscribers.set(event, handler);
      return () => subscribers.delete(event);
    }),
  };

  function emit(event: string, payload: { path: string; content: string }) {
    subscribers.get(event)?.(payload);
  }

  return { rpc: rpc as RpcClient, emit };
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("useFileSubscriptions fileOpened", () => {
  it("calls setFile with path and content when fileOpened fires", async () => {
    const { rpc, emit } = makeRpc();
    const setFile = vi.fn();
    const editorRef = { current: { setMarkdown: vi.fn() } };
    const stateRef = { current: { isDirty: false, filePath: null, content: "", saveStatus: "idle" as const } };

    renderHook(() => useFileSubscriptions({ rpc, setFile, editorRef, stateRef }));

    await act(async () => {
      emit("fileOpened", { path: "/notes.md", content: "# Hello" });
    });

    expect(setFile).toHaveBeenCalledWith("/notes.md", "# Hello");
  });

  it("calls editorRef.setMarkdown with content when fileOpened fires", async () => {
    const { rpc, emit } = makeRpc();
    const editorRef = { current: { setMarkdown: vi.fn() } };
    const stateRef = { current: { isDirty: false, filePath: null, content: "", saveStatus: "idle" as const } };

    renderHook(() =>
      useFileSubscriptions({ rpc, setFile: vi.fn(), editorRef, stateRef }),
    );

    await act(async () => {
      emit("fileOpened", { path: "/notes.md", content: "# Hello" });
    });

    expect(editorRef.current.setMarkdown).toHaveBeenCalledWith("# Hello");
  });

  it("unsubscribes from fileOpened on unmount", async () => {
    const { rpc, emit } = makeRpc();
    const setFile = vi.fn();
    const editorRef = { current: { setMarkdown: vi.fn() } };
    const stateRef = { current: { isDirty: false, filePath: null, content: "", saveStatus: "idle" as const } };

    const { unmount } = renderHook(() => useFileSubscriptions({ rpc, setFile, editorRef, stateRef }));

    await act(async () => unmount());

    emit("fileOpened", { path: "/notes.md", content: "content" });
    expect(setFile).not.toHaveBeenCalled();
  });
});

describe("useFileSubscriptions fileChanged", () => {
  it("calls setFile and setMarkdown when file changes and buffer is not dirty", async () => {
    const { rpc, emit } = makeRpc();
    const setFile = vi.fn();
    const editorRef = { current: { setMarkdown: vi.fn() } };
    const stateRef = { current: { isDirty: false, filePath: "/notes.md", content: "old", saveStatus: "idle" as const } };

    renderHook(() => useFileSubscriptions({ rpc, setFile, editorRef, stateRef }));

    await act(async () => {
      emit("fileChanged", { path: "/notes.md", content: "updated" });
    });

    expect(setFile).toHaveBeenCalledWith("/notes.md", "updated");
    expect(editorRef.current.setMarkdown).toHaveBeenCalledWith("updated");
  });

  it("ignores fileChanged event when buffer is dirty", async () => {
    const { rpc, emit } = makeRpc();
    const setFile = vi.fn();
    const editorRef = { current: { setMarkdown: vi.fn() } };
    const stateRef = { current: { isDirty: true, filePath: "/notes.md", content: "edited", saveStatus: "idle" as const } };

    renderHook(() => useFileSubscriptions({ rpc, setFile, editorRef, stateRef }));

    await act(async () => {
      emit("fileChanged", { path: "/notes.md", content: "external update" });
    });

    expect(setFile).not.toHaveBeenCalled();
    expect(editorRef.current.setMarkdown).not.toHaveBeenCalled();
  });

  it("applies fileChanged after buffer becomes clean", async () => {
    const { rpc, emit } = makeRpc();
    const setFile = vi.fn();
    const editorRef = { current: { setMarkdown: vi.fn() } };
    const stateRef = { current: { isDirty: true, filePath: "/notes.md", content: "edited", saveStatus: "idle" as const } };

    renderHook(() => useFileSubscriptions({ rpc, setFile, editorRef, stateRef }));

    // First event: dirty — ignored
    await act(async () => {
      emit("fileChanged", { path: "/notes.md", content: "external" });
    });
    expect(setFile).not.toHaveBeenCalled();

    // Simulate save completing — buffer is now clean
    stateRef.current = { ...stateRef.current, isDirty: false };

    // Second event: clean — should apply
    await act(async () => {
      emit("fileChanged", { path: "/notes.md", content: "external" });
    });
    expect(setFile).toHaveBeenCalledWith("/notes.md", "external");
  });

  it("unsubscribes from fileChanged on unmount", async () => {
    const { rpc, emit } = makeRpc();
    const setFile = vi.fn();
    const editorRef = { current: { setMarkdown: vi.fn() } };
    const stateRef = { current: { isDirty: false, filePath: null, content: "", saveStatus: "idle" as const } };

    const { unmount } = renderHook(() => useFileSubscriptions({ rpc, setFile, editorRef, stateRef }));

    await act(async () => unmount());

    emit("fileChanged", { path: "/notes.md", content: "content" });
    expect(setFile).not.toHaveBeenCalled();
  });

  it("does not call setMarkdown when editorRef.current is null", async () => {
    const { rpc, emit } = makeRpc();
    const setFile = vi.fn();
    const editorRef = { current: null };
    const stateRef = { current: { isDirty: false, filePath: null, content: "", saveStatus: "idle" as const } };

    renderHook(() => useFileSubscriptions({ rpc, setFile, editorRef, stateRef }));

    // Should not throw
    await act(async () => {
      emit("fileOpened", { path: "/notes.md", content: "# Hi" });
    });

    expect(setFile).toHaveBeenCalled();
  });
});
