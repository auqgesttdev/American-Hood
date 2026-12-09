import { mkdir, copyFile, readFile, writeFile, cp } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, "..");
const source = resolve(appDir, "..", "americanhood.html");
const webDir = resolve(appDir, "www");

await mkdir(webDir, { recursive: true });
await copyFile(source, resolve(webDir, "index.html"));
await cp(resolve(appDir, "..", "css"), resolve(webDir, "css"), { recursive: true });
await cp(resolve(appDir, "..", "js"), resolve(webDir, "js"), { recursive: true });
await copyFile(resolve(appDir, "scripts/updater.js"), resolve(webDir, "updater.js"));

const indexPath = resolve(webDir, "index.html");
let html = await readFile(indexPath, "utf8");

const splashStyle = `
<style id="ah-native-shell-style">
html,body{width:100%;height:100%;min-height:100%;margin:0;overflow:hidden!important;overscroll-behavior:none;touch-action:none}
body{position:fixed;inset:0;-webkit-text-size-adjust:100%;-webkit-user-select:none;user-select:none}
#gameContainer{width:100%;height:100%;height:100dvh;overflow:hidden;touch-action:none}
.screen{overflow:hidden!important;overscroll-behavior:none!important;touch-action:none!important;max-height:100dvh}
.screen *{overscroll-behavior:none}
#ahNativeSplash{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;overflow:hidden;background:radial-gradient(ellipse at 50% 34%,#293943 0%,#111b22 52%,#080d12 100%);color:#f4f0e8;font-family:Arial,sans-serif;opacity:1;visibility:visible;transition:opacity .75s ease,visibility .75s ease}
#ahNativeSplash.ah-splash-out{opacity:0;visibility:hidden;pointer-events:none}
#ahNativeSplash .ah-splash-glow{position:absolute;width:72vw;height:72vw;max-width:620px;max-height:620px;border-radius:50%;background:#c78d4030;filter:blur(70px);top:8%;left:50%;transform:translateX(-50%)}
#ahNativeSplash .ah-splash-city{position:absolute;left:0;right:0;bottom:0;height:37%;display:flex;align-items:flex-end;justify-content:center;gap:2px;opacity:.72}
#ahNativeSplash .ah-splash-city i{display:block;width:8%;max-width:76px;background:linear-gradient(90deg,#17232b,#34414a 55%,#17232b);border-top:2px solid #8e7650;height:var(--h);position:relative}
#ahNativeSplash .ah-splash-city i:after{content:"";position:absolute;inset:12px 8px;background:repeating-linear-gradient(90deg,#d9ad5b88 0 3px,transparent 3px 12px),repeating-linear-gradient(0deg,transparent 0 13px,#d9ad5b66 13px 16px)}
#ahNativeSplash .ah-splash-road{position:absolute;bottom:0;left:0;right:0;height:10%;background:linear-gradient(#30383b,#101518);border-top:2px solid #b18b50}
#ahNativeSplash .ah-splash-road:after{content:"";position:absolute;top:50%;left:0;right:0;border-top:2px dashed #d8c28a88}
#ahNativeSplash .ah-splash-mark{position:relative;z-index:2;width:86px;height:86px;border:3px solid #b51f32;border-radius:23px;display:grid;place-items:center;transform:rotate(-5deg);box-shadow:0 0 45px #b51f3244,inset 0 0 22px #b51f3222;background:#101820}
#ahNativeSplash .ah-splash-mark b{font:900 39px/1 Impact,'Arial Black',sans-serif;letter-spacing:-3px;color:#f5f1e9;transform:rotate(5deg)}
#ahNativeSplash .ah-splash-name{position:relative;z-index:2;margin-top:25px;text-align:center;font:900 clamp(34px,9vw,54px)/.86 Impact,'Arial Black',sans-serif;letter-spacing:1px;text-shadow:0 5px 25px #000}
#ahNativeSplash .ah-splash-name span{display:block;color:#d9aa55;margin-top:5px}
#ahNativeSplash .ah-splash-tag{position:relative;z-index:2;margin-top:17px;font:700 9px Arial,sans-serif;letter-spacing:4px;color:#b9c3c4}
#ahNativeSplash .ah-splash-loader{position:relative;z-index:2;margin-top:34px;width:min(64vw,250px);height:3px;background:#ffffff25;overflow:hidden}
#ahNativeSplash .ah-splash-loader i{display:block;width:38%;height:100%;background:#d9aa55;box-shadow:0 0 12px #d9aa55;animation:ahNativeLoad 1.5s ease-in-out infinite}
@keyframes ahNativeLoad{0%{transform:translateX(-110%)}100%{transform:translateX(370%)}}
@media(prefers-reduced-motion:reduce){#ahNativeSplash .ah-splash-loader i{animation:none;width:100%}}
</style>`;

const splashMarkup = `
<div id="ahNativeSplash" role="status" aria-label="American Hood loading">
  <div class="ah-splash-glow"></div>
  <div class="ah-splash-city"><i style="--h:42%"></i><i style="--h:68%"></i><i style="--h:51%"></i><i style="--h:82%"></i><i style="--h:59%"></i><i style="--h:73%"></i><i style="--h:46%"></i><i style="--h:63%"></i><i style="--h:39%"></i></div>
  <div class="ah-splash-road"></div>
  <div class="ah-splash-mark"><b>AH</b></div>
  <div class="ah-splash-name">AMERICAN <span>HOOD</span></div>
  <div class="ah-splash-tag">THE CITY IS YOURS</div>
  <div class="ah-splash-loader"><i></i></div>
</div>`;

if (!html.includes('id="ah-native-shell-style"')) {
  html = html.replace("</head>", splashStyle + "\n</head>");
}
if (!html.includes('id="ahNativeSplash"')) {
  html = html.replace("<body>", "<body>" + splashMarkup);
}
if (!html.includes("ah-native-splash-dismiss")) {
  const splashScript = `
<script id="ah-native-splash-dismiss">
(function(){
  function dismiss(){
    var splash=document.getElementById('ahNativeSplash');
    if(!splash)return;
    window.setTimeout(function(){splash.classList.add('ah-splash-out');window.setTimeout(function(){if(splash.parentNode)splash.parentNode.removeChild(splash);},850);},2600);
  }
  if(document.readyState==='complete')dismiss();
  else window.addEventListener('load',dismiss,{once:true});
})();
</script>
`;
  html = html.includes("</body>") ? html.replace("</body>", splashScript + "</body>") : html + splashScript;
}
if (!html.includes('src="./updater.js"')) {
  const scriptTag = '\n<script src="./updater.js"></script>\n';
  html = html.includes("</body>") ? html.replace("</body>", scriptTag + "</body>") : html + scriptTag;
}
await writeFile(indexPath, html);
console.log("Prepared Android-only immersive shell, branded launch splash and native updater");
