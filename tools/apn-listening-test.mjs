// Run python3 research/sounds/scripts/apn_listen.py --trial cover first.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { acquireChromeSlot, GPU_ARGS, assertGpu } from './chrome-lock.mjs';

const files = process.argv.slice(2);
if (!files.length) files.push('build/iteration-04/apn-radiation/listen.html');
const release = await acquireChromeSlot();
let browser;
try {
  browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: GPU_ARGS });
  for (const file of files) {
    const page = await browser.newPage();
    await assertGpu(page);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url())) errors.push('external request'); });
    await page.setOfflineMode(true);
    await page.setViewport({ width: 320, height: 680, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const url = pathToFileURL(resolve(file));
    await page.goto(url.href);
    const { trial, count, controls } = await page.evaluate(() => ({
      trial: CANDIDATE, count: DATA.length, controls: DATA.filter(q => q.control).length,
    }));
    assert.equal(controls, trial === 'cover' ? 0 : count/5);
    assert.ok(count >= 5);
    assert.ok(await page.evaluate(() => DATA.every(q =>
      conditionOrder(q).sort().join() === [CANDIDATE,'stock'].join() &&
      q.a.startsWith('data:audio/wav;base64,') && q.b.startsWith('data:audio/wav;base64,') &&
      (q.a === q.b) === q.control)));
    assert.ok(await page.$eval('#results', el => el.classList.contains('hidden')));
    const tap = async selector => {
      await page.$eval(selector, el => el.scrollIntoView({block:'center'}));
      await page.tap(selector);
    };
    await tap('#playA');
    await page.waitForFunction(() => playing?.side === 'A' && player.currentTime > .04);
    await tap('#playB');
    await page.waitForFunction(() => playing?.side === 'B' && player.currentTime > .04);
    await tap('#stop');
    assert.ok(await page.evaluate(() => player.paused));
    await tap('[data-vote=A]');
    await page.type('#note', 'First impression');
    await page.reload();
    assert.equal(await page.$eval('#note', el=>el.value),'First impression');
    for (let i=1;i<count;i++) {
      await tap('#next');
      await tap(i%3===0 ? '[data-vote=tie]' : '[data-vote=B]');
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    }
    await tap('#reveal');
    await page.waitForFunction(()=>state.revealed && !document.querySelector('#results').classList.contains('hidden'));
    const summary = await page.$eval('#results', el=>el.textContent);
    assert.match(summary, trial==='cover' ? /Cover vibration/ : /Longer bearing impacts/);
    assert.ok(!summary.includes('undefined') && !summary.includes('NaN'));
    assert.equal(await page.$$eval('.sum b', x=>x.reduce((n,el)=>n+Number(el.textContent),0)),count-controls);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
    await page.setViewport({ width: 1024, height: 800, isMobile:false,hasTouch:false });
    await page.reload();
    assert.ok(await page.$eval('#results', el => el.textContent.includes('First impression')));
    page.once('dialog', d=>d.accept());
    await page.click('#results button');
    await page.waitForFunction(()=>!state.revealed && !Object.keys(state.votes).length);
    assert.deepEqual(errors,[]);
    console.log(trial, count, 'pairs, local audio, votes, notes, reveal and reset passed');
    await page.close();
  }
} finally {
  await browser?.close();
  release();
}
