import { describe, expect, it } from "vitest";

import { parseTaskProgress } from "./parse-task-progress";

describe("parseTaskProgress", () => {
  it("returns 0 checked and 0 total for an empty string", () => {
    expect(parseTaskProgress("")).toEqual({ checked: 0, total: 0 });
  });

  it("returns 0 checked and 0 total when no checkboxes present", () => {
    const md = "# Title\n\nSome regular paragraph.\n\n- A plain list item\n- Another item";
    expect(parseTaskProgress(md)).toEqual({ checked: 0, total: 0 });
  });

  it("counts a single unchecked item", () => {
    expect(parseTaskProgress("- [ ] Todo item")).toEqual({ checked: 0, total: 1 });
  });

  it("counts a single checked item", () => {
    expect(parseTaskProgress("- [x] Done item")).toEqual({ checked: 1, total: 1 });
  });

  it("counts uppercase [X] as checked", () => {
    expect(parseTaskProgress("- [X] Done item")).toEqual({ checked: 1, total: 1 });
  });

  it("counts mixed checked and unchecked items", () => {
    const md = `- [x] Done
- [ ] Not done
- [X] Also done
- [ ] Another`;
    expect(parseTaskProgress(md)).toEqual({ checked: 2, total: 4 });
  });

  it("counts indented task items", () => {
    const md = `- [ ] Parent
  - [x] Child
  - [ ] Another child`;
    expect(parseTaskProgress(md)).toEqual({ checked: 1, total: 3 });
  });

  it("counts task items with more indentation", () => {
    const md = `    - [x] Deeply indented
      - [ ] Even deeper`;
    expect(parseTaskProgress(md)).toEqual({ checked: 1, total: 2 });
  });

  it("excludes checkbox-looking text inside fenced code blocks", () => {
    const md = `# Title

- [x] Real task

\`\`\`
- [ ] Not a task
- [x] Also not a task
\`\`\`

- [ ] Another real task`;
    expect(parseTaskProgress(md)).toEqual({ checked: 1, total: 2 });
  });

  it("handles multiple fenced code blocks correctly", () => {
    const md = `- [x] Before code
\`\`\`
- [ ] Inside code
\`\`\`
- [ ] After first block
\`\`\`bash
- [x] Inside second block
\`\`\`
- [x] After second block`;
    expect(parseTaskProgress(md)).toEqual({ checked: 2, total: 3 });
  });

  it("handles alternating lists and paragraphs", () => {
    const md = `# Section 1
- [x] Task one
- [x] Task two

Some text here.

## Section 2
- [ ] Task three`;
    expect(parseTaskProgress(md)).toEqual({ checked: 2, total: 3 });
  });

  it("ignores checkbox patterns mid-line (not at start of line after optional whitespace)", () => {
    const md = `Some text - [ ] not a task
- [ ] real task`;
    expect(parseTaskProgress(md)).toEqual({ checked: 0, total: 1 });
  });
});
