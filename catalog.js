// Catalog state. Personal choices never go into the shared farms.json file.
let page = location.hash === "#map" || document.body.dataset.start === "map" ? "map" : "catalog";
let layout = preference("atlas_layout") === "list" ? "list" : "grid";
let favorites = new Set();
try {
  const saved = JSON.parse(preference("atlas_favorites") || "[]");
  if (Array.isArray(saved)) favorites = new Set(saved);
} catch {}
const sections = { catalog: "Каталог ферм", favorites: "Избранное", map: "Карта ферм" };
const filters = ["worldFilter", "typeFilter", "prioFilter", "order"];
const risk = { low: "Низкий риск", med: "Средний риск", crit: "Критичный риск" };
const featured = [
  1795807135657, 1795806401731, 1795802015986, 1797275017673, 1795806355797, 1795807114626, 1795806438275,
];
let results = [];
let toastTimer;
let sceneIndex = 0;
let currentId;
let photoIndex = 0;

// esc() is defined in database.js

const findFarm = (id) => displayFarm(farms.find((f) => String(f.id) === String(id)));
const photos = (f) => [f.cover, ...(f.noteImgs || [])].filter(Boolean);
const broken = (f) => Boolean(f.reports?.length);
const known = (text) => text && !/^(-|не указан[оа]?)$/i.test(text.trim());
const normalize = (text) => String(text).toLowerCase().replaceAll("ё", "е").trim();

// The owner supplied the missing snow farm coordinate. Leave later database edits intact.
function displayFarm(f) {
  if (!f) return;
  if (+f.id === 1795810763920 && unknownX(f) && +f.z === 5619) {
    return { ...f, x: "-1395", note: f.note.replace(/ \(координата [xх] была скрыта[^)]*\)/i, "") };
  }
  return f;
}

// The clan marked the zero in this one record as a placeholder.
function unknownX(f) {
  return f.x == null || f.x === "" || (Number(f.x) === 0 && /координата [xх] была скрыта/i.test(f.note));
}
function plural(count, one, few, many) {
  if (count % 100 >= 11 && count % 100 <= 14) return many;
  if (count % 10 === 1) return one;
  return count % 10 >= 2 && count % 10 <= 4 ? few : many;
}
function toast(message) {
  const box = $("toast");
  const parent =
    document.querySelector(".form-dialog[open]") || ($("detail").open && $("detail")) || document.body;
  parent.append(box);
  box.textContent = message;
  box.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("visible"), 2300);
}

// A player controls the scenery. Changing the illustration never changes the results.
const scenes = [...document.querySelectorAll(".scene")];
let transition;

// Show the new world through a wave of square tiles from the previous scene.
function revealWorld(previous) {
  transition?.kill();
  document.querySelector(".tiles")?.remove();
  if (!previous || !window.gsap || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const width = previous.clientWidth,
    height = previous.clientHeight;
  const size = Math.max(50, Math.ceil(width / 22));
  const columns = Math.ceil(width / size),
    rows = Math.ceil(height / size);
  const layer = document.createElement("div");
  layer.className = "tiles";
  layer.style.height = height + "px";
  layer.style.overflow = "hidden";
  layer.style.setProperty("--scene", 'url("' + previous.src + '")');
  const scale = Math.max(width / previous.naturalWidth, height / previous.naturalHeight);
  const [left, top] = getComputedStyle(previous).objectPosition.split(" ").map(parseFloat);
  const w = previous.naturalWidth * scale,
    h = previous.naturalHeight * scale;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const tile = document.createElement("i");
      const dx = ((width - w) * left) / 100 - x * size;
      const dy = ((height - h) * top) / 100 - y * size;
      tile.style.cssText = `position:absolute;left:${x * size}px;top:${y * size}px;width:${size}px;height:${size}px;background:var(--scene) ${dx}px ${dy}px / ${w}px ${h}px`;
      layer.append(tile);
    }
  }
  scenes.at(-1).after(layer);
  transition = gsap.to(layer.children, {
    opacity: 0,
    duration: 0.23,
    ease: "power2.out",
    stagger: { grid: [rows, columns], from: "end", amount: 0.41 },
    onComplete: () => layer.remove(),
  });
}
new IntersectionObserver(([entry]) => {
  $("hero").classList.toggle("paused", !entry.isIntersecting);
}).observe($("hero"));
$("dots").innerHTML = ["Верхний мир", "Незер", "Энд"]
  .map(
    (name, i) =>
      `<button data-act="setScene" data-arg="${i}" title="${name}" aria-label="Панорама — ${name}"></button>`,
  )
  .join("");
