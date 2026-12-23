// node tools/forest/probe.mjs "query" "js expression using f" : one value from the running page
import { browser } from './page.mjs';
const b = await browser(); try { const p = await b.open(process.argv[2]); console.log(await p.evaluate(`(async()=>{const f=window.__fa; return JSON.stringify(${process.argv[3]})})()`)); } catch (e) { console.log(String(e)); } finally { await b.done(); } process.exit(0);
