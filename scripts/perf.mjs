import { spawn } from "node:child_process";
import puppeteer from "puppeteer-core";

const PORT = 4174;
const SECONDS = Number(process.argv[2] ?? 20);
const CHROME = process.env.CHROME ?? "/usr/bin/chromium";
const GPU = process.env.GPU === "1";

const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { stdio: "ignore" });
await new Promise((r) => setTimeout(r, 1500));

const args = ["--no-sandbox", "--ignore-gpu-blocklist", "--disable-frame-rate-limit", "--disable-gpu-vsync"];
args.push(...(GPU ? ["--use-angle=gl-egl", "--enable-gpu"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args });
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900 });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: "networkidle0" });
  const result = await page.evaluate(async (seconds) => {
    const { game, perf } = window.hydra;
    const s = game.s;
    s.markupUnlocked = true;
    s.ord = 98765432;
    s.succAuto = 300;
    s.limAuto = 300;
    s.op = 1e5;
    await new Promise((r) => setTimeout(r, 1500));
    perf.reset();
    const stop = performance.now() + seconds * 1000;
    let duels = 0;
    while (performance.now() < stop) {
      await new Promise((r) => setTimeout(r, 900));
      if (duels++ % 4 === 0) game.duel("hercules");
      if (duels % 9 === 0) {
        game.markup();
        s.ord = 98765432;
      }
    }
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return { ...perf.stats(), renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown", ord: s.ord };
  }, SECONDS);
  const f = (x) => x.toFixed(2);
  console.log(`renderer    ${result.renderer}`);
  console.log(`frames      ${result.frames} in ${SECONDS} s`);
  console.log(`frame time  p50 ${f(result.frameP50)} ms   p99 ${f(result.frameP99)} ms`);
  console.log(`script time p50 ${f(result.workP50)} ms   p99 ${f(result.workP99)} ms`);
} finally {
  await browser.close();
  server.kill();
}
