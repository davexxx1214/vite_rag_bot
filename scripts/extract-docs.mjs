import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { htmlLimit, knowledgeMarkdown, readHtml } from "../src/htmlDocument.ts";

const directory = process.env.RAG_DOCS_DIRECTORY || "docs";
const cache = join(directory, ".webxtract");
for (const entry of await readdir(directory, { withFileTypes: true })) {
  const name = entry.name;
  if (!/\.html?$/i.test(name) || !entry.isFile()) continue;
  const file = join(directory, name);
  try {
    if ((await stat(file)).size > htmlLimit) throw new Error("HTML exceeds 10 MiB");
    const bytes = await readFile(file);
    const hash = createHash("sha256").update(name);
    const slug = "html-" + hash.copy().digest("hex").slice(0, 20);
    const key = hash.update("\0").update(bytes).digest("hex");
    const doc = await readHtml(bytes, name);
    await mkdir(cache, { recursive: true });
    const target = join(cache, key + ".md");
    const temp = target + "." + process.pid + ".tmp";
    await writeFile(temp, knowledgeMarkdown(doc, slug));
    await rename(temp, target);
    console.log(name, "→", doc.title, doc.content.length, "characters");
  } catch (error) {
    throw new Error("Cannot import " + file, { cause: error });
  }
}
