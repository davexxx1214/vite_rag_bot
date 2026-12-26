import { useMemo, useState } from "react";
import { Alert, Box, Button, Dialog, IconButton, Switch, TextField } from "@mui/material";
import Close from "@mui/icons-material/CloseRounded";
import Up from "@mui/icons-material/KeyboardArrowUpRounded";
import Down from "@mui/icons-material/KeyboardArrowDownRounded";
import { blocksOf, compose, groupsOf, htmlLimit, knowledgeMarkdown } from "./htmlDocument";
import { readIllustrated } from "./readingMedia";
import type { ReadingDoc } from "./htmlDocument";
import { readingPage } from "./readingPage";

function download(name: string, text: string, mime: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: mime + ";charset=utf-8" }));
  a.download = name.replace(/[\\/:*?"<>|]/g, "_");
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export default function ReadingStudio({ initial, close }: { initial?: ReadingDoc; close: () => void }) {
  const [doc, setDoc] = useState(initial);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [blocks, setBlocks] = useState(() => blocksOf(initial?.content ?? ""));
  const [original, setOriginal] = useState(blocks);
  const [sorting, setSorting] = useState(false);
  const [notice, setNotice] = useState("");
  const [single, setSingle] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const groups = useMemo(() => groupsOf(blocks, single), [blocks, single]);
  const draft = useMemo(() => doc && ({ ...doc, title: title.trim() || doc.title, content: compose(blocks) }), [doc, title, blocks]);
  const page = useMemo(() => draft ? readingPage(draft, blocks) : "", [draft, blocks]);

  async function sort() {
    setSorting(true);
    setError("");
    setNotice("");
    try {
      const sections = groups.map(group => compose(group).replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/data:[^\s]+/gi, "").replace(/\s+/g," ").trim().slice(0,360) || "插图");
      const response = await fetch("/api/reading-order", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ title:title.slice(0,180), sections })
      });
      const {order, error} = await response.json();
      if (!response.ok) throw new Error(error || "模型排序失败");
      if (!Array.isArray(order) || order.length !== groups.length || new Set(order).size !== groups.length ||
          !order.every(i => Number.isInteger(i) && groups[i])) throw new Error("顺序无效，已保留原文");
      setBlocks(order.flatMap(i => groups[i]));
      setNotice(order.every((v,i) => v === i) ? "模型建议保留当前顺序。" : "已按语义重排，可继续微调或重置。");
    } catch (err) { setError(err instanceof Error ? err.message : "模型排序失败"); }
    finally { setSorting(false); }
  }

  async function open(file: File) {
    setError("");
    setBusy(true);
    try {
      if (!/\.html?$/i.test(file.name)) throw new Error("请选择 .html 或 .htm 文件");
      if (file.size > htmlLimit) throw new Error("HTML 文件不能超过 10 MiB");
      const {doc: next, blocks: parts} = await readIllustrated(new Uint8Array(await file.arrayBuffer()), file.name);
      if (!parts.length) throw new Error("没有可排版的正文");
      setDoc(next);
      setTitle(next.title);
      setBlocks(parts);
      setOriginal(parts);
      setNotice("");
      setSingle(groupsOf(parts, false).length < 2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法读取 HTML");
    } finally { setBusy(false); }
  }
  function move(i: number, offset: number) {
    const next = groups.slice();
    [next[i], next[i + offset]] = [next[i + offset], next[i]];
    setBlocks(next.flat());
  }

  return <Dialog fullScreen open onClose={close} aria-label="HTML 排版">
    <Box sx={{ display:"flex", alignItems:"center", gap:1, flexWrap:"wrap", px:2, py:1.5, borderBottom:"1px solid #dde5df" }}>
      <Box component="strong" sx={{mr:"auto"}}>HTML 排版</Box>
      <Button component="label" variant="outlined" disabled={busy || sorting}>{busy ? "提取中…" : "打开本地 HTML"}
        <input type="file" hidden accept=".html,.htm" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void open(file);
        }}/>
      </Button>
      {draft && <>
        <Button onClick={() => download(draft.title + ".md", knowledgeMarkdown(draft), "text/markdown")}>下载 Markdown</Button>
        <Button variant="contained" onClick={() => download(draft.title + ".html", page, "text/html")}>导出 HTML</Button>
      </>}
      <IconButton aria-label="关闭排版" onClick={close}><Close/></IconButton>
    </Box>
    {error && <Alert severity="error" onClose={() => setError("")}>{error}</Alert>}
    {notice && <Alert severity="success" onClose={() => setNotice("")}>{notice}</Alert>}
    <Box sx={{flex:1, minHeight:0, display:"grid", gridTemplateColumns:{xs:"1fr",md:"310px minmax(0,1fr)"}, gridTemplateRows:{xs:"minmax(0,32%) 1fr",md:"1fr"}}}>
      <Box sx={{overflowY:"auto",p:2.5,borderRight:"1px solid #dde5df",fontSize:13}}>
        <Box sx={{color:"text.secondary",mb:2,lineHeight:1.7}}>本地提取 UTF-8 HTML，最大 10 MiB。保留内嵌图片和静态图表，不运行原网页脚本。</Box>
        {doc && <>
          <TextField fullWidth size="small" label="页面标题" value={title} onChange={e=>setTitle(e.target.value)}/>
          <Button fullWidth variant="contained" sx={{mt:2}} onClick={sort} disabled={busy || sorting || groups.length < 2 || groups.length > 80}>
            {sorting ? "正在分析顺序…" : "AI 语义排序"}
          </Button>
          <Box sx={{mt:1,color:"text.secondary",fontSize:12}}>排序会向配置的模型发送标题和每组前 360 字，支持 2–80 组。{blocks[0]?.rich && "每张幻灯片作为一个整体移动。"}</Box>
          <Box sx={{display:"flex",alignItems:"center",my:1}}>
            {!blocks[0]?.rich && <label><Switch size="small" disabled={sorting} checked={single} onChange={e=>setSingle(e.target.checked)}/>逐块调整</label>}
            <Button size="small" disabled={sorting} sx={{ml:"auto"}} onClick={()=>{setTitle(doc.title);setBlocks(original);setNotice("");}}>重置</Button>
          </Box>
          <strong>{groups.length} 个{single ? "内容块" : "章节"}</strong>
          {groups.map(([block], i) => <Box key={block.id} sx={{display:"flex",alignItems:"center",borderBottom:"1px solid #edf0ed",py:.65}}>
            <Box sx={{flex:1,minWidth:0,overflow:"hidden",whiteSpace:"nowrap",textOverflow:"ellipsis"}} title={block.label}>{block.label}</Box>
            <IconButton size="small" aria-label={"上移 " + block.label} disabled={sorting || !i} onClick={()=>move(i,-1)}><Up/></IconButton>
            <IconButton size="small" aria-label={"下移 " + block.label} disabled={sorting || i===groups.length-1} onClick={()=>move(i,1)}><Down/></IconButton>
          </Box>)}
        </>}
      </Box>
      {draft ? <iframe title="排版预览" sandbox="" referrerPolicy="no-referrer" srcDoc={page}
        style={{width:"100%",height:"100%",border:0,minHeight:0}}/> : <Box sx={{m:"auto"}}>打开本地 HTML 开始排版</Box>}
    </Box>
  </Dialog>;
}
