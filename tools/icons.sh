#!/bin/sh
# Redraws the app icons in icons/ from favicon.svg. Run from Git Bash after changing it; needs Chrome.
cd "$(dirname "$0")/.." || exit 1
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
[ -f "$CHROME" ] || CHROME="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
TMP_DIR=$(mktemp -d)
# Name, size, and how much of the icon the jet fills. Phones may crop a maskable icon to a circle, so its jet is smaller.
{ printf '<body><template id="art">'; cat favicon.svg; cat <<'HTML'
</template><script>
(async () => {
  let out = '';
  for (const [name, size, fill] of [['icon-192', 192, 0.94], ['icon-512', 512, 0.94], ['maskable-512', 512, 0.76], ['apple-touch-icon', 180, 0.86]]) {
    const svg = art.content.querySelector('svg').cloneNode(true), jet = svg.querySelector('#jet');
    svg.setAttribute('width', size); svg.setAttribute('height', size);
    jet.setAttribute('transform', `translate(16 16) scale(${fill}) translate(-16 -16) ${jet.getAttribute('transform')}`);
    const img = new Image();
    img.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
    await img.decode();
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d').drawImage(img, 0, 0);
    out += `\n@${name} ${c.toDataURL('image/png').split(',')[1]}\n`;
  }
  document.body.textContent = out;
})();
</script></body>
HTML
} > "$TMP_DIR/icons.html"
"$CHROME" --headless=new --disable-gpu --user-data-dir="$(cygpath -m "$TMP_DIR/browser")" --virtual-time-budget=5000 --dump-dom \
  "file:///$(cygpath -m "$TMP_DIR/icons.html")" 2>/dev/null | grep '^@' | while read -r name data; do
  echo "$data" | base64 -d > "icons/${name#@}.png" && echo "drew icons/${name#@}.png"
done
rm -rf "$TMP_DIR"
