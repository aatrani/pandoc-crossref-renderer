#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
base=$(mktemp -d)
echo "Test directory: $base"
export XDG_CONFIG_HOME="$base/profile"
vault="$base/vault"
plugins="$vault/.obsidian/plugins"
mkdir -p "$plugins/pandoc-crossref-renderer" "$plugins/check-views" "$XDG_CONFIG_HOME/obsidian"
cp main.js styles.css manifest.json "$plugins/pandoc-crossref-renderer/"
sed 's/\r$//' examples/Listing-test.md > "$vault/Listing-test.md"
cp "$vault/Listing-test.md" "$base/original.md"
echo '["pandoc-crossref-renderer","check-views"]' > "$vault/.obsidian/community-plugins.json"
echo '{"livePreview":true,"showInlineTitle":false,"propertiesInDocument":"hidden"}' > "$vault/.obsidian/app.json"
echo '{"vaults":{"abc123456789abcd":{"path":"'"$vault"'","ts":1784818288953,"open":true}}}' > "$XDG_CONFIG_HOME/obsidian/obsidian.json"
echo '{"id":"check-views","name":"Check views","version":"1.0.0","minAppVersion":"1.6.0","description":"Verify preview output","author":"Local test"}' > "$plugins/check-views/manifest.json"
cat > "$plugins/check-views/main.js" <<'JS'
const {Plugin,apiVersion}=require("obsidian");
const wait=ms=>new Promise(r=>setTimeout(r,ms));
module.exports=class extends Plugin {
 onload(){this.app.workspace.onLayoutReady(async()=>{
 const {workspace,vault}=this.app;
 const results={apiVersion};
 try{
 const file=vault.getAbstractFileByPath("Listing-test.md");
 const leaf=workspace.getLeaf();
 await leaf.openFile(file);
 for(const mode of ["source","preview"]){
 await leaf.setViewState({type:"markdown",state:{file:file.path,mode,source:false},active:true});
 if(mode==="source")leaf.view.editor.setCursor({line:4,ch:0});
 await wait(2100);
 const root=leaf.view.containerEl.querySelector(mode==="source"?".cm-content":".markdown-preview-view");
 results[mode]={text:root.innerText,labels:[...root.querySelectorAll(".pcr-label,.pcr-ref")].map(e=>e.textContent),warnings:root.querySelectorAll(".pcr-warning").length};
 }
 }catch(e){results.error=String(e)}
 await vault.adapter.write("results.json",JSON.stringify(results,null,2));
 })}
};
JS
obsidian --disable-gpu --user-data-dir="$XDG_CONFIG_HOME/obsidian" >"$base/log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in {1..80}; do
 if test -s "$vault/results.json"; then
 cat "$vault/results.json"
 cmp "$base/original.md" "$vault/Listing-test.md"
 node - "$vault/results.json" <<'CHECK'
const assert = require("node:assert/strict");
const results = require(process.argv[2]);
for (const mode of ["source", "preview"]) {
 const view = results[mode];
 assert.equal(view.warnings, 0);
 assert.deepEqual(view.labels, ["1","Listing 1: Add numbers","Listing 2: Subtract numbers","Lst. 1","2","sec. 1","lsts. 1, 2"]);
 assert.match(view.text,/Compare lsts\. 1, 2\./);
 assert.match(view.text,/x = 1/);
 assert.match(view.text,/y = 2/);
}
CHECK
 exit 0
 fi
 sleep 1
done
tail -15 "$base/log"
exit 1
