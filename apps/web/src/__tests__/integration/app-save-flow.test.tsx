import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RpcClient } from "@/hooks/use-electrobun-rpc";

// Mock the editor — TipTap requires a full browser layout engine.
// The mock exposes the same imperative setMarkdown API and renders a textarea
// so tests can drive input/output just like the real editor.
vi.mock("@/components/markdown-editor", async () => {
  const React = await vi.importActual<typeof import("react")>("react");
  type Props = { content: string; onContentChange: (v: string) => void };
  type Methods = { setMarkdown: (md: string) => void };
  return {
    MarkdownEditor: React.forwardRef<Methods, Props>(function MockEditor(
      { content, onContentChange },
      ref,
    ) {
      const [value, setValue] = React.useState(content);
      React.useImperativeHandle(ref, () => ({ setMarkdown: (md: string) => setValue(md) }), []);
      return (
        <textarea
          data-testid="mock-editor"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            onContentChange(e.target.value);
          }}
        />
      );
    }),
  };
});

// Mock sonner Toaster
vi.mock("@obsidian-todos/ui/components/sonner", () => ({
  Toaster: () => null,
}));

// Track subscribe callbacks so we can emit events in tests
let subscriptions: Map<string, Set<(data: any) => void>>;
let mockRpc: RpcClient;

vi.mock("@/hooks/use-electrobun-rpc", () => ({
  useElectrobunRpc: () => mockRpc,
}));

function emitRpcEvent(event: string, data: any) {
  const cbs = subscriptions.get(event);
  if (cbs) {
    for (const cb of cbs) cb(data);
  }
}

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  subscriptions = new Map();

  mockRpc = {
    openFile: vi.fn(async () => null),
    readFile: vi.fn(async () => ""),
    saveFile: vi.fn(async () => true),
    getConfig: vi.fn(async () => ({ scanlines: true as const })),
    closeWindow: vi.fn(async () => true),
    setWindowFrame: vi.fn(async () => true),
    setWindowFullScreen: vi.fn(async () => true),
    restoreWindow: vi.fn(async () => true),
    getDisplayWorkArea: vi.fn(async () => ({ x: 0, y: 0, width: 1920, height: 1080 })),
    subscribe: vi.fn((event: string, callback: (data: any) => void) => {
      if (!subscriptions.has(event)) subscriptions.set(event, new Set());
      subscriptions.get(event)!.add(callback);
      return () => subscriptions.get(event)?.delete(callback);
    }),
    isElectrobun: false,
  };
});

afterEach(() => {
  vi.useRealTimers();
});

// Dynamic import so mocks are applied before module loads.
// Wrapping render in act(async) drains the getConfig() promise so state updates
// from useAppConfig settle before each test body runs.
async function renderApp() {
  const { App } = await import("@/app");
  let result!: ReturnType<typeof render>;
  await act(async () => {
    result = render(<App />);
  });
  return result;
}

describe("App save flow", () => {
  it("shows placeholder when no file is open", async () => {
    await renderApp();
    expect(screen.getByText("Open a file from the tray icon menu")).toBeInTheDocument();
  });

  it("shows editor when file is opened via RPC event", async () => {
    await renderApp();

    act(() => {
      emitRpcEvent("fileOpened", { path: "/test.md", content: "# Hello" });
    });

    expect(screen.getByTestId("mock-editor")).toBeInTheDocument();
    expect(screen.getByText("test.md")).toBeInTheDocument();
  });

  it("debounced auto-save fires after 1500ms on content change", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await renderApp();

    act(() => {
      emitRpcEvent("fileOpened", { path: "/test.md", content: "original" });
    });

    const editor = screen.getByTestId("mock-editor");
    await user.clear(editor);
    await user.type(editor, "updated content");

    // Save should not have been called yet
    expect(mockRpc.saveFile).not.toHaveBeenCalled();

    // Advance past the 1500ms debounce
    await act(async () => {
      vi.advanceTimersByTime(1600);
    });

    expect(mockRpc.saveFile).toHaveBeenCalledWith("/test.md", "updated content");
  });

  it("Cmd+S triggers immediate save", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await renderApp();

    act(() => {
      emitRpcEvent("fileOpened", { path: "/test.md", content: "original" });
    });

    // Change content to make it dirty
    const editor = screen.getByTestId("mock-editor");
    await user.clear(editor);
    await user.type(editor, "changed");

    // Cmd+S
    await user.keyboard("{Meta>}s{/Meta}");

    expect(mockRpc.saveFile).toHaveBeenCalledWith("/test.md", "changed");
  });

  it("external file change updates content when not dirty", async () => {
    await renderApp();

    act(() => {
      emitRpcEvent("fileOpened", { path: "/test.md", content: "original" });
    });

    act(() => {
      emitRpcEvent("fileChanged", { path: "/test.md", content: "external update" });
    });

    expect((screen.getByTestId("mock-editor") as HTMLTextAreaElement).value).toBe(
      "external update",
    );
  });

  it("external file change is ignored when dirty", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await renderApp();

    act(() => {
      emitRpcEvent("fileOpened", { path: "/test.md", content: "original" });
    });

    // Make dirty
    const editor = screen.getByTestId("mock-editor");
    await user.clear(editor);
    await user.type(editor, "my unsaved changes");

    // External change should be ignored
    act(() => {
      emitRpcEvent("fileChanged", { path: "/test.md", content: "external update" });
    });

    expect((screen.getByTestId("mock-editor") as HTMLTextAreaElement).value).toBe(
      "my unsaved changes",
    );
  });
});
