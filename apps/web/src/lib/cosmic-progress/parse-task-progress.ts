/**
 * Parses a markdown string and counts task-list items.
 * Handles: basic `- [ ]` / `- [x]` / `- [X]`, indented items,
 * ignores checkbox-looking text inside fenced code blocks,
 * and handles both LF and CRLF line endings.
 */
export function parseTaskProgress(md: string): { checked: number; total: number } {
  let checked = 0;
  let total = 0;
  let inFence = false;

  for (const line of md.split(/\r?\n/)) {
    // Track fenced code-block boundaries (``` or ~~~)
    if (/^[ \t]*(`{3,}|~{3,})/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    // Match task items: optional leading whitespace, `- [x]` or `- [ ]`
    const match = /^[ \t]*- \[([xX ])\]/.exec(line);
    if (match) {
      total++;
      if (match[1] === "x" || match[1] === "X") checked++;
    }
  }

  return { checked, total };
}
