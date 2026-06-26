import { useCallback, useEffect, useRef, useState } from "react";

import { Toaster } from "@obsidian-todos/ui/components/sonner";

import { CosmicBackdrop } from "@/components/cosmic-progress/cosmic-backdrop";
import { FileToolbar } from "@/components/file-toolbar";
import { MarkdownEditor, type MarkdownEditorMethods } from "@/components/markdown-editor";
import { ThemeProvider, useTheme } from "@/components/theme-provider";
import { TitleBar } from "@/components/title-bar";
import { useAppConfig } from "@/hooks/use-app-config";
import { useElectrobunRpc } from "@/hooks/use-electrobun-rpc";
import { useFileSubscriptions } from "@/hooks/use-file-subscriptions";
import { type FileState, useFileState } from "@/hooks/use-file-state";
import { parseTaskProgress } from "@/components/cosmic-progress/utils/parse-task-progress";

function AppContent() {
  const rpc = useElectrobunRpc();
  const { theme, setTheme } = useTheme();
  const { state, setFile, setContent, setSaveStatus } = useFileState(rpc);
  const [scanlines, setScanlines] = useState(false);
  const [cosmicEnabled, setCosmicEnabled] = useState(false);
  const [ambientDrift, setAmbientDrift] = useState(true);
  const editorRef = useRef<MarkdownEditorMethods>(null);

  // Use refs to always have the latest values in async callbacks
  const stateRef = useRef<FileState>(state);
  stateRef.current = state;

  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const performSave = useCallback(async () => {
    const current = stateRef.current;
    if (!current.filePath || !current.isDirty) return;
    setSaveStatus("saving");
    const ok = await rpc.saveFile(current.filePath, current.content);
    setSaveStatus(ok ? "saved" : "error");
  }, [rpc, setSaveStatus]);

  const debounceSave = useCallback(() => {
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    saveTimeoutRef.current = setTimeout(() => performSave(), 1500);
  }, [performSave]);

  const handleContentChange = useCallback(
    (content: string) => {
      setContent(content);
      debounceSave();
    },
    [setContent, debounceSave],
  );

  // Cmd+S / Ctrl+S
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        performSave();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [performSave]);

  useAppConfig(rpc, { setTheme, setScanlines, setCosmicEnabled, setAmbientDrift });

  useFileSubscriptions({ rpc, setFile, editorRef, stateRef });

  const isNasa = theme === "nasa";

  const emptyState = isNasa ? (
    <div className="flex h-full flex-col items-center justify-center gap-2 font-mono">
      <p className="text-sm tracking-widest text-primary">MISSION CONTROL — AWAITING INPUT</p>
      <p className="text-xs text-muted-foreground">&gt; Open a file from the tray menu</p>
      <p className="text-xs text-muted-foreground">&gt; to begin transmission</p>
    </div>
  ) : (
    <div className="flex h-full items-center justify-center text-muted-foreground">
      <p>Open a file from the tray icon menu</p>
    </div>
  );

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <TitleBar />
      <FileToolbar filePath={state.filePath} saveStatus={state.saveStatus} />
      <div
        className={`relative flex-1 overflow-hidden${isNasa ? " nasa-editor-container" : ""}`}
        data-scanlines={String(scanlines)}
      >
        {isNasa && state.filePath && (
          <CosmicBackdrop
            filepath={state.filePath}
            progress={parseTaskProgress(state.content)}
            enabled={cosmicEnabled}
            theme={theme}
            ambientDrift={ambientDrift}
          />
        )}
        {/* Prose darken: radial gradient behind the text column for contrast */}
        {isNasa && cosmicEnabled && state.filePath && <div className="cosmic-prose-vignette" />}
        {/* Inner scroll wrapper: keeps the backdrop fixed while only the content scrolls */}
        <div className="absolute inset-0 overflow-y-auto">
          {!state.filePath ? (
            emptyState
          ) : (
            <MarkdownEditor
              ref={editorRef}
              content={state.content}
              onContentChange={handleContentChange}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="dark" storageKey="obsidian-todos-theme">
      <AppContent />
      <Toaster />
    </ThemeProvider>
  );
}
