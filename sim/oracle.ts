import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { LANDMARKS, ORACLE } from "../src/config";
import { html } from "../src/math/extended";
import { tape, tapeFloor } from "../src/math/tape";
import { campaign, guards, summary } from "./oracle/campaign";
import { closure, needs, timing } from "./oracle/checks";
import { build, clone, hours, tutorial } from "./oracle/core";
import { pool } from "./oracle/pool";

const at = process.argv.indexOf("--out");
const OUT = at > 0 ? process.argv[at + 1] : null;
const lines: string[] = [];
const quiet = process.argv.includes("--quiet");
const log = (s: string): void => {
  lines.push(s);
  if (!quiet) console.log(s);
};

const start = tutorial(log);

if (process.argv.includes("--matrix")) {
  const budgets = (process.env["STATES"] ?? "12,24,45").split(",").map(Number);
  const dones = (process.env["DONE"] ?? "000000").split(",").map((d) => d.split("").map(Number));
  const list = (process.env["CH"] ?? "1,2,3,4,5,6").split(",").map(Number);
  const halts = Number(process.env["HALTS"] ?? 0);
  for (const budget of budgets)
    for (const done of dones)
      for (const c of list) {
        const x = clone(start.o);
        x.states = budget;
        x.halts = halts;
        x.completions = done.slice();
        const t0 = Date.now();
        const tries = await pool.attempt(x, c, [0, 0, 0]);
        log(`S${budget} H${halts} ${done.join("")} ${summary(c, x, tries, [0, 0, 0])} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
        if (process.env["TOP"]) for (const y of tries.slice(0, Number(process.env["TOP"]))) log(`      ${build(y.p)} ${y.how} ${hours(y.sec)}`);
      }
  if (OUT) writeFileSync(OUT, `${lines.join("\n")}\n`);
  await pool.close();
  process.exit(0);
}

log(`\nLandmarks on the ${ORACLE.maxTape}-cell tape (${tape(ORACLE.maxTape).length} entries): ${LANDMARKS.map((l) => `${l.name} ${l.cells} cells #${tapeFloor(ORACLE.maxTape, l.term) + 1}`).join(", ")}`);
log(`Tapes: ${[4, 5, 6, 7, 8, 9, 10].map((s) => `L(${s}) ${tape(s).length}`).join(", ")}; ceiling ${html(tape(ORACLE.maxTape)[tape(ORACLE.maxTape).length - 1]).replace(/<[^>]+>/g, "")}\n`);
const run = await campaign(clone(start.o), start.sec, log);
const programmed = run.t - start.sec;
log(`\nChallenges done at ${hours(run.t)} (programmed part ${hours(programmed)}); halts ${run.o.halts}`);
log(guards(run.steps));
const final = await closure(run.o, log);
if (!process.argv.includes("--fast")) {
  await timing(run.steps, log);
  await needs(run.steps, log);
}
log(`\nPacing: tutorial ${hours(start.sec)}, Challenges and Halts ${hours(programmed)}, closing run ${hours(final)}, programmed part ${hours(programmed + final)}`);
if (OUT) {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, `${lines.join("\n")}\n`);
}
await pool.close();
