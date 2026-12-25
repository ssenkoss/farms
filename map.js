// The current screenshot covers X -1814..-858, Z 5374..6238 (1 px = 1 block).
// Positive Z points south.
const atlas = { x: -1814, z: 5374, w: 956, h: 864 };
let terrain, terrainLoad, mapObserver, drawPending = false;
let mapWorld = "overworld";
let pinsVisible = true;

// Visual centers of buildings on the current screenshot, in world X/Z and
// sheet pixels. Other farms use their exact X/Z from the catalog.
const buildingCenters = {
  1797275017673: [-1107, 5642, 719, 250], // Bamboo
  1797272135913: [-1233, 5839, 582, 468], // Sea pickles
  1797271040934: [-1199, 5839, 623, 475], // Turtles
  1797270400541: [-1022, 5641, 799, 282], // Moss island
  1797269921646: [-1115, 5748, 700, 379], // Dripstone
  1797263902121: [-1170, 5903, 641, 540], // Resin
  1795810763920: [-1395, 5619, 406, 242], // Snow
  1795807135657: [-1349, 5646, 449, 271], // Bone meal
  1795807125315: [-1444, 5737, 333, 353], // Sugar cane
  1795806483244: [-1090, 5670, 710, 299], // Tree farm
  1795806468813: [-1298, 5452, 510, 79], // Rooted dirt
  1795806438275: [-1500, 5539, 302, 169], // Cobblestone
  1795806401731: [-1022, 5985, 792, 567], // Portal array
  1795806310341: [-1466, 5646, 337, 259], // Wool
  1795802031000: [-1010, 5700, 803, 329], // Moss platform
  1795802015986: [-1124, 5555, 687, 174], // Oak
};

function mapPoint(f, index) {
  const point = { x: +f.x, z: +f.z, index };
  const center = buildingCenters[f.id];
  if (dimKind(f.dim) === "overworld" && center && center[0] === point.x && center[1] === point.z) {
    point.x = atlas.x + center[2];
    point.z = atlas.z + center[3];
    point.building = true;
  }
  return point;
}

function availableWorlds() {
  return new Set(farms.map((f) => dimKind(f.dim)));
}

// Keep original blocks intact. Decode and join the four images just once per visit.
function loadTerrain() {
  if (terrainLoad) return terrainLoad;
  const paths = ["assets/map-nw.webp", "assets/map-ne.webp", "assets/map-sw.webp", "assets/map-se.webp"];
  terrainLoad = Promise.all(
    paths.map(async (path) => {
      const tile = new Image();
      tile.src = path;
      await tile.decode();
      return tile;
    }),
  ).then((tiles) => {
    const sheet = document.createElement("canvas");
    sheet.width = atlas.w;
    sheet.height = atlas.h;
    const hw = atlas.w / 2,
      hh = atlas.h / 2;
    const ctx = sheet.getContext("2d", { willReadFrequently: true });
    tiles.forEach((tile, i) => ctx.drawImage(tile, (i % 2) * hw, Math.floor(i / 2) * hh));
    terrain = sheet;
  });
  return terrainLoad;
}

// A black pixel is an unmapped block. It is not evidence that a farm is missing.
function onTerrain(p) {
  const x = Math.floor(p.x - atlas.x),
    z = Math.floor(p.z - atlas.z);
  if (x < 0 || z < 0 || x >= atlas.w || z >= atlas.h) return false;
  if (!terrain) return true;
  try {
    const [r, g, b] = terrain.getContext("2d").getImageData(x, z, 1, 1).data;
    return Boolean(r || g || b);
  } catch {
    // Browsers may restrict reading raw pixels from separate local files.
    return true;
  }
}