function setScene(value) {
  sceneIndex = (value + scenes.length) % scenes.length;
  const image = scenes[sceneIndex];
  if (!image.src) image.src = image.dataset.src;
  const show = () => {
    if (image !== scenes[sceneIndex]) return;
    if (!image.classList.contains("current")) revealWorld(document.querySelector(".scene.current"));
    scenes.forEach((img, i) => {
      img.classList.toggle("current", i === sceneIndex);
      $("dots").children[i].setAttribute("aria-pressed", i === sceneIndex);
    });
  };
  image.onerror = () => toast("Панорама недоступна. Попробуй ещё раз.");
  if (image.complete && image.naturalWidth) show();
  else image.onload = show;
}
setScene(0);
$("motes").innerHTML = Array.from(
  { length: 24 },
  (_, i) =>
    `<i style="left:${(i * 37) % 99}%;top:${35 + ((i * 23) % 62)}%;animation-delay:-${i * 1.27}s"></i>`,
).join("");

// Swipe the hero and screenshots without hijacking vertical scrolling.
function onSwipe(el, handler) {
  let x, y;
  el.addEventListener(
    "touchstart",
    (e) => {
      x = e.touches[0].clientX;
      y = e.touches[0].clientY;
    },
    { passive: true },
  );
  el.addEventListener("touchend", (e) => {
    const dx = x - e.changedTouches[0].clientX;
    const dy = y - e.changedTouches[0].clientY;
    if (Math.abs(dx) > Math.max(55, Math.abs(dy) * 1.5)) handler(Math.sign(dx));
  });
}
onSwipe($("hero"), (direction) => setScene(sceneIndex + direction));

// Navigation and filters are shared by the grid, compact list and map.
function scrollCatalog() {
  $("catalog").scrollIntoView({ block: "start" });
}
function resetFilters() {
  filters.forEach((id) => ($(id).value = ""));
  $("searchInput").value = "";
  render();
}
function resetCatalog() {
  page = "catalog";
  resetFilters();
  toggleFilters(false);
}
function showAll() {
  resetCatalog();
  scrollCatalog();
}
function navigate(target) {
  page = target;
  if (page === "map" && $("worldFilter").value) mapWorld = $("worldFilter").value;
  resetFilters();
  toggleFilters(false);
  scrollCatalog();
}

// Jump to a known block from the guide, keeping the correct dimension.
function showFarmOnMap() {
  const farm = findFarm(currentId);
  if (!farm) return;
  closeModal("detail");
  $("worldFilter").value = "";
  mapWorld = dimKind(farm.dim);
  navigate("map");
  const row = [...$("mapView").querySelectorAll(".map-name")].find((b) => b.dataset.farm === String(farm.id));
  if (row) {
    row.click();
    row.scrollIntoView({ block: "nearest", behavior: "instant" });
    $("catalog").scrollIntoView({ block: "start", behavior: "instant" });
  }
}
document.querySelectorAll("[data-page]").forEach((b) => (b.onclick = () => navigate(b.dataset.page)));
function setQuickFilter(value) {
  resetCatalog();
  $(value === "nether" ? "worldFilter" : "prioFilter").value = value;
  render();
  scrollCatalog();
}
function clearSearch() {
  $("searchInput").value = "";
  render();
  $("searchInput").focus();
}
function toggleFilters(open = $("filters").hidden) {
  $("filters").hidden = !open;
  $("filterButton").setAttribute("aria-expanded", open);
}
function setLayout(mode) {
  layout = mode;
  preference("atlas_layout", layout);
  render();
}

