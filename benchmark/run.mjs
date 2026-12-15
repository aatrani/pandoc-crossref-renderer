import fs from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { randomUUID } from "node:crypto";
const [, , base, mode] = process.argv;
const home = process.env.HOME;
const pcr = "pandoc-crossref-renderer";
const write = fs.writeFileSync;
const make = (p) => fs.mkdirSync(p, { recursive: true });
function note(n) {
  return (
    "Editing text.\n\nLast [@eq:e" +
    n +
    "].\n\n" +
    Array.from({ length: n }, (_, j) => {
      const k = j + 1;
      return (
        "$$ x_{" +
        k +
        "} = a + b $$ {#eq:e" +
        k +
        "}\n\nSee [@eq:e" +
        k +
        "] for the result.\n\n"
      );
    }).join("")
  );
}
async function run(id, n, round, previous = false) {
  const d = base + "/" + randomUUID(),
    v = d + "/vault",
    c = d + "/config/obsidian",
    p = v + "/.obsidian/plugins/" + id;
  make(p);
  make(c);
  for (const f of ["manifest.json", "styles.css", "main.js"])
    fs.copyFileSync(
      (previous ? base + "/previous" : id === pcr ? "." : home + "/turboref") +
        "/" +
        f,
      p + "/" + f,
    );
  if (id !== pcr)
    fs.copyFileSync(
      home + "/turboref/crates/wasm/pkg/turboref_wasm_bg.wasm",
      p + "/turboref_wasm_bg.wasm",
    );
  fs.copyFileSync(
    home + "/.config/obsidian/obsidian-1.15.1.asar",
    c + "/obsidian-1.15.1.asar",
  );
  write(
    c + "/obsidian.json",
    JSON.stringify({
      vaults: { "1234abcd1234abcd": { path: v, ts: Date.now(), open: true } },
    }),
  );
  write(v + "/.obsidian/community-plugins.json", JSON.stringify([id]));
  write(v + "/Warm.md", note(10));
  write(v + "/Measure.md", note(n));
  if (mode === "check-reading") {
    fs.copyFileSync("examples/Obsidian-test.md", v + "/Check.md");
    fs.copyFileSync("examples/orbit.svg", v + "/orbit.svg");
  }
  const proc = spawn(
    "obsidian",
    [
      "--user-data-dir=" + c,
      "--remote-debugging-port=0",
      "--disable-gpu",
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
    ],
    {
      env: { ...process.env, XDG_CONFIG_HOME: d + "/config" },
      stdio: "ignore",
    },
  );
  let ws;
  try {
    let target;
    for (let j = 0; j < 100 && !target; j++) {
      await sleep(200);
      if (!fs.existsSync(c + "/DevToolsActivePort")) continue;
      const port = fs
        .readFileSync(c + "/DevToolsActivePort", "utf8")
        .split("\n")[0];
      target = (
        await (await fetch("http://127.0.0.1:" + port + "/json/list")).json()
      ).find(
        (t) =>
          t.type === "page" &&
          t.title.includes(" - vault -") &&
          !t.title.startsWith("Settings"),
      );
    }
    if (!target) throw Error("No test page " + d);
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let seq = 0;
    const call = (method, params) =>
      new Promise((resolve, reject) => {
        const timer = setTimeout(
          () => reject(Error("timeout " + method)),
          90000,
        );
        ws.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.id === seq) {
            clearTimeout(timer);
            resolve(m.result);
          }
        };
        ws.send(JSON.stringify({ method, params, id: ++seq }));
      });
    async function evaluate(expression) {
      const r = await call("Runtime.evaluate", {
        expression,
        awaitPromise: true,
        returnByValue: true,
      });
      if (r.exceptionDetails)
        throw Error(r.exceptionDetails.exception?.description);
      return r.result.value;
    }
    await call("Emulation.setFocusEmulationEnabled", { enabled: true });
    await call("Emulation.setDeviceMetricsOverride", {
      width: 1100,
      height: 850,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(1200);
    const info = await evaluate(`(async()=>{
 window.bench={wait:ms=>new Promise(r=>setTimeout(r,ms)),frame:()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))),open:name=>app.workspace.getLeaf().openFile(app.vault.getAbstractFileByPath(name+'.md'))}
 if(app.vault.adapter.getBasePath()!== '${v}')throw Error('unexpected vault')
 Array.from(document.querySelectorAll('button')).find(e=>e.innerText==='Trust author and enable plugins')?.click()
 for(let i=0;i<100&&!app.plugins.plugins['${id}'];i++)await bench.wait(100)
 if(!app.plugins.plugins['${id}'])throw Error('plugin inactive '+document.body.innerText.slice(-300))
 await bench.open('Warm');await bench.wait(1000)
 if(!document.querySelector('.cm-content .pcr-ref,.cm-content .turboref-citation')?.textContent.includes('10'))throw Error('warmup failed')
 return [process.pid,Object.keys(app.plugins.plugins),document.querySelector('.cm-content')?.innerText.slice(0,160),Array.from(document.querySelectorAll('[class*=turboref]')).slice(0,6).map(e=>e.className)]
 })()`);
    if (mode === "pilot") console.log(info);
    const memory = async () => {
      await call("HeapProfiler.collectGarbage");
      const heap = await call("Runtime.getHeapUsage");
      const stat = fs.readFileSync("/proc/" + info[0] + "/status", "utf8");
      return {
        rss: +stat.match(/VmRSS:\s+(\d+)/)[1] / 1024,
        heap: heap.usedSize / 1048576,
        backing: heap.backingStorageSize / 1048576,
      };
    };
    const warm = await memory();
    if (mode === "deep" || mode === "deep-current") {
      if (round === 2)
        await evaluate(`app.plugins.disablePlugin('${pcr}').then(()=>true)`);
      const diagnostic = await evaluate(`(async()=>{
        await bench.open('Measure')
        await bench.wait(800)
        await app.commands.executeCommandById("markdown:toggle-preview")
        await bench.wait(1600)
        const el=document.querySelector(".markdown-preview-view")
        const info=()=>[Math.round(el.scrollTop),el.querySelectorAll('mjx-math').length,el.querySelectorAll(".pcr-ref").length,el.innerText.slice(-80)]
        const results=[info()]
        el.scrollTop=(el.scrollHeight-el.clientHeight)*0.5
        for(const delay of [500,1500,2500]){await bench.wait(delay);results.push(info())}
        el.scrollTop+=50
        await bench.wait(1800)
        results.push(info())
        return results
      })()`);
      console.log(["previous", "current", "native"][round], diagnostic);
      fs.appendFileSync(
        base + "/deep.jsonl",
        JSON.stringify({ round, diagnostic }) + "\n",
      );
      return;
    }
    if (mode === "check-reading") {
      const checks = await evaluate(`(async()=>{
        await bench.open("Check")
        await bench.wait(600)
        const toggle=async()=>{await app.commands.executeCommandById("markdown:toggle-preview");await bench.wait(800)}
        const first=()=>document.querySelector(".markdown-preview-view .pcr-ref")
        const source=app.workspace.activeLeaf.view.editor.getValue()
        await toggle()
        const initial=first().textContent
        const el=document.querySelector(".markdown-preview-view")
        const equations=[...el.querySelectorAll(".pcr-eq")].map(e=>e.textContent)
        el.querySelectorAll(".pcr-ref")[1].querySelector("a").click()
        await bench.wait(750)
        const figure=el.querySelector(".pcr-fig")?.textContent,table=el.querySelector(".pcr-tbl")?.textContent
        const jumped=el.scrollTop>0
        el.scrollTop=0;await bench.wait(450)
        await toggle()
        const ed=app.workspace.activeLeaf.view.editor
        ed.setCursor({line:7,ch:0})
        ed.replaceRange("$$ z $$ {#eq:new}\\n\\n",ed.offsetToPos(source.indexOf("$$")))
        await toggle()
        const changed=first()?.textContent
        const labels=[...el.querySelectorAll(".pcr-eq")].map(e=>e.textContent)
        await toggle()
        app.workspace.activeLeaf.view.editor.setValue(source)
        await toggle()
        return {initial,equations,figure,jumped,table,changed,labels,restored:first()?.textContent}
      })()`);
      console.log(checks);
      if (
        checks.initial !== "eq. 3" ||
        checks.changed !== "eq. 4" ||
        checks.restored !== "eq. 3" ||
        !checks.jumped ||
        checks.labels.join() !== "(1),(2),(3),(4)" ||
        checks.figure !== "Figure 1: Orbital evolution" ||
        checks.table !== "Table 1: Simulation inputs"
      )
        throw Error("Reading view regression");
      return;
    }
    const render = async (reading) =>
      evaluate(`(async()=>{
 const start=performance.now()
 if(${reading})await app.commands.executeCommandById('markdown:toggle-preview')
 else await bench.open('Measure')
 let root,ref
 do{
 await bench.wait(8)
 root=document.querySelector('${reading ? ".markdown-preview-view" : ".cm-content"}')
 ref=root?.querySelector('.pcr-ref,.turboref-citation')?.textContent
 if(ref?.includes('${n}')&&root.querySelector('mjx-math'))break
 }while(performance.now()-start<${mode === "pilot" ? 2500 : 30000})
 await bench.frame()
 return {ms:performance.now()-start,ref,math:root?.querySelectorAll('mjx-math').length,text:root?.innerText.slice(0,100)}
 })()`);
    const live = await render(false);
    await sleep(600);
    if (mode.startsWith("struct")) {
      const samples = await evaluate(`(async()=>{
      const n=${n},ed=app.workspace.activeLeaf.view.editor;
      ed.focus();ed.setCursor({line:0,ch:0});
      const original=ed.getValue(), pos=line=>({line,ch:0});
      const last=4*n, block=ed.getLine(last)+'\\n\\n';
      const read=()=>document.querySelector('.cm-content .pcr-ref,.cm-content .turboref-citation')?.textContent.trim();
      const out=[];
      async function edit(op,k,expected,changes){
        await bench.wait(100)
        const t=performance.now();
        ed.transaction({changes});
        const sync=performance.now()-t;
        await bench.frame();
        const valid=()=>Number(read()?.split(' ').at(-1))===expected;
        while(!valid()&&performance.now()-t<3000)await bench.frame();
        if(!valid())throw Error(JSON.stringify({op,k,expected,actual:read(),head:ed.getValue().slice(0,130)}));
        out.push({op,k,expected,actual:read(),sync,frame:performance.now()-t})
      }
      for(let j=0;j<9;j++){
        const k=[1,n/2,n-1][j%3],at=4*k;
        await edit('insert',k,n+1,[{from:pos(at),to:pos(at),text:'$$ z $$ {#eq:new'+j+'}\\n\\n'}]);
        await edit('delete',k,n,[{from:pos(at),to:pos(at+2),text:''}]);
        await edit('reorder',k,k,[{from:pos(at),to:pos(at),text:block},{from:pos(last),to:pos(last+2),text:''}]);
        await edit('restore',k,n,[{from:pos(at),to:pos(at+2),text:''},{from:pos(last+2),to:pos(last+2),text:block}]);
        if(ed.getValue()!==original)throw Error('source mismatch')
      }
      return out
      })()`);
      console.log(id, n, round, samples.length);
      fs.appendFileSync(
        base + "/" + mode + ".jsonl",
        JSON.stringify({ id, n, round, samples }) + "\n",
      );
      return;
    }
    if (mode === "verify") {
      const checks = await evaluate(`(async()=>{
        const ed=app.workspace.activeLeaf.view.editor
        const original=ed.getValue()
        const first=()=>document.querySelector(".cm-content .pcr-ref")
        const ref=first()
        ed.setCursor({line:0,ch:0})
        ed.replaceRange("more ",{line:0,ch:0})
        await bench.wait(300)
        const reused=ref===first()
        first().querySelector("a").click()
        await bench.wait(350)
        const jumped=ed.getLine(ed.getCursor().line).includes("{#eq:e${n}}")
        ed.setCursor({line:0,ch:0})
        await bench.wait(400)
        ed.replaceRange("$$ z $$ {#eq:new}\\n\\n",{line:4,ch:0})
        await bench.wait(400)
        const renumbered=first()?.textContent==="eq. ${n + 1}"
        ed.undo()
        await bench.wait(350)
        const undone=first()?.textContent==="eq. ${n}"
        ed.replaceRange("",{line:0,ch:0},{line:0,ch:5})
        await bench.wait(350)
        const middle=2*${n}
        ed.replaceRange("$$ z $$ {#eq:offscreen}\\n\\n",{line:middle,ch:0})
        ed.setCursor({line:middle+1,ch:0})
        ed.scrollIntoView({from:{line:middle,ch:0},to:{line:middle+3,ch:0}},true)
        await bench.wait(700)
        const number=id=>document.querySelector('.cm-content .pcr-eq[title="'+id+'"]')?.textContent
        const offscreen=number("eq:offscreen")==="(${n / 2})" && number("eq:e${n / 2}")==="(${n / 2 + 1})"
        ed.replaceRange("",{line:middle,ch:0},{line:middle+2,ch:0})
        ed.setCursor({line:middle+1,ch:0})
        await bench.wait(400)
        const removed=number("eq:e${n / 2}")==="(${n / 2})"
        return {reused,jumped,renumbered,undone,offscreen,removed,restored:ed.getValue()===original}
      })()`);
      console.log(checks);
      if (!Object.values(checks).every(Boolean))
        throw Error("Live Preview verification failed");
      return;
    }
    const liveMemory = await memory();
    const edits = await evaluate(`(async()=>{
 const ed=app.workspace.activeLeaf.view.editor;ed.focus();ed.setCursor({line:0,ch:0})
 const times=[]
 for(let j=0;j<${mode === "typing" ? 36 : 12};j++){
 await bench.wait(100)
 const t=performance.now()
 if(${mode === "typing"})ed.replaceRange('abcdefghijklmnopqrstuvwxyz'[j%26],{line:0,ch:j})
 else ed.replaceRange(j%2?'':'x',{line:0,ch:0},{line:0,ch:j%2})
 const sync=performance.now()-t
 await bench.frame()
 times.push([sync,performance.now()-t])
 }
 return times
 })()`);
    await sleep(650);
    if (mode === "profile") {
      await evaluate(`(()=>{window.stats={reads:0,readMs:0,index:0,indexMs:0};
      const p=app.plugins.plugins["${pcr}"],fn=p.index,read=app.vault.cachedRead.bind(app.vault);
      app.vault.cachedRead=async f=>{stats.reads++;const t=performance.now();const value=await read(f);stats.readMs+=performance.now()-t;return value};
      p.index=s=>{stats.index++;const t=performance.now(),i=fn(s);stats.indexMs+=performance.now()-t;return i}
      })()`);
      await call("Profiler.enable");
      await call("Profiler.start");
    }
    const reading = await render(true);
    if (mode === "profile") {
      const { profile } = await call("Profiler.stop");
      console.log(
        await evaluate("stats"),
        reading,
        profile.nodes
          .sort((a, b) => b.hitCount - a.hitCount)
          .slice(0, 12)
          .map((x) => [
            x.callFrame.functionName,
            x.callFrame.url.slice(-32),
            x.hitCount,
          ]),
      );
    }
    await sleep(800);
    const readingMemory = await memory();
    if (mode === "reading" || mode === "profile" || mode === "reading-final") {
      const jumps = await evaluate(`(async()=>{
        const root=document.querySelector('.markdown-preview-view')
        const lastVisible=()=>Array.from(root.querySelectorAll('.pcr-ref,.turboref-citation')).filter(e=>{
          const box=e.getBoundingClientRect()
          return box.height>0&&box.top>=root.getBoundingClientRect().top&&box.bottom<innerHeight
        }).at(-1)
        const results=[]
        for(const k of [1,2,3]){
          const previous=Number(lastVisible()?.textContent.trim().split(" ").at(-1))
          const t=performance.now()
          root.scrollTop+=root.clientHeight*2
          const find=()=>{const e=lastVisible();return Number(e?.textContent.trim().split(" ").at(-1))>previous?e:null}
          await bench.frame()
          while(!find()&&performance.now()-t<4000)await bench.frame()
          results.push({k,previous,actual:find()?.textContent??null,ms:performance.now()-t})
          await bench.wait(350)
        }
        return results
      })()`);
      console.log(
        id,
        previous ? "0.3.0" : "current",
        n,
        round,
        reading.ms,
        jumps.map((j) => Math.round(j.ms)),
      );
      fs.appendFileSync(
        base + "/" + mode + ".jsonl",
        JSON.stringify({
          id,
          previous,
          n,
          round,
          reading,
          readingMemory,
          jumps,
        }) + "\n",
      );
      return;
    }
    const result = {
      id,
      n,
      round,
      warm,
      live,
      liveMemory,
      edits,
      reading,
      readingMemory,
    };
    console.log(id, n, round, live.ms, live.ref, reading.ms, reading.ref);
    fs.appendFileSync(
      base + "/" + mode + ".jsonl",
      JSON.stringify(result) + "\n",
    );
  } finally {
    ws?.close();
    proc.kill("SIGTERM");
    await sleep(500);
  }
}
if (mode === "deep-current") await run(pcr, 5000, 1);
else if (mode === "reading-final") {
  for (let round = 0; round < 3; round++)
    for (const n of [100, 500, 1000, 5000]) await run(pcr, n, round);
} else if (mode === "deep") {
  for (let j = 0; j < 3; j++) await run(pcr, 5000, j, j === 0);
} else if (mode === "check-reading") await run(pcr, 100, 0);
else if (mode === "reading") {
  const builds = ["previous", "current", "turboref"];
  for (let round = 0; round < 3; round++)
    for (const n of [100, 500, 1000, 5000]) {
      for (let j = 0; j < 3; j++) {
        const name = builds[(round + j) % 3];
        await run(
          name === "turboref" ? name : pcr,
          n,
          round,
          name === "previous",
        );
      }
    }
} else
  for (
    let round = 0;
    round < (mode === "series" ? 3 : mode.startsWith("struct") ? 2 : 1);
    round++
  )
    for (const n of mode === "profile"
      ? [5000]
      : mode === "pilot"
        ? [100]
        : mode === "verify"
          ? [5000]
          : [100, 500, 1000, 5000])
      for (const id of process.argv.includes("--renderer-only")
        ? [pcr]
        : round % 2
          ? [pcr, "turboref"]
          : ["turboref", pcr])
        await run(id, n, round);
