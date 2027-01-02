// Lets the installed game open without a connection.
// Every launch asks the server for the newest files. The saved copies are only used when it can't be reached,
// so there is no version number to change when the game does.
'use strict';

const CACHE = 'zone-z'; // other sites on the same address have caches too, so leave those alone
const HOME = new URL('./', self.location).href;
const WAIT = 4000; // a connection slower than this counts as none
let offline = false; // decided when the page opens, so its files all come from the same place

const fresh = (url, options) => fetch(url, { cache: 'no-cache', ...options });
const saved = async url => (await caches.open(CACHE)).match(url, { ignoreSearch: true });
const keep = async (url, answer) => (await caches.open(CACHE)).put(url, answer);

// The page lists everything the game needs, so there is no second list to keep up to date.
async function saveAll() {
  const page = await fresh(HOME);
  if (!page.ok) throw new Error('The page could not be saved');
  const files = [...(await page.clone().text()).matchAll(/<(?:script|link)[^>]+(?:src|href)="([^":]+)"/g)].map(m => new URL(m[1], HOME).href);
  await (await caches.open(CACHE)).addAll(files.map(f => new Request(f, { cache: 'no-cache' })));
  await keep(HOME, page);
}

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(saveAll()); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function openPage(e) {
  try {
    const page = await fresh(HOME, { signal: AbortSignal.timeout(WAIT) });
    if (!page.ok) throw new Error(page.status);
    offline = false;
    e.waitUntil(keep(HOME, page.clone()));
    return page;
  } catch (err) {
    const copy = await saved(HOME);
    if (!copy) throw err;
    offline = true;
    return copy;
  }
}
async function getFile(e) {
  const url = e.request.url;
  if (offline) { const copy = await saved(url); if (copy) return copy; }
  try {
    const file = await fresh(url);
    if (file.ok) e.waitUntil(keep(url, file.clone()));
    return file;
  } catch (err) {
    const copy = await saved(url);
    if (!copy) throw err;
    return copy;
  }
}
self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !url.startsWith(HOME)) return;
  if (e.request.mode !== 'navigate') e.respondWith(getFile(e));
  else if (url === HOME || url === HOME + 'index.html') e.respondWith(openPage(e));
});