function filterFarms() {
  const query = normalize($("searchInput").value).split(/[\s,]+/);
  const world = $("worldFilter").value;
  const type = $("typeFilter").value;
  const status = $("prioFilter").value;
  const list = farms.map(displayFarm).filter((f) => {
    if (page === "favorites" && !favorites.has(String(f.id))) return false;
    if (world && dimKind(f.dim) !== world) return false;
    if (type && f.type !== type) return false;
    if (status === "broken" && !broken(f)) return false;
    if (status === "intact" && broken(f)) return false;
    if (risk[status] && f.prio !== status) return false;
    const text = normalize([f.name, f.type, f.dim, f.x, f.y, f.z, f.note, f.author, f.rate].join(" "));
    return query.every((word) => text.includes(word));
  });
  const rank = (f) => (broken(f) ? 4 : { low: 1, med: 2, crit: 3 }[f.prio] || 0);
  const position = (f) => (featured.includes(+f.id) ? featured.indexOf(+f.id) : featured.length);
  switch ($("order").value) {
    case "name":
      return list.sort((a, b) => a.name.localeCompare(b.name, "ru"));
    case "new":
      return list.sort((a, b) => b.id - a.id);
    case "risk":
      return list.sort((a, b) => rank(b) - rank(a));
    default:
      return list.sort((a, b) => position(a) - position(b));
  }
}
function updateToolbar() {
  $("sectionName").textContent = sections[page];
  $("count").textContent = results.length;
  $("views").hidden = page === "map";
  $("worldLabel").hidden = page === "map";
  $("clear").hidden = !$("searchInput").value;
  document.querySelectorAll("[data-page]").forEach((button) => {
    button.setAttribute("aria-current", page === button.dataset.page ? "page" : "false");
  });
  ["grid", "list"].forEach((id) => $(id).setAttribute("aria-pressed", layout === id));
  const active = filters.filter((id) => $(id).value);
  $("filterCount").textContent = active.length;
  $("filterCount").hidden = $("activeFilters").hidden = !active.length;
  $("activeFilters").innerHTML = active
    .map(
      (id) =>
        `<button data-act="clearFilter" data-arg="${id}">${esc($(id).selectedOptions[0].text)} ${icon("close", 16)}</button>`,
    )
    .join("");
  const total = farms.length,
    issues = farms.filter(broken).length;
  const fragile = farms.filter((f) => f.prio === "crit").length;
  if ($("statTotal")) $("statTotal").textContent = total + " " + plural(total, "ферма", "фермы", "ферм");
  if ($("statBroken")) $("statBroken").textContent = issues + " " + plural(issues, "сломана", "сломаны", "сломано");
  if ($("statCrit")) $("statCrit").textContent = fragile + " " + plural(fragile, "хрупкая", "хрупкие", "хрупких");
  const favCount = farms.filter((f) => favorites.has(String(f.id))).length;
  $("favCount").textContent = favCount;
  $("favCount").hidden = !favCount;
}
function worldBadge(f) {
  return `<span class="world">${block(dimKind(f.dim), 18)}${esc(dimLabel(f.dim))}</span>`;
}
function favoriteButton(f) {
  const saved = favorites.has(String(f.id));
  const label = saved ? "Убрать из избранного" : "В избранное";
  return `<button class="favorite" data-favorite="${esc(f.id)}" aria-pressed="${saved}" title="${label}" aria-label="${label}">${icon("heart", 19)}</button>`;
}
function coordinates(f) {
  if (unknownX(f))
    return `<span class="coords">${icon("pin", 16)} X ? · Y ${esc(f.y)} · Z ${esc(f.z)}</span>`;
  const text = esc([f.x, f.y, f.z].join(" "));
  return `<button class="coords" title="Копировать координаты" aria-label="Копировать координаты ${text}" data-copy="${text}">${icon("pin", 16)}<span>${text}</span>${icon("copy", 15)}</button>`;
}
function farmCard(f, index) {
  const images = photos(f);
  const cover = images[0] || (dimKind(f.dim) === "nether" ? scenes[1].dataset.src : scenes[0].src);
  return `<article class="card" data-id="${esc(f.id)}">
    <div class="picture">
      <img class="cover" src="${esc(imgUrl(cover))}" alt="" loading="${index < 3 ? "eager" : "lazy"}">
      ${worldBadge(f)}
      ${
        images.length > 1
          ? `<span class="photo-count">${icon("photos", 15)}${images.length}</span>
        <div class="frames" aria-hidden="true">${images.map(() => "<i></i>").join("")}</div>`
          : ""
      }
    </div>
    ${favoriteButton(f)}
    <div class="body">
      <h3><button data-open-farm>${esc(f.name)}</button></h3>
      <div class="meta">
        ${
          broken(f)
            ? `<span class="danger">${icon("warning", 16)} Нужен ремонт</span>`
            : `<span class="risk ${esc(f.prio)}">${risk[f.prio] || "Риск неизвестен"}</span>`
        }
        ${known(f.rate) ? `<span class="rate" title="${esc(f.rate)}">${icon("bolt", 15)}<span>${esc(f.rate)}</span></span>` : ""}
      </div>
      <div class="card-bottom">${coordinates(f)}${icon("arrowRight", 19)}</div>
    </div>
  </article>`;
}


