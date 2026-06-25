import { useEffect } from "react";

import type { MarkdownEditorMethods } from "@/components/markdown-editor";
import type { FileState } from "@/hooks/use-file-state";

import type { RpcClient } from "./use-electrobun-rpc";

interface UseFileSubscriptionsOptions {
  rpc: RpcClient;
  setFile: (path: string, content: string) => void;
  editorRef: React.RefObject<MarkdownEditorMethods | null>;
  stateRef: React.MutableRefObject<FileState>;
}

/**
 * Subscribes to file-opened (from tray menu) and file-changed (external edits) RPC events.
 */
export function useFileSubscriptions({
  rpc,
  setFile,
  editorRef,
  stateRef,
}: UseFileSubscriptionsOptions) {
  useEffect(() => {
    return rpc.subscribe("fileOpened", (data: { path: string; content: string }) => {
      setFile(data.path, data.content);
      editorRef.current?.setMarkdown(data.content);
    });
  }, [rpc, setFile, editorRef]);

  useEffect(() => {
    return rpc.subscribe("fileChanged", (data: { path: string; content: string }) => {
      if (!stateRef.current.isDirty) {
        setFile(data.path, data.content);
        editorRef.current?.setMarkdown(data.content);
      }
    });
  }, [rpc, setFile, editorRef, stateRef]);
}