function shortName(f) {
  const names = {
    бамбука: "Бамбук",
    "морских огурцов": "Морские огурцы",
    черепах: "Черепахи",
    мха: "Мох",
    капельников: "Капельники",
    смолы: "Смола",
    базальта: "Базальт",
    земли: "Земля",
    снега: "Снег",
    "мангрового дерева": "Мангры",
    мёда: "Мёд",
    сот: "Соты",
    "костной муки": "Костная мука",
    тростника: "Тростник",
    "кожи и еды": "Кожа и еда",
    "7 видов дерева": "7 видов дерева",
    "корнистой земли": "Корнистая земля",
    булыжника: "Булыжник",
    "золота / опыта": "Золото и опыт",
    рейдов: "Рейды",
    шерсти: "Шерсть",
    "визер-черепов": "Визер-черепа",
    "обсидиана на 2-х игроках": "Обсидиан",
    "визер роз": "Визер-розы",
    "тёмного / бледного дуба": "Тёмный и бледный дуб",
    "золота на 2-х игроках": "Золото на двоих",
  };
  return names[f.name.toLowerCase().replace(/^ферма /, "")] || f.name;
}

// Place a label only when it clears other labels, pins and map controls.
function placeNames(markers, groups, viewWidth, viewHeight) {
  const boxes = [
    { left: 0, right: 56, top: 0, bottom: 78 },
    { left: viewWidth - 64, right: viewWidth, top: 0, bottom: 175 },
    { left: 0, right: 240, top: viewHeight - 52, bottom: viewHeight },
    ...groups.map((g) => ({ pin: g, left: g.px - 16, top: g.py - 16, right: g.px + 16, bottom: g.py + 16 })),
  ];
  if (document.querySelector("#mapView.expanded")) {
    const top = window.innerWidth > 520 ? 0 : viewHeight - 112;
    boxes.push({ left: viewWidth / 2 - 195, right: viewWidth / 2 + 195, top, bottom: top + 64 });
  }
  const pending = [...markers.children].map((marker, i) => {
    const label = marker.querySelector(".pin-label");
    return { label, group: groups[i], width: label?.offsetWidth, height: label?.offsetHeight };
  });
  for (const { label, group, width: w, height: h } of pending) {
    if (!label) continue;
    const options = [
      [-w / 2, -h - 15],
      [14, -h / 2],
      [-w - 14, -h / 2],
      [-w / 2, 15],
    ];
    for (const [dx, dy] of options) {
      const left = group.px + dx,
        top = group.py + dy,
        right = left + w,
        bottom = top + h;
      if (left < 5 || right > viewWidth - 5 || top < 4 || bottom > viewHeight - 4) continue;
      if (
        boxes.some(
          (b) =>
            b.pin !== group &&
            left < b.right + 3 &&
            right > b.left - 3 &&
            top < b.bottom + 3 &&
            bottom > b.top - 3,
        )
      )
        continue;
      boxes.push({ left, top, right, bottom });
      label.style.cssText = `visibility:visible;transform:translate(${dx}px,${dy}px)`;
      break;
    }
  }
}

