/**
 * Converts plain text or basic Markdown into a TipTap ProseMirror JSON document
 * accepted by Tyne PM's `/api/document` endpoints.
 */
export function markdownToTipTap(markdown: string): Record<string, unknown> {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Record<string, unknown>[] = [];
  let bulletItems: Record<string, unknown>[] = [];
  let orderedItems: Record<string, unknown>[] = [];
  let inCodeBlock = false;
  let codeLines: string[] = [];

  const flushLists = () => {
    if (bulletItems.length > 0) {
      blocks.push({ type: "bulletList", content: bulletItems });
      bulletItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push({ type: "orderedList", content: orderedItems });
      orderedItems = [];
    }
  };

  for (const rawLine of lines) {
    if (rawLine.trim().startsWith("```")) {
      flushLists();
      if (inCodeBlock) {
        blocks.push({
          type: "codeBlock",
          content:
            codeLines.length > 0
              ? [{ type: "text", text: codeLines.join("\n") }]
              : [],
        });
        codeLines = [];
        inCodeBlock = false;
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(rawLine);
      continue;
    }

    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushLists();
      continue;
    }

    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(trimmed);
    if (headingMatch && headingMatch[1] && headingMatch[2]) {
      flushLists();
      blocks.push({
        type: "heading",
        attrs: { level: headingMatch[1].length },
        content: [{ type: "text", text: headingMatch[2].trim() }],
      });
      continue;
    }

    const bulletMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
    if (bulletMatch && bulletMatch[1]) {
      if (orderedItems.length > 0) flushLists();
      bulletItems.push({
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: bulletMatch[1].trim() }],
          },
        ],
      });
      continue;
    }

    const orderedMatch = /^\d+\.\s+(.+)$/.exec(trimmed);
    if (orderedMatch && orderedMatch[1]) {
      if (bulletItems.length > 0) flushLists();
      orderedItems.push({
        type: "listItem",
        content: [
          {
            type: "paragraph",
            content: [{ type: "text", text: orderedMatch[1].trim() }],
          },
        ],
      });
      continue;
    }

    flushLists();
    blocks.push({
      type: "paragraph",
      content: [{ type: "text", text: rawLine }],
    });
  }

  flushLists();

  if (inCodeBlock && codeLines.length > 0) {
    blocks.push({
      type: "codeBlock",
      content: [{ type: "text", text: codeLines.join("\n") }],
    });
  }

  return {
    type: "doc",
    content: blocks.length > 0 ? blocks : [{ type: "paragraph" }],
  };
}
