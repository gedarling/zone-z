// Runs test pages one after another in a single browser, each in a fresh frame. many.ps1 adds PAGES.
// The browser prints this page once it has loaded, and a frame left open keeps it from finishing.
const hold = document.createElement('iframe');
hold.hidden = true;
document.body.append(hold);
hold.contentDocument.open();

const soon = () => new Promise(done => setTimeout(done, 10));
const frames = async n => { while (n--) await new Promise(done => requestAnimationFrame(done)); };

async function run({ name, url }) {
  console.log(`RUN ${name}`);
  localStorage.clear();
  sessionStorage.clear();
  const frame = document.createElement('iframe');
  frame.src = url;
  document.body.append(frame);
  const text = () => frame.contentDocument.getElementById('out')?.textContent || '';
  const error = () => frame.contentDocument.documentElement?.getAttribute('data-error');
  // A suite that waits for something sets `busy` until it is done. The rest finish as they load.
  for (let quiet = 0; quiet < 300; quiet++) {
    if (frame.contentDocument.readyState === 'complete' && !frame.contentWindow.busy && text()) break;
    if (frame.contentWindow.busy) quiet = 0;
    await soon();
  }
  await frames(3); // the game has to go on drawing without errors
  const result = [text() || 'no output', error() ? `ERROR ${error()}` : ''].filter(Boolean).join('\n');
  frame.remove();
  return result;
}

(async () => {
  for (const page of PAGES) {
    const pre = document.createElement('pre'), began = performance.now();
    try { pre.textContent = await run(page); } catch (e) { pre.textContent = `ERROR ${e.message}`; }
    pre.title = ((performance.now() - began) / 1000).toFixed(1); // seconds it took
    document.body.append(pre);
  }
  hold.contentDocument.close();
})();