function render() {
  $("hero").hidden = page === "map";
  document.body.classList.toggle("show-map", page === "map");
  if (page !== "map") $("mapView").classList.remove("expanded");
  const matches = filterFarms();
  results = matches;
  if (page === "map") {
    const worlds = availableWorlds();
    if (worlds.size && !worlds.has(mapWorld)) mapWorld = worlds.values().next().value;
    results = matches.filter((f) => dimKind(f.dim) === mapWorld);
  }
  updateToolbar();
  const grid = $("farmsGrid");
  grid.hidden = page === "map" || !results.length;
  $("mapView").hidden = page !== "map" || !farms.length;
  if (page === "map" && farms.length) {
    grid.replaceChildren();
    $("empty").hidden = true;
    return renderMap(matches, results);
  }
  $("empty").hidden = results.length > 0;
  if (!results.length) {
    let empty =
      '<h3>Ничего не найдено</h3><button data-act="resetFilters">Сбросить фильтры и поиск</button>';
    if (page === "favorites" && $("favCount").hidden) {
      empty =
        icon("heart", 35) +
        '<h3>Здесь появятся любимые фермы</h3><p>Нажми на сердечко на обложке, чтобы сохранить ферму в этом браузере.</p><button data-act="showAll">Перейти в каталог</button>';
    }
    if (!farms.length)
      empty = loading
        ? "Загрузка ферм…"
        : dbLoaded
          ? "<h3>Добавьте первую ферму</h3>"
          : '<h3>Каталог недоступен</h3><button data-act="loadFarms">Загрузить ещё раз</button>';
    $("empty").innerHTML = empty;
    return;
  }
  grid.classList.toggle("compact", layout === "list");
  grid.innerHTML = results.map((f, i) => farmCard(f, i)).join("");
  if (layout === "grid") {
    grid.querySelectorAll(".picture").forEach((picture, i) => bindPreview(picture, results[i]));
  }
}

