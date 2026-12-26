import DOMPurify from "dompurify";
import { marked } from "marked";
import type { ReadingDoc, Block } from "./htmlDocument";
import styles from "./readingPage.css?inline";

const escape = (s: string) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function readingPage(doc: ReadingDoc, blocks: Block[] = []) {
  const renderer = new marked.Renderer();
  renderer.image = ({ text }) => escape(text || "图片");
  const parse = (content: string) => DOMPurify.sanitize(marked.parse(content, { async: false, renderer, breaks: false }), {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ["h1","h2","h3","h4","h5","h6","p","br","hr","ul","ol","li","table","thead",
      "tbody","tr","td","th","pre","code","em","strong","del","a","blockquote","sup","sub","kbd","b","i"],
    ALLOWED_ATTR: ["href","colspan","rowspan","start"],
    ALLOW_DATA_ATTR: false
  });
  const fragment = document.createDocumentFragment();
  if (blocks.some(b => b.rich || b.images)) {
    for (const block of blocks) {
      fragment.append(block.rich?.cloneNode(true) ?? parse(block.raw));
      for (const image of block.images ?? []) fragment.append(image.cloneNode(true));
    }
  } else fragment.append(parse(doc.content));
  for (const link of fragment.querySelectorAll("a")) {
    if (!/^https?:\/\//i.test(link.getAttribute("href") ?? "")) link.removeAttribute("href");
    else {
      link.target = "_blank";
      link.rel = "noopener noreferrer";
    }
  }
  for (const table of fragment.querySelectorAll("table")) {
    const wrap = document.createElement("div");
    wrap.className = "table-wrap";
    table.replaceWith(wrap);
    wrap.append(table);
  }
  const level = ["h1", "h2", "h3", "h4"].find(tag => fragment.querySelector(tag));
  const headings = level ? Array.from(fragment.querySelectorAll(level)) : [];
  const toc = headings.map((heading, i) => {
    heading.id = "part-" + i;
    heading.className = "part";
    const number = String(i + 1).padStart(2, "0");
    heading.setAttribute("data-number", number);
    return '<a href="#part-' + i + '"><b>' + number + '</b>' + escape(heading.textContent || "") + '</a>';
  });
  const article = document.createElement("article");
  article.append(fragment);
  const nav = "<nav aria-label='章节目录'>" + toc.join("") + "</nav>";
  const contents = toc.length > 6 ? '<details><summary>章节目录 · ' + toc.length + ' 章</summary>' + nav + '</details>' : nav;
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(doc.title)}</title><style>${styles}</style></head><body>
<main><header><div class="brand"><i></i> SSBOT &nbsp; / &nbsp; 知识文库</div>
<h1>${escape(doc.title)}</h1>${doc.summary ? "<p>" + escape(doc.summary) + "</p>" : ""}
<small>${escape(doc.source)}</small></header>
${toc.length > 1 ? contents : ""}
${article.outerHTML}<footer>SSBOT &nbsp; / &nbsp; 知识文库 <a href="#">回到顶部 ↑</a></footer></main></body></html>`;
}