function renderMap(list, farms, focusId) {
  const root = document.getElementById("mapView");
  mapObserver?.disconnect();

  // An empty search must never silently switch the selected dimension.
  const names = { overworld: "Верхний мир", nether: "Незер", end: "Энд", other: "Другой мир" };
  const available = availableWorlds();
  const worlds = Object.keys(names).filter((key) => available.has(key));
  if (!worlds.length) {
    root.innerHTML = '<div class="map-empty">Нет ферм для отображения на карте</div>';
    return;
  }
  const overworld = mapWorld === "overworld";
  const points = [];
  farms.forEach((f, index) => {
    if (unknownX(f) || !String(f.x ?? "").trim() || !String(f.z ?? "").trim()) return;
    if (Number.isFinite(+f.x) && Number.isFinite(+f.z)) points.push(mapPoint(f, index));
  });

  // The list also includes farms whose coordinates are incomplete.
  const photo = (f) =>
    f.cover ? `<img src="${esc(imgUrl(f.cover))}" alt="" draggable="false">` : block(mapWorld, 23);
  const rows = farms
    .map((f, i) => {
      const point = points.find((p) => p.index === i);
      const location = point ? `X ${esc(f.x)} · Z ${esc(f.z)}` : "Координаты неполные";
      return `<div class="map-row" data-row="${i}">
      <button class="map-name" data-farm="${esc(f.id)}" data-index="${i}" title="${point ? "Показать на карте" : "Открыть ферму"}">
        <span class="map-img">${photo(f)}</span>
        <span><strong>${esc(f.name)}</strong><small>${location}</small><small class="map-note" hidden></small></span>
      </button>
      <button class="map-go" data-open="${i}" aria-label="Открыть — ${esc(f.name)}">${icon("arrowRight", 17)}</button>
    </div>`;
    })
    .join("");
  root.innerHTML = `
    <div class="map-toolbar">
      <div class="map-tabs">${worlds
        .map(
          (key) => `
        <button data-world="${key}" aria-pressed="${key === mapWorld}">${block(key, 22)}${names[key]} <b>${list.filter((f) => dimKind(f.dim) === key).length}</b></button>`,
        )
        .join("")}</div>
    </div>
    <div class="map-layout">
      <div class="map-viewport map-${mapWorld}" tabindex="0" role="region" aria-label="Карта ферм. Перемещение стрелками, масштаб клавишами плюс и минус. Home показывает все фермы.">
        <canvas aria-hidden="true" class="map-terrain"></canvas>
        <div class="map-labels" aria-hidden="true"></div>
        <div class="map-markers"></div>
        <div class="map-north" aria-label="Север">С<i></i></div>
        <div class="map-info"><span class="map-scale"></span><span class="map-position"></span></div>
        <div class="map-zoom">
          <button class="map-expand" aria-label="Развернуть карту" title="Развернуть карту">${icon("maximize", 18)}</button>
          <button class="map-eye" aria-label="Метки" title="Скрыть или показать метки" aria-pressed="${pinsVisible}">${icon("eye", 19)}</button>
          <button data-zoom="1.6" aria-label="Приблизить">${icon("plus")}</button>
          <button data-zoom="0.625" aria-label="Отдалить">${icon("minus")}</button>
        </div>
        <div class="map-tip" hidden></div>
      </div>
      <div class="map-list">
        <div class="map-head">
          <div class="map-caption"></div>
        </div>${rows}</div>
    </div>`;
  const find = (selector) => root.querySelector(selector);
  const view = find(".map-viewport");
  const markers = find(".map-markers");
  const tip = find(".map-tip");
  const sidebar = find(".map-list");
  const canvas = find(".map-terrain");
  const ctx = canvas.getContext("2d");
  const caption = find(".map-caption");
  const position = find(".map-position");
  const eye = find(".map-eye");
  const expand = find(".map-expand");
  function showPins(value) {
    pinsVisible = value;
    eye.setAttribute("aria-pressed", value);
    markers.hidden = !value;
    tip.hidden = true;
  }
  showPins(pinsVisible);
  eye.onclick = () => showPins(!pinsVisible);
  function sizeIcon() {
    const expanded = root.classList.contains("expanded");
    expand.innerHTML = icon(expanded ? "close" : "maximize", 19);
    expand.title = expanded ? "Свернуть карту" : "Развернуть карту";
    expand.setAttribute("aria-label", expand.title);
  }
  sizeIcon();
  expand.onclick = () => {
    root.classList.toggle("expanded");
    sizeIcon();
    view.focus({ preventScroll: true });
  };
  root.querySelectorAll("[data-world]").forEach((button) => {
    button.onclick = () => {
      mapWorld = button.dataset.world;
      render();
      find('.map-tabs [aria-pressed="true"]').focus({ preventScroll: true });
    };
  });
  sidebar.onclick = (event) => {
    const button = event.target.closest(".map-row button");
    if (!button) return;
    const index = Number(button.dataset.index ?? button.dataset.open);
    const point = points.find((p) => p.index === index);
    if (!point || button.hasAttribute("data-open")) return openFarm(farms[index].id);
    showPins(true);
    frame([point]);
    find(".map-marker.map-selected")?.focus({ preventScroll: true });
    if (view.getBoundingClientRect().top < 65) view.scrollIntoView({ block: "center" });
  };
  if (!points.length) {
    view.innerHTML = farms.length
      ? '<div class="map-empty">Для этих ферм пока нет точных координат</div>'
      : '<div class="map-empty">В этом мире ничего не найдено</div>';
    caption.textContent = names[mapWorld] + " · " + farms.length;
    if (!farms.length) root.classList.remove("expanded");
    return;
  }

  // When the whole catalog is visible, frame the island around the central plaza.
  // For a small filtered list, fit all results instead of hiding one of them.
  // This keeps remote outposts from shrinking the main base to one dot.
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const count = !overworld || points.length < 5 ? points.length : Math.ceil(points.length * 0.75);
  let core = points;
  let best = Infinity;
  for (const center of points) {
    const near = [...points].sort((a, b) => distance(a, center) - distance(b, center));
    const radius = distance(near[count - 1], center);
    if (radius < best) {
      core = near.slice(0, count);
      best = radius;
    }
  }
  if (overworld && points.length > 12) {
    const island = points.filter((p) => p.x >= -1540 && p.x <= -920 && p.z >= 5420 && p.z <= 5920);
    if (island.length >= points.length / 2) core = island;
  }

  // World axes follow Minecraft conventions, with south (+Z) downwards.
  let x,
    z,
    zoom,
    selected = -1;
  // Refit on rotation unless the player has already moved the camera.
  let autoFrame = null;
  const width = () => view.clientWidth;
  const height = () => view.clientHeight;
  function frame(group, limit = 12) {
    autoFrame = { group, limit };
    const xs = group.map((p) => p.x),
      zs = group.map((p) => p.z);
    const left = Math.min(...xs),
      right = Math.max(...xs);
    const top = Math.min(...zs),
      bottom = Math.max(...zs);
    x = (left + right) / 2 + 0.5;
    z = (top + bottom) / 2 + 0.5;
    selected = group.length === 1 ? group[0].index : -1;
    zoom = Math.min(
      (width() - (width() < 500 ? 82 : 130)) / (right - left || 1),
      (height() - (height() < 500 ? 102 : 128)) / (bottom - top || 1),
      group.length === 1 ? 4 : limit,
    );
    if (zoom > 0) draw();
  }
  function magnify(factor, px = width() / 2, py = height() / 2) {
    autoFrame = null;
    const next = Math.max(0.002, Math.min(32, zoom * factor));
    x += (px - width() / 2) * (1 / zoom - 1 / next);
    z += (py - height() / 2) * (1 / zoom - 1 / next);
    zoom = next;
    scheduleDraw();
  }

  // Draw only the visible part at screen resolution, even at very high zoom.
  function paint(originX, originZ) {
    if (!overworld || !terrain) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.round(width() * ratio),
      h = Math.round(height() * ratio);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = zoom * ratio < 1;
    const left = originX + atlas.x * zoom,
      top = originZ + atlas.z * zoom;
    ctx.drawImage(terrain, left * ratio, top * ratio, atlas.w * zoom * ratio, atlas.h * zoom * ratio);
  }

  // Every pin follows the same transform as the terrain.
  function draw() {
    if (!width() || !height()) return;
    tip.hidden = true;
    tip.classList.remove("map-choices");
    const target = width() < 500 ? 63 : 100;
    const step = Math.max(1, 2 ** Math.round(Math.log2(target / zoom)));
    const size = step * zoom;
    const originX = width() / 2 - x * zoom;
    const originZ = height() / 2 - z * zoom;
    paint(originX, originZ);
    position.textContent = "X " + Math.floor(x) + "   Z " + Math.floor(z);
    view.style.setProperty("--map-size", size + "px");
    view.style.setProperty("--map-x", (originX % size) + "px");
    view.style.setProperty("--map-z", (originZ % size) + "px");
    let labels = "";
    for (let px = originX % size; px < width() - 103; px += size) {
      if (px > 42) labels += `<span style="left:${px}px">X ${Math.round((px - originX) / zoom)}</span>`;
    }
    for (let py = originZ % size; py < height() - 40; py += size) {
      if (py > 32) labels += `<span style="top:${py}px">Z ${Math.round((py - originZ) / zoom)}</span>`;
    }
    const offSheet = x < atlas.x || x >= atlas.x + atlas.w || z < atlas.z || z >= atlas.z + atlas.h;
    find(".map-labels").innerHTML = overworld && terrain && !offSheet ? "" : labels;
    const scale = find(".map-scale");
    scale.style.width = size + "px";
    scale.textContent = step + " бл.";

    // Close positions share a numbered marker. Clicking it zooms to the group.
    const groups = [];
    // A selected building anchors its own group, even at small scales.
    const ordered =
      selected < 0
        ? points
        : [...points].sort((a, b) => Number(b.index === selected) - Number(a.index === selected));
    for (const p of ordered) {
      const px = originX + (p.x + 0.5) * zoom,
        py = originZ + (p.z + 0.5) * zoom;
      if (px < 10 || px > width() - 10 || py < 10 || py > height() - 10) continue;
      const nearby = groups.find((g) => Math.hypot(px - g.px, py - g.py) < 31);
      if (nearby) nearby.items.push(p);
      else groups.push({ px, py, items: [p] });
    }
    markers.innerHTML = groups
      .map(({ px, py, items }, index) => {
        const active = items.find((p) => p.index === selected);
        const p = active || items[0],
          farm = farms[p.index];
        const broken = items.some((item) => farms[item.index].reports?.length);
        const label = items.length > 1 ? `Приблизить группу из ${items.length} ферм` : farm.name;
        const content =
          items.length > 1
            ? `<b>${items.length}</b>`
            : `<i></i><span class="pin-label">${esc(shortName(farm))}</span>`;
        return `<button class="map-marker ${active ? "map-selected" : ""} ${broken ? "map-broken" : ""}"
        data-group="${index}" data-size="${items.length}" aria-label="${esc(label)}"
        style="left:${px}px;top:${py}px">${content}</button>`;
      })
      .join("");
    placeNames(markers, groups, width(), height());
    for (const marker of markers.children) {
      const { px, py, items } = groups[marker.dataset.group];
      const positionTip = () => {
        tip.hidden = false;
        tip.style.left =
          Math.max(8, Math.min(width() - tip.offsetWidth - 8, px - tip.offsetWidth / 2)) + "px";
        const above = py - tip.offsetHeight - 25;
        tip.style.top = (above > 4 ? above : Math.min(height() - tip.offsetHeight - 8, py + 22)) + "px";
      };
      marker.onmouseenter = marker.onfocus = () => {
        tip.classList.remove("map-choices");
        const farm = farms[items[0].index];
        if (items.length === 1) {
          tip.innerHTML = `<div class="map-preview">${photo(farm)}<div>${esc(farm.name)}<small>${items[0].building ? "Точка из карточки · " : ""}X ${esc(farm.x)} · Y ${esc(farm.y)} · Z ${esc(farm.z)}</small></div></div>`;
        } else tip.textContent = items.map((p) => farms[p.index].name).join(" · ");
        positionTip();
      };
      marker.onmouseleave = marker.onblur = () => {
        if (!tip.classList.contains("map-choices")) tip.hidden = true;
      };
      marker.onclick = () => {
        if (items.length === 1) return openFarm(farms[items[0].index].id);
        const sameSpot = items.every((p) => distance(p, items[0]) === 0);
        if (!sameSpot && zoom < 32) {
          view.focus({ preventScroll: true });
          frame(items, 32);
          return;
        }
        // Stacked farms with identical X/Z can be opened individually.
        tip.innerHTML = items
          .map((p) => `<button data-index="${p.index}">${esc(farms[p.index].name)}</button>`)
          .join("");
        tip.classList.add("map-choices");
        positionTip();
        tip.querySelectorAll("button").forEach((button) => {
          button.onclick = () => openFarm(farms[button.dataset.index].id);
        });
        tip.firstElementChild.focus({ preventScroll: true });
      };
    }
    sidebar.querySelectorAll(".map-name").forEach((button) => {
      button.classList.toggle("map-selected", Number(button.dataset.index) === selected);
    });
  }
  function scheduleDraw() {
    if (drawPending) return;
    drawPending = true;
    requestAnimationFrame(() => {
      drawPending = false;
      draw();
    });
  }

  // Buttons and keyboard controls work independently of touch gestures.
  view.querySelectorAll("[data-zoom]").forEach((button) => {
    button.onclick = () => magnify(+button.dataset.zoom);
  });
  view.onkeydown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const actions = {
      ArrowLeft: () => {
        x -= 80 / zoom;
      },
      ArrowRight: () => {
        x += 80 / zoom;
      },
      ArrowDown: () => {
        z += 80 / zoom;
      },
      ArrowUp: () => {
        z -= 80 / zoom;
      },
      "+": () => magnify(1.6),
      "=": () => magnify(1.6),
      "-": () => magnify(0.625),
      Home: () => frame(points),
      Escape: () => (root.classList.contains("expanded") ? expand.click() : frame(core)),
    };
    if (!Object.hasOwn(actions, event.key)) return;
    event.preventDefault();
    view.focus({ preventScroll: true });
    actions[event.key]();
    if (event.key.startsWith("Arrow")) {
      autoFrame = null;
      draw();
    }
  };
  view.addEventListener(
    "wheel",
    (event) => {
      // Leave page scrolling alone until the user interacts with the map.
      if ((!view.contains(document.activeElement) && !root.classList.contains("expanded")) || event.ctrlKey)
        return;
      event.preventDefault();
      const box = view.getBoundingClientRect();
      magnify(event.deltaY < 0 ? 1.25 : 0.8, event.clientX - box.left, event.clientY - box.top);
    },
    { passive: false },
  );
  // The expanded toolbar sits outside the keyboard-controlled viewport.
  find(".map-toolbar").onkeydown = (event) => {
    if (event.key === "Escape" && root.classList.contains("expanded")) expand.click();
  };

  // Capture the pointer only after moving to preserve normal marker clicks.
  const touches = new Map();
  view.onpointerdown = (event) => {
    if (event.button !== 0 || event.target.closest(".map-zoom,.map-choices")) return;
    touches.set(event.pointerId, { x: event.clientX, z: event.clientY });
    if (event.target === view) {
      tip.hidden = true;
      view.focus({ preventScroll: true });
    }
  };
  view.onpointermove = (event) => {
    const prev = touches.get(event.pointerId);
    if (!prev) {
      const rect = view.getBoundingClientRect();
      const bx = Math.floor(x + (event.clientX - rect.left - width() / 2) / zoom);
      const bz = Math.floor(z + (event.clientY - rect.top - height() / 2) / zoom);
      position.textContent = "X " + bx + "   Z " + bz;
      return;
    }
    const next = { x: event.clientX, z: event.clientY };
    if (!view.classList.contains("map-drag") && distance(prev, next) < 5) return;
    view.setPointerCapture(event.pointerId);
    view.classList.add("map-drag");
    touches.set(event.pointerId, next);
    const other = [...touches.values()].find((p) => p !== next);
    if (other) {
      const box = view.getBoundingClientRect();
      magnify(
        distance(next, other) / Math.max(distance(prev, other), 1),
        (next.x + other.x) / 2 - box.left,
        (next.z + other.z) / 2 - box.top,
      );
    } else {
      autoFrame = null;
      x -= (next.x - prev.x) / zoom;
      z -= (next.z - prev.z) / zoom;
      scheduleDraw();
    }
  };
  view.onpointerup =
    view.onpointercancel =
    view.onlostpointercapture =
      (event) => {
        // Touch devices transfer capture from the pressed thumbnail to the map.
        if (event.type === "lostpointercapture" && event.target !== view) return;
        touches.delete(event.pointerId);
        if (!touches.size) view.classList.remove("map-drag");
      };
  const focus = points.find((p) => farms[p.index].id === focusId);
  frame(focus ? [focus] : core);
  if (focus) find(".map-row[data-row='" + focus.index + "']")?.scrollIntoView({ block: "nearest" });
  caption.textContent = overworld ? "Загрузка местности…" : names[mapWorld] + " · координатная сетка";
  if (overworld)
    loadTerrain()
      .then(() => {
        if (!view.isConnected) return;
        const covered = points.filter(onTerrain);
        caption.textContent = names[mapWorld] + " · " + points.length;
        for (const p of points) {
          if (covered.includes(p)) continue;
          const note = sidebar.querySelector(`[data-row="${p.index}"] .map-note`);
          note.textContent = "Вне снимка";
          note.hidden = false;
          sidebar.append(note.closest(".map-row"));
        }
        draw();
      })
      .catch(() => (caption.textContent = "Снимки недоступны · показана сетка"));
  mapObserver = new ResizeObserver(() => {
    if (!width() || !height()) return;
    if (autoFrame) frame(autoFrame.group, autoFrame.limit);
    else scheduleDraw();
  });
  mapObserver.observe(view);
}