// Move across a cover or swipe it to inspect the other views of that farm.
function bindPreview(picture, farm) {
  const images = photos(farm);
  if (images.length < 2) return;
  const cover = picture.querySelector(".cover");
  const segments = picture.querySelector(".frames").children;
  const counter = picture.querySelector(".photo-count");
  let index = 0;
  function show(next) {
    index = (next + images.length) % images.length;
    picture.dataset.index = index;
    cover.src = imgUrl(images[index]);
    counter.lastChild.textContent = index ? index + 1 + "/" + images.length : images.length;
    [...segments].forEach((el, i) => el.classList.toggle("selected", i === index));
  }
  segments[0].classList.add("selected");
  picture.onpointermove = (event) => {
    if (event.pointerType !== "mouse" || !event.movementX) return;
    const box = picture.getBoundingClientRect();
    const next = Math.floor(((event.clientX - box.left) * images.length) / box.width);
    if (next !== index && next >= 0 && next < images.length) show(next);
  };
  picture.onpointerleave = (event) => {
    if (event.pointerType === "mouse" && index) show(0);
  };
  onSwipe(picture, (direction) => show(index + direction));
}
function toggleFavorite(button) {
  const id = button.dataset.favorite;
  const saved = favorites.has(id);
  if (saved) favorites.delete(id);
  else favorites.add(id);
  preference("atlas_favorites", JSON.stringify([...favorites]));
  const farm = findFarm(id);
  document.querySelectorAll("[data-favorite]").forEach((el) => {
    if (el.dataset.favorite === id) el.outerHTML = favoriteButton(farm);
  });
  if (page === "favorites") render();
  else updateToolbar();
  toast(saved ? "Убрано из избранного" : "Добавлено в избранное");
}
async function copyText(text, label = "Координаты скопированы") {
  try {
    await navigator.clipboard.writeText(text);
    toast(label);
  } catch {
    // Older browsers may only support copying a selected input.
    const input = document.createElement("textarea");
    input.value = text;
    ($("detail").open ? $("detail") : document.body).append(input);
    input.select();
    const copied = document.execCommand("copy");
    input.remove();
    if (copied) toast(label);
    else prompt("Скопируй вручную", text);
  }
}
const actions = {
  resetCatalog,
  toggleTheme,
  openAddModal,
  toggleDots: (_, e) => toggleDots(e),
  setScene: (arg) => setScene(Number(arg)),
  sceneStep: (arg) => setScene(sceneIndex + Number(arg)),
  clearSearch,
  toggleFilters: () => toggleFilters(),
  setLayout: (arg) => setLayout(arg),
  clearFilter: (arg) => {
    $(arg).value = "";
    render();
  },
  resetFilters,
  showAll,
  loadFarms,
  scrollTop: () => window.scrollTo(0, 0),
  closeModal: (arg) => closeModal(arg),
  stop: (_, e) => {
    e.preventDefault();
    e.stopPropagation();
  },
  removeCover: (_, e) => removeCover(e),
  removeNoteImg: (arg, e) => removeNoteImg(e, Number(arg)),
  saveFarm,
  importSonyaCode,
  submitReport,
  saveCloudConfig,
  openSonyaModal,
  openCloudModal,
  openBackupModal,
  downloadBackup,
  restoreBackup: (arg) => restoreBackup(arg),
  shareFarm,
  showLightbox,
  showFarmOnMap,
  openReportModal: () => openReportModal(currentId),
  openEditModal: () => openEditModal(currentId),
  deleteFarm: () => deleteFarm(currentId),
  clearReports: () => clearReports(currentId),
  adjacentFarm: (arg) => adjacentFarm(Number(arg)),
  selectPhoto: (arg) => selectPhoto(Number(arg)),
  photoStep: (arg) => selectPhoto(photoIndex + Number(arg)),
};
document.addEventListener("click", (e) => {
  const action = e.target.closest("[data-act]");
  if (action) {
    const fn = actions[action.dataset.act];
    if (fn) return fn(action.dataset.arg, e, action);
  }
  const button = e.target.closest("button");
  if (button?.hasAttribute("data-favorite")) return toggleFavorite(button);
  if (button?.hasAttribute("data-copy")) return copyText(button.dataset.copy);
  const card = e.target.closest(".card");
  if (card && (!button || button.hasAttribute("data-open-farm"))) {
    const start = Number(e.target.closest(".picture")?.dataset.index || 0);
    openFarm(card.dataset.id);
    if (start) selectPhoto(start);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.dataset.on === "render") render();
});
document.addEventListener("change", (e) => {
  const on = e.target.dataset.on;
  if (on === "cover") handleCover(e);
  if (on === "noteImgs") handleNoteImgs(e);
});

