// Zoom buttons of the map, and in the edit form: a tap moves the spot. Without scripts the map is a picture.
'use strict';
for (const box of document.querySelectorAll('.map')) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = box.querySelector('svg'), tiles = box.querySelector('.tiles'), area = box.querySelector('.area');
  const [W, H] = [svg.viewBox.baseVal.width, svg.viewBox.baseVal.height];
  const edit = 'edit' in box.dataset;
  const inLat = edit && document.getElementById('lat'), inLng = edit && document.getElementById('lng');
  let lat = +box.dataset.lat, lng = +box.dataset.lng, zoom = +box.dataset.zoom;

  const size = () => 256 * 2 ** zoom;
  const x = (v) => (v + 180) / 360 * size();
  const y = (v) => (1 - Math.asinh(Math.tan(v * Math.PI / 180)) / Math.PI) / 2 * size();

  function draw() {
    const left = x(lng) - W / 2, top = y(lat) - H / 2, list = [];
    for (let i = Math.floor(left / 256); i <= Math.floor((left + W) / 256); i++) {
      for (let j = Math.floor(top / 256); j <= Math.floor((top + H) / 256); j++) {
        const t = document.createElementNS(NS, 'image');
        for (const [k, v] of Object.entries({ href: `https://tile.openstreetmap.org/${zoom}/${i}/${j}.png`, x: i * 256 - left, y: j * 256 - top, width: 256.5, height: 256.5 })) t.setAttribute(k, v);
        list.push(t);
      }
    }
    tiles.replaceChildren(...list);
    area.setAttribute('r', 100 * size() / (40075016.7 * Math.cos(lat * Math.PI / 180)));
  }

  box.querySelector('.zoom').hidden = false;
  for (const b of box.querySelectorAll('[data-zoom-by]')) b.addEventListener('click', () => { zoom = Math.min(17, Math.max(6, zoom + +b.dataset.zoomBy)); draw(); });
  if (!edit) continue;

  box.dataset.ready = '';
  document.querySelector('.hint').hidden = false;
  svg.addEventListener('click', (e) => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const px = x(lng) + p.x - W / 2, py = y(lat) + p.y - H / 2;
    lng = Math.round((px / size() * 360 - 180) * 1000) / 1000;
    lat = Math.round(Math.atan(Math.sinh(Math.PI * (1 - 2 * py / size()))) * 180 / Math.PI * 1000) / 1000;
    inLat.value = lat; inLng.value = lng;
    draw();
  });
  const typed = () => {
    const a = parseFloat(inLat.value.replace(',', '.')), b = parseFloat(inLng.value.replace(',', '.'));
    if (a > 48 && a < 56 && b > 13 && b < 25) { lat = a; lng = b; draw(); }
  };
  inLat.addEventListener('change', typed); inLng.addEventListener('change', typed);
}
