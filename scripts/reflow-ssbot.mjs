// Trusted project deck only. Never run scripts from arbitrary uploaded documents.
import puppeteer from "puppeteer-core";
import { createServer } from "vite";
import { existsSync } from "node:fs";
import { writeFile, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const executablePath = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/chromium"].find(p => p && existsSync(p));
const browser = await puppeteer.launch({executablePath, headless:true});
const server = await createServer({server:{host:"127.0.0.1",port:0,strictPort:false}});
try {
  await server.listen();
  const deck = await browser.newPage();
  await deck.setRequestInterception(true);
  deck.on("request", r => /^(file|data):/.test(r.url()) ? r.continue() : r.abort());
  await deck.goto(pathToFileURL(resolve("presentations/ssbot-agent.html")).href);
  const snapshot = await deck.evaluate(() => {
    const select = s => document.querySelector(s);
    const table = document.createElement("table");
    const header = table.createTHead().insertRow();
    for (const title of ["币种", "范围", "占比", "分子与分母"]) {
      const th = document.createElement("th");
      th.textContent = title;
      header.append(th);
    }
    const body = table.createTBody();
    for (const currency of document.querySelectorAll("#currency button")) {
      currency.click();
      for (const top of document.querySelectorAll("#topn button")) {
        top.click();
        const row = body.insertRow();
        for (const el of [currency,top,select("#share"),select("#formula")]) row.insertCell().textContent = el.textContent;
      }
    }
    select(".fighead").nextElementSibling.remove();
    select(".fighead").replaceWith(table);
    const cases = document.createElement("div");
    cases.className = "cases";
    for (const button of document.querySelectorAll("#scenario button")) {
      button.click();
      const card = select(".outcome").cloneNode(true);
      const label = document.createElement("b");
      label.textContent = button.lastChild.textContent;
      card.prepend(label);
      cases.append(card);
    }
    select(".case").replaceWith(cases);
    return "<title>" + document.title + "</title>" + select("main").outerHTML;
  });
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0] + "tests/readingSample.html");
  const outline = await page.evaluate(async html => {
    const {readIllustrated} = await import("/src/readingMedia.ts");
    const result = await readIllustrated(new TextEncoder().encode(html), "ssbot-agent.html");
    window.deck = result;
    return {title:result.doc.title,sections:result.blocks.map(b=>b.raw.replace(/\s+/g," ").trim().slice(0,360))};
  },snapshot);
  if (outline.sections.length !== 13) throw Error("Incomplete deck");
  console.log(outline.sections.map(s=>s.slice(0,42)));
  let order;
  if (process.argv[2]) order = JSON.parse(await readFile(process.argv[2],"utf8"));
  else {
    const response = await fetch("http://127.0.0.1:"+(process.env.SSBOT_PORT || 3000)+"/api/reading-order", {
      method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(outline)
    });
    const result = await response.json();
    if(!response.ok) throw Error(result.error);
    order = result.order;
    await writeFile("target/ssbot-order.json",JSON.stringify(order));
  }
  if (!Array.isArray(order) || order.length !== 13 || !outline.sections.every((_,i)=>order.includes(i))) throw Error("Invalid order");
  console.log("Order",order);
  const output = await page.evaluate(async order => {
    const {readingPage} = await import("/src/readingPage.ts");
    return readingPage(window.deck.doc,order.map(i=>window.deck.blocks[i]));
  },order);
  const file = resolve("presentations/ssbot-agent-reader.html");
  await writeFile(file,output);
  await page.goto(pathToFileURL(file).href);
  for(const width of [1200,390]){
    await page.setViewport({width,height:960});
    console.log(width,await page.evaluate(()=>({
      width:document.documentElement.scrollWidth,sections:document.querySelectorAll("article section").length,
      images:[...document.images].map(i=>i.naturalWidth),tables:document.querySelectorAll("table").length,
      cases:document.querySelectorAll(".outcome").length,
      overflows:[...document.querySelectorAll("article *")].filter(e=>e.clientWidth && e.scrollWidth>e.clientWidth+2 && e.className!=="table-wrap").map(e=>e.className||e.tagName).slice(0,20)
    })));
    await page.screenshot({path:"target/reader-"+width+".png"});
  }
} finally { await browser.close(); await server.close(); }