// A farm opens over the grid so closing it returns the player to the same row.
const detail = $("detail");
const lightbox = $("lightbox");
const notice = $("toast");
function openFarm(id) {
  const f = findFarm(id);
  if (!f) return;
  currentId = f.id;
  photoIndex = 0;
  renderDetail(f);
  openModal("detail");
}
function refreshDetail() {
  if (!detail.open) return;
  const farm = findFarm(currentId);
  if (farm) renderDetail(farm);
  else closeModal("detail");
}
function adjacentFarm(direction) {
  const pos = results.findIndex((f) => f.id === currentId);
  const next = results[(pos + direction + results.length) % results.length];
  if (next) openFarm(next.id);
}
function reportBox(f) {
  if (!broken(f)) return "";
  return `<div class="reports"><div><strong>Нужен ремонт</strong>
    <button ${offline ? "hidden" : ""} data-act="clearReports">${icon("check", 16)} Починили</button></div>
    ${f.reports.map((r) => `<p><b>${esc(r.author)}</b> · ${esc(r.date)}<br>${esc(r.text)}</p>`).join("")}</div>`;
}
function renderDetail(f) {
  const images = photos(f);
  const notes = known(f.note) ? f.note.split(/\s*\|\s*/).filter(Boolean) : [];
  const inResults = results.length > 1 && results.some((item) => item.id === f.id);
  if (detail.contains(notice)) document.body.append(notice);
  detail.innerHTML = `<div class="detail-header">
      ${worldBadge(f)}${favoriteButton(f)}
      <button ${offline ? "hidden" : ""} data-act="shareFarm" title="Скопировать ссылку" aria-label="Скопировать ссылку">${icon("link")}</button>
      <button data-act="closeModal" data-arg="detail" aria-label="Закрыть" autofocus>${icon("close", 23)}</button>
    </div>
    <div class="detail-content">
      <div class="gallery">
        ${
          images.length
            ? `<button class="main-photo" data-act="showLightbox" aria-label="Увеличить фотографию">
          <img id="photo" alt="${esc(f.name)}"><span>${icon("maximize")}</span></button>
          <div class="thumbs">${
            images.length > 1
              ? images
                  .map(
                    (p, i) =>
                      `<button aria-label="Снимок ${i + 1}" data-act="selectPhoto" data-arg="${i}"><img src="${esc(imgUrl(p))}" alt=""></button>`,
                  )
                  .join("")
              : ""
          }</div>`
            : ""
        }
        <div class="location">
          <div><b>${esc(dimLabel(f.dim))}</b>${coordinates(f)}</div>
        </div>
        ${unknownX(f) ? "" : `<button class="open-map" data-act="showFarmOnMap">${icon("map", 18)} Показать на карте</button>`}
      </div>
      <div class="instructions">
        <h2 id="farmTitle">${esc(f.name)}</h2>
        <div class="meta"><span class="risk ${esc(f.prio)}">${risk[f.prio] || "Риск неизвестен"}</span><span>${esc(f.type)}</span></div>
        ${known(f.author) ? `<p>Построил <b>${esc(f.author)}</b></p>` : ""}
        ${known(f.rate) ? `<p class="yield">${icon("bolt", 17)} ${esc(f.rate)}</p>` : ""}
        ${reportBox(f)}
        ${notes.length ? `<h3>Как пользоваться</h3>${notes.map((note) => `<p>${esc(note)}</p>`).join("")}` : ""}
        <div class="edit-actions" ${offline ? "hidden" : ""}>
          <button data-act="openReportModal">${icon("warning", 16)} Сообщить о поломке</button>
          <button data-act="openEditModal" title="Редактировать" aria-label="Редактировать">${icon("edit", 17)}</button>
          <button data-act="deleteFarm" class="danger" title="Удалить" aria-label="Удалить">${icon("trash", 17)}</button>
        </div>
      </div>
    </div>
    <div class="detail-footer">
      ${inResults ? `<button data-act="adjacentFarm" data-arg="-1">${icon("left", 17)} Назад</button>` : `<span></span>`}
      ${inResults ? `<button data-act="adjacentFarm" data-arg="1">Дальше ${icon("chevron", 17)}</button>` : ""}
    </div>`;
  if (images.length) {
    selectPhoto(photoIndex);
    onSwipe($("photo"), (direction) => selectPhoto(photoIndex + direction));
  }
}
function selectPhoto(value) {
  const images = photos(findFarm(currentId));
  if (!images.length) return;
  photoIndex = (value + images.length) % images.length;
  $("photo").src = imgUrl(images[photoIndex]);
  detail
    .querySelectorAll(".thumbs button")
    .forEach((el, i) => el.setAttribute("aria-pressed", i === photoIndex));
  if (lightbox.open && $("largePhoto")) {
    $("largePhoto").src = $("photo").src;
    $("photoPosition").textContent = photoIndex + 1 + " / " + images.length;
  }
}
function showLightbox() {
  const many = photos(findFarm(currentId)).length > 1;
  lightbox.innerHTML = `<img id="largePhoto" alt="Скриншот фермы">
    <button class="exit" data-act="closeModal" data-arg="lightbox" aria-label="Закрыть">${icon("close", 24)}</button>
    <span id="photoPosition"></span>
    ${
      many
        ? `<button class="prev" data-act="photoStep" data-arg="-1" aria-label="Предыдущий снимок">${icon("left", 28)}</button>
    <button class="next" data-act="photoStep" data-arg="1" aria-label="Следующий снимок">${icon("chevron", 28)}</button>`
        : ""
    }`;
  openModal("lightbox");
  selectPhoto(photoIndex);
}
onSwipe(lightbox, (direction) => selectPhoto(photoIndex + direction));
lightbox.addEventListener("click", (e) => {
  if (e.target === lightbox) closeModal("lightbox");
});
function shareFarm() {
  const url = offline ? "https://ssenkoss.github.io/farms/" : location.href.split("#")[0];
  const hash = "#farm-" + encodeURIComponent(currentId);
  if (offline) return toast("Прямые ссылки заработают после публикации обновления");
  copyText(url + hash, "Ссылка скопирована");
}
function showLinkedFarm() {
  if (location.hash.startsWith("#farm-")) openFarm(location.hash.slice(6));
}
window.addEventListener("hashchange", showLinkedFarm);
detail.addEventListener("close", () => {
  if (location.hash.startsWith("#farm-")) history.replaceState(null, "", location.href.split("#")[0]);
});

// The same arrow keys navigate farms and full-screen photos.
document.addEventListener("keydown", (e) => {
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target.matches("input,textarea,select") ||
    document.querySelector(".form-dialog[open]")
  )
    return;
  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (lightbox.open && step) selectPhoto(photoIndex + step);
  else if (detail.open && step) adjacentFarm(step);
  else if (e.key === "/" && !detail.open) {
    e.preventDefault();
    scrollCatalog();
    $("searchInput").focus({ preventScroll: true });
  }
});
function updateScroll() {
  const height = document.documentElement.scrollHeight - innerHeight;
  $("progress").style.transform = "scaleX(" + (height > 0 ? scrollY / height : 0) + ")";
  $("backTop").hidden = scrollY < 700;
}
window.addEventListener("scroll", updateScroll, { passive: true });
window.addEventListener("resize", updateScroll);
loadFarms();
