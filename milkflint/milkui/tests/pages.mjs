// Opens every page of MilkUI in a browser, and saves on some: node pages.mjs WEB-PORT SLOWNESS
// KIND (run.py). With SHOTS=FOLDER it keeps a picture of each page.
import { execSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const { chromium } = createRequire(`${root}/milkflint/ui/package.json`)('playwright');
const [port, slowness, kind] = process.argv.slice(2);
const slow = Number(slowness);
const base = `http://127.0.0.1:${port}/milkui/`;
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

let failed = 0;
const check = (what, good, more = '') => {
  console.log(`${good ? 'ok' : 'not ok'} - ${what}${!good && more ? `\n    ${more}` : ''}`);
  if (!good) failed++;
};
const sh = (command) => execSync(`${process.env.SSH} "${command.replaceAll('"', '\\"').replaceAll('$', '\\$')}"`, { encoding: 'utf8' }).trim();
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const until = async (f) => {
  for (let i = 0; i < 30 * slow; i++) {
    try {
      if (f()) return true;
    } catch {
      // the network of the router restarts
    }
    await wait(1000);
  }
  return false;
};

const features = resolve(root, 'milkflint/ui/src/features');
const ids = readdirSync(features, { withFileTypes: true }).flatMap((d) => {
  if (!d.isDirectory()) return [];
  try {
    const id = /\bid: '([^']+)'/.exec(readFileSync(`${features}/${d.name}/feature.ts`, 'utf8'))?.[1];
    return id === undefined ? [] : [id];
  } catch {
    return [];
  }
});

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1300, height: 1000 }, colorScheme: 'dark' });
context.setDefaultTimeout(25000 * slow);
const page = await context.newPage();
page.on('pageerror', (e) => check('no exception', false, e.message));
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForURL(/\/milkui\//);
await page.locator('input[type=password]').first().fill(process.env.PASSWORD);
await page.keyboard.press('Enter');
await page.getByRole('heading', { name: 'Home' }).first().waitFor();
const session = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
await context.addInitScript((j) => {
  const v = JSON.parse(j);
  for (const k in v.l) localStorage[k] ??= v.l[k];
  for (const k in v.s) sessionStorage[k] ??= v.s[k];
}, session);

const menu = (await page.locator('nav').first().innerText()).replace(/\s+/g, ' ');
check('the menu has no display page', !/LCD/.test(menu), menu);

const queue = [...ids];
const sorted = { open: 0, notForIt: [], needPackage: [] };
await Promise.all(
  Array.from({ length: slow > 1 ? 1 : 3 }, async () => {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      const p = await context.newPage();
      let error = '';
      p.on('pageerror', (e) => (error = `exception: ${e.message.slice(0, 200)}`));
      try {
        await p.goto(`${base}#/${id}`);
        await p.locator('main').waitFor();
        await p.waitForTimeout(3500 * slow);
        const text = await p.evaluate(() => document.querySelector('main')?.innerText.replace(/\s+/g, ' ') ?? '');
        error ||= /Couldn.t (?:load|read)[^.]{0,130}|Something went wrong.{0,100}|Access denied.{0,60}/.exec(text)?.[0] ?? (text.length < 40 ? 'an empty page' : '');
        error ||= /.{0,40}(?:Milk-?Flint|Flint ?[24]|BE14000|MT79\d\d).{0,40}/i.exec(text)?.[0] ?? '';
        if (/Not for this router/.test(text)) sorted.notForIt.push(id);
        else if (/isn.t installed|not installed/.test(text)) sorted.needPackage.push(id);
        else sorted.open++;
        if (shots) await p.screenshot({ path: `${shots}/${id}.png` });
      } catch (e) {
        error = e.message.slice(0, 200);
      }
      if (error) check(`${id} opens`, false, error);
      await p.close();
    }
  }),
);
check(`${sorted.open} pages open, ${sorted.needPackage.length} offer a package (${sorted.needPackage.join(' ')}), ${sorted.notForIt.length} do not fit (${sorted.notForIt.join(' ')})`, sorted.open >= 20);

const saves = {
  // the name of the network, on the radio itself
  wifi: async () => {
    await page.goto(`${base}#/wifi`);
    await page.getByRole('textbox', { name: 'Network name' }).first().fill('Milk test');
    await page.getByRole('button', { name: 'Save & apply' }).click();
    check('the radio has the new name', await until(() => sh('iwinfo').includes('Milk test')));
    check('and nothing waits to be saved', await until(() => sh('uci changes') === ''));
  },
  ap: async () => {
    await page.goto(`${base}#/time`);
    check('an access point has no DHCP or firewall started', sh('pidof dnsmasq odhcpd; nft list tables; true') === '', sh('ps w; nft list tables').slice(-1500));
  },
  pages: router,
};

async function router() {
  // a VLAN, from the page to the network card, and away again
  const lan = sh('uci -q get network.@device[0].ports').split(' ')[0];
  await page.goto(`${base}#/vlans`);
  await page.getByRole('button', { name: 'Add VLAN' }).click();
  const dialog = page.getByRole('dialog');
  const port1 = dialog.locator('button[aria-pressed]').filter({ hasText: /^LAN/ }).first();
  await port1.click();
  await port1.click();
  await dialog.getByRole('button', { name: 'Create VLAN' }).click();
  await dialog.waitFor({ state: 'hidden' });
  check('a VLAN has its port', await until(() => sh('ls /sys/class/net/br-vlan10/brif').split('\n').includes(`${lan}.10`)));
  check('and hands out addresses', await until(() => sh('cat /var/etc/dnsmasq.conf.*').includes('192.168.10.100')));
  check('and has its firewall zone', await until(() => sh('nft list ruleset').includes('chain input_vlan10')));
  await page.reload();
  await page.getByRole('button', { name: /Delete/ }).first().click();
  await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button', { name: /Delete/ }).click();
  check('it goes without a trace', await until(() => !sh('ls /sys/class/net; uci show network; uci show firewall; uci show dhcp; uci show milkui').includes('vlan10')));

  // the start page, from the page
  await page.goto(`${base}#/luci-access`);
  await page.getByRole('combobox', { name: 'Start page' }).click();
  await page.getByRole('option', { name: 'LuCI' }).click();
  check('the page makes LuCI the start page', await until(() => sh('uci -q get milkui.luci.start') === 'luci' && !sh('uci show uhttpd').includes('milkui')));
  await page.getByText('opens LuCI').first().waitFor();
  await page.getByRole('combobox', { name: 'Start page' }).click();
  await page.getByRole('option', { name: 'MilkUI' }).click();
  check('and MilkUI again', await until(() => sh('uci -q get uhttpd.main.index_page').startsWith('milkui.html')));

  await page.goto(`${base}#/upgrade`);
  await page.getByText('firmware selector of OpenWrt').waitFor();
  const links = await page.locator('main a[href^=http]').evaluateAll((all) => all.map((a) => a.href));
  check('Upgrade links to OpenWrt only', links.every((l) => l.includes('openwrt.org')), links.join(' '));
}

try {
  await saves[kind]();
  // the automatic undo waits for the page: a restart before that takes the change back
  check('the last change is confirmed', await until(() => !(JSON.parse(sh('ubus call milkui.undo status')).left > 0)));
} catch (e) {
  check('the pages save', false, e.message.split('\n').slice(0, 3).join(' '));
  if (shots) await page.screenshot({ path: `${shots}/failed.png` });
}
await browser.close();
process.exit(failed ? 1 : 0);
