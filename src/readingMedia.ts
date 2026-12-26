import DOMPurify from "dompurify";
import { blocksOf, readHtml } from "./htmlDocument";
import type { Block } from "./htmlDocument";

const bitmap = /^data:image\/(?:png|jpeg|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i;

// Render SVG in image context, never in the reader's DOM or as active markup.
function imageOf(node: Element) {
  const image = document.createElement("img");
  image.alt = node.getAttribute("alt") || node.getAttribute("aria-label") || node.querySelector("title")?.textContent || "插图";
  if (node.localName === "svg") {
    const copy = node.cloneNode(true) as Element;
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const svg = DOMPurify.sanitize(copy.outerHTML, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ["foreignObject", "script", "animate", "set", "image", "use"]
    });
    image.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  } else {
    const src = node.getAttribute("src") || "";
    if (!bitmap.test(src)) return null;
    image.src = src;
  }
  return image;
}

function cleanSlide(slide: Element) {
  const copy = slide.cloneNode(true) as Element;
  copy.querySelectorAll("script,style,nav,button.jump,button.control,iframe,form").forEach(el => el.remove());
  for (const node of copy.querySelectorAll("img,svg")) {
    node.replaceWith(imageOf(node) ?? document.createTextNode(node.getAttribute("alt") || ""));
  }
  for (const button of copy.querySelectorAll("button")) {
    const label = document.createElement("span");
    label.textContent = button.textContent;
    button.replaceWith(label);
  }
  const fragment = DOMPurify.sanitize(copy.innerHTML, {
    RETURN_DOM_FRAGMENT: true,
    ALLOWED_TAGS: ["div","span","aside","figure","figcaption","img","p","br","b","i","small","strong","em",
      "h1","h2","h3","h4","ol","ul","li","table","thead","tbody","tr","th","td","code","pre","blockquote","a"],
    ALLOWED_ATTR: ["class","alt","src","colspan","rowspan","href"],
    ALLOW_DATA_ATTR: false
  });
  const section = document.createElement("section");
  section.className = "slide" + (slide.classList.contains("cover") ? " cover" : "");
  section.append(fragment);
  const heading = section.querySelector("h1,h2");
  const h2 = document.createElement("h2");
  h2.textContent = heading ? Array.from(heading.childNodes).map(n => n.textContent).join(" ").trim()
    : slide.getAttribute("data-title") || "章节";
  if (heading) heading.replaceWith(h2);
  else section.prepend(h2);
  return section;
}

export async function readIllustrated(bytes: Uint8Array, name: string) {
  const doc = await readHtml(bytes, name);
  const template = document.createElement("template");
  template.innerHTML = new TextDecoder().decode(bytes);
  const source = template.content;
  const slides = source.querySelectorAll("main > section[data-title], main > section.slide");
  if (slides.length > 1 && slides.length <= 100) {
    const { extract } = await import("webxtract");
    const blocks: Block[] = [];
    for (const slide of slides) {
      const rich = cleanSlide(slide);
      const label = slide.getAttribute("data-title") || rich.querySelector("h2")!.textContent || "章节";
      const text = rich.cloneNode(true) as HTMLElement;
      text.querySelectorAll("img,h2").forEach(el => el.remove());
      const md = text.textContent?.trim() ? (await extract(text.outerHTML, {formats:["markdown"]})).markdown : "";
      blocks.push({ id: blocks.length, depth: 2, label, rich, raw: "## " + label + "\n\n" + (md || text.textContent?.trim() || "") });
    }
    return {doc, blocks};
  }
  const blocks = blocksOf(doc.content);
  const visuals = source.querySelectorAll("img,svg");
  for (const node of visuals) {
    if (node.closest("nav,header button,footer,button,svg svg,[aria-hidden=true]")) continue;
    const image = imageOf(node);
    if (!image) continue;
    const heading = Array.from(source.querySelectorAll("h1,h2,h3,h4")).reverse()
      .find(h => h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
    const anchor = blocks.find(b => b.depth && b.label === heading?.textContent?.trim()) || blocks[0];
    if (anchor) (anchor.images ??= []).push(image);
  }
  return {doc, blocks};
}
