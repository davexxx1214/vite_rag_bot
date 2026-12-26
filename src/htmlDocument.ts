import { Lexer } from "marked";

export type ReadingDoc = { title: string; summary: string; source: string; content: string };
export const htmlLimit = 10 * 1024 * 1024;
const line = (value: string) => value.replace(/[\x00-\x1f\x7f]+/g, " ").trim();

export async function readHtml(bytes: Uint8Array, name: string): Promise<ReadingDoc> {
  if (bytes.length > htmlLimit) throw new Error("HTML 文件不能超过 10 MiB");
  const html = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (!html.trim()) throw new Error("HTML 文件为空");
  const { extract } = await import("webxtract");
  const result = await extract(html, { formats: ["markdown"] });
  if (!result.markdown.trim()) throw new Error("没有提取到正文，请使用包含静态正文的 HTML。");
  return {
    title: line(result.title || "") || line(name.replace(/\.html?$/i, "")) || "未命名文档",
    summary: line(result.description || ""),
    source: line(name),
    content: result.markdown.trim()
  };
}

export function knowledgeMarkdown(doc: ReadingDoc, slug?: string) {
  return ["---", ...(slug ? ["slug: " + slug] : []), "title: " + line(doc.title),
    "summary: " + line(doc.summary), "source: " + line(doc.source), "---", "", doc.content, ""].join("\n");
}

export type Block = { id: number; label: string; raw: string; depth: number;
  rich?: HTMLElement; images?: HTMLImageElement[] };
export function blocksOf(content: string): Block[] {
  return Lexer.lex(content).filter(token => token.raw.trim()).map((token, id) => ({
    id, raw: token.raw.trimEnd(),
    depth: token.type === "heading" ? token.depth : 0,
    label: (token.type === "heading" ? token.text : token.raw).trim().replace(/\s+/g, " ").slice(0, 80)
  }));
}

export function groupsOf(blocks: Block[], individual: boolean) {
  const groups: Block[][] = [];
  const depth = blocks.reduce((level, b) => b.depth ? Math.min(level, b.depth) : level, 7);
  for (const block of blocks) {
    if (!groups.length || individual || block.depth === depth || (block.id === 0 && depth < 7)) groups.push([]);
    groups[groups.length - 1].push(block);
  }
  return groups;
}

export function compose(blocks: Block[]) {
  return blocks.map(b => b.raw).join("\n\n");
}
