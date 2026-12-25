// GitHub-backed data layer for the FarmAtlas UI.
// Public read: farms.json. Writes: GitHub Contents API with a browser token.
const DEF_OWNER = "ssenkoss",
  DEF_REPO = "farms",
  DB_FILE = "farms.json";
const FARM_TYPES = [
  "Опыт / Мобы",
  "Железо / Металлы",
  "Золото / Пиглины",
  "Еда / Растения",
  "Порох / Криперы",
  "Жители / Торговля",
  "Редстоун / Слизь",
  "Энд / Шалкеры",
  "Другое",
];
const $ = (id) => document.getElementById(id);
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (symbol) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[symbol],
  );
const offline = location.protocol === "file:" || Boolean(window.previewData);

let farms = [],
  fileSha = null,
  dbLoaded = false,
  loading = true,
  saving = false;
let editId = null,
  reportId = null,
  draftCover = "",
  draftImgs = [];

// Local preferences must never break the catalog in private mode.
function preference(name, value) {
  try {
    if (value === undefined) return localStorage.getItem(name);
    localStorage.setItem(name, value);
  } catch {
    return null;
  }
}
if (preference("clan_theme") === "light") document.body.classList.add("light-theme");
$("typeFilter").innerHTML =
  `<option value="">Все виды ферм</option>` + FARM_TYPES.map((t) => `<option>${t}</option>`).join("");
$("fType").innerHTML = FARM_TYPES.map((t) => `<option>${t}</option>`).join("");

if (offline) {
  $("dotsWrap").hidden = true;
  document.querySelector(".actions .add").hidden = true;
}

function setStatus(text, error = false) {
  $("syncStatus").textContent = text;
  $("footStatus").textContent = text;
  $("footStatus").classList.toggle("danger", error);
}
function displayTheme() {
  const light = document.body.classList.contains("light-theme");
  $("theme").innerHTML = icon(light ? "moon" : "sun", 22);
  $("theme").title = light ? "Тёмная тема" : "Светлая тема";
  $("theme").setAttribute("aria-label", $("theme").title);
}
function toggleTheme() {
  const light = document.body.classList.toggle("light-theme");
  preference("clan_theme", light ? "light" : "dark");
  displayTheme();
}
displayTheme();

function toggleDots(event) {
  event?.stopPropagation?.();
  const open = $("dotsMenu").classList.toggle("open");
  $("menuToggle").setAttribute("aria-expanded", open);
}
function closeMenu() {
  $("dotsMenu").classList.remove("open");
  $("menuToggle").setAttribute("aria-expanded", "false");
}
document.addEventListener("click", (event) => {
  if (event.target.closest("#dotsMenu") || event.target.closest("#menuToggle")) return;
  closeMenu();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && $("dotsMenu").classList.contains("open")) {
    closeMenu();
    $("menuToggle").focus();
  }
});

function openModal(id) {
  closeMenu();
  const dialog = $(id);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function closeModal(id) {
  if (id === "addModal") editId = null;
  if (id === "reportModal") reportId = null;
  if ($(id).contains($("toast"))) document.body.append($("toast"));
  $(id).close();
}
document.querySelectorAll("dialog").forEach((dialog) => {
  function dismiss() {
    if (!saving) closeModal(dialog.id);
  }
  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    dismiss();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      dismiss();
  });
});

function getCfg() {
  return {
    owner: localStorage.getItem("gh_owner") || DEF_OWNER,
    repo: localStorage.getItem("gh_repo") || DEF_REPO,
    token: localStorage.getItem("gh_token") || "",
  };
}
function ghUrl(path) {
  const { owner, repo } = getCfg();
  return `https://api.github.com/repos/${owner}/${repo}/contents/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}
function ghHeaders(token, extra = {}) {
  const headers = { Accept: "application/vnd.github.v3+json", ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}
function utf8ToB64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}
function b64ToUtf8(b64) {
  const binary = atob(b64.replace(/\s/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function applyDbPayload(data) {
  const records = Array.isArray(data) ? data : data?.farms;
  if (!Array.isArray(records)) throw new Error("Неизвестный формат базы");
  farms = records;
}
function ensurePreview() {
  if (!offline || window.previewData) return Promise.resolve();
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "preview.js";
    script.onload = script.onerror = resolve;
    document.head.append(script);
  });
}
function saveLocalCopy() {
  try {
    localStorage.setItem("clan_farms_local", JSON.stringify({ saved: new Date().toISOString(), farms }));
  } catch {
    /* private mode or quota */
  }
}
async function loadFarms() {
  loading = true;
  dbLoaded = false;
  fileSha = null;
  setStatus("Загрузка каталога…");
  render();
  try {
    if (offline) {
      await ensurePreview();
      applyDbPayload(window.previewData || []);
      saveLocalCopy();
      setStatus("Локальная копия · только просмотр");
      return;
    }
    let parsed = null;
    try {
      const local = await fetch(DB_FILE + "?t=" + Date.now(), { cache: "no-store" });
      if (local.ok) parsed = await local.json();
    } catch {
      /* fall through to GitHub */
    }
    if (!parsed) {
      const { token } = getCfg();
      const url = ghUrl(DB_FILE) + "?t=" + Date.now();
      let response = await fetch(url, {
        headers: ghHeaders(token),
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 401 && token)
        response = await fetch(url, {
          headers: ghHeaders(""),
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
      if (!response.ok) throw new Error("GitHub " + response.status);
      const info = await response.json();
      fileSha = info.sha;
      if (info.content) parsed = JSON.parse(b64ToUtf8(info.content));
      else if (info.sha) {
        const blob = await fetch(
          `https://api.github.com/repos/${getCfg().owner}/${getCfg().repo}/git/blobs/${info.sha}`,
          { headers: ghHeaders(token) },
        );
        parsed = JSON.parse(b64ToUtf8((await blob.json()).content));
      }
    }
    applyDbPayload(parsed);
    saveLocalCopy();
    dbLoaded = true;
    setStatus(`Каталог синхронизирован · ферм: ${farms.length}`);
  } catch (error) {
    setStatus("Каталог недоступен: " + error.message, true);
  } finally {
    loading = false;
    render();
    if (typeof showLinkedFarm === "function") showLinkedFarm();
  }
}

async function pushFarms(records = farms, message = `Update (${records.length})`) {
  if (!dbLoaded) throw new Error("База ещё не загружена");
  const { token } = getCfg();
  if (!token) throw new Error("Укажите GitHub Token в «Облако / GitHub»");
  const check = await fetch(ghUrl(DB_FILE) + "?t=" + Date.now(), {
    headers: ghHeaders(token),
    cache: "no-store",
  });
  let sha = fileSha;
  if (check.ok) sha = (await check.json()).sha || sha;
  const body = {
    message,
    content: utf8ToB64(JSON.stringify({ farms: records }, null, 2)),
  };
  if (sha) body.sha = sha;
  const response = await fetch(ghUrl(DB_FILE), {
    method: "PUT",
    headers: ghHeaders(token, { "Content-Type": "application/json" }),
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("GitHub " + response.status);
  fileSha = (await response.json()).content.sha;
}

function canEdit() {
  if (!dbLoaded) toast(loading ? "Идёт загрузка каталога…" : "Нет связи с GitHub.");
  return dbLoaded && !saving;
}
function setSaving(value) {
  saving = value;
  const selector = value ? "dialog[open] :is(button,input,select,textarea):enabled" : "[data-saving]";
  document.querySelectorAll(selector).forEach((el) => {
    el.toggleAttribute("data-saving", value);
    el.disabled = value;
  });
  document.body.toggleAttribute("aria-busy", value);
}
function formError(message) {
  $("saveError").textContent = message;
  if (message) $("saveError").scrollIntoView({ block: "nearest" });
}

function openCloudModal() {
  closeMenu();
  const cfg = getCfg();
  $("cOwner").value = cfg.owner;
  $("cRepo").value = cfg.repo;
  $("cToken").value = cfg.token;
  openModal("cloudModal");
}
function saveCloudConfig() {
  localStorage.setItem("gh_owner", $("cOwner").value.trim() || DEF_OWNER);
  localStorage.setItem("gh_repo", $("cRepo").value.trim() || DEF_REPO);
  localStorage.setItem("gh_token", $("cToken").value.trim());
  closeModal("cloudModal");
  loadFarms();
}

// Nightly snapshots are committed by .github/workflows/nightly-backup.yml.
// Reading them works without a token; rolling back requires write access.
async function readRemoteText(path) {
  try {
    const local = await fetch(path + "?t=" + Date.now(), { cache: "no-store" });
    if (local.ok) return await local.text();
  } catch {
    /* fall through to GitHub API */
  }
  const { token } = getCfg();
  const response = await fetch(ghUrl(path) + "?t=" + Date.now(), {
    headers: ghHeaders(token),
    cache: "no-store",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new Error("GitHub " + response.status);
  const info = await response.json();
  if (!info.content) throw new Error("Файл пуст");
  return b64ToUtf8(info.content);
}
async function openBackupModal() {
  closeMenu();
  const list = $("backupList");
  list.textContent = "Загрузка снимков…";
  openModal("backupModal");
  try {
    const data = JSON.parse(await readRemoteText("backups/index.json"));
    const days = Array.isArray(data.days) ? data.days : [];
    list.innerHTML = days.length
      ? days
          .map(
            (d) => `<div class="backup-row">
          <span><b>${esc(d.date)}</b> · ${esc(d.farms)} ферм</span>
          <button type="button" data-act="restoreBackup" data-arg="${esc(d.file)}">Откатить</button>
        </div>`,
          )
          .join("")
      : '<p class="hint">Снимков пока нет. Они появятся после первого ночного автосохранения в репозитории GitHub.</p>';
  } catch (error) {
    list.innerHTML = `<p class="hint">Снимки недоступны: ${esc(error.message)}</p>`;
  }
}
async function restoreBackup(file) {
  if (!/^backups\/farms-\d{4}-\d{2}-\d{2}\.json$/.test(file)) return toast("Некорректный снимок");
  if (!canEdit() || saving) return;
  if (!confirm("Откатить каталог к снимку " + file + "? Текущие изменения будут заменены.")) return;
  setSaving(true);
  setStatus("Откат каталога…");
  try {
    const parsed = JSON.parse(await readRemoteText(file));
    const records = Array.isArray(parsed) ? parsed : parsed.farms;
    if (!Array.isArray(records)) throw new Error("Снимок повреждён");
    await pushFarms(records, "Откат к " + file);
    applyDbPayload({ farms: records });
    saveLocalCopy();
    closeModal("backupModal");
    setStatus(`Каталог откатан · ферм: ${farms.length}`);
    render();
    if (typeof refreshDetail === "function") refreshDetail();
    toast("Каталог восстановлен");
  } catch (error) {
    toast(error.message);
    setStatus("Откат не удался", true);
  } finally {
    setSaving(false);
  }
}
function downloadBackup() {
  const blob = new Blob([JSON.stringify({ farms }, null, 2)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "farms-" + new Date().toISOString().slice(0, 10) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function imgUrl(s) {
  if (!s) return "";
  return /^(data:|https?:|blob:)/i.test(s) ? s : String(s).replace(/^\.?\//, "");
}
function imgExt(dataUrl) {
  const m = /^data:image\/([a-z0-9.+-]+)/i.exec(dataUrl || "");
  const t = (m ? m[1] : "jpeg").toLowerCase();
  return t === "jpeg" ? "jpg" : t === "svg+xml" ? "svg" : t.replace(/[^a-z0-9]/g, "") || "jpg";
}
async function uploadImageToGitHub(dataUrl, prefix) {
  const { owner, repo, token } = getCfg();
  if (!token) throw new Error("Не указан GitHub Token");
  const comma = dataUrl.indexOf(",");
  const base64 = comma !== -1 ? dataUrl.slice(comma + 1) : "";
  if (!base64) throw new Error("Не удалось прочитать изображение");
  const path = `images/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${imgExt(dataUrl)}`;
  const response = await fetch(ghUrl(path), {
    method: "PUT",
    headers: ghHeaders(token, { "Content-Type": "application/json" }),
    body: JSON.stringify({ message: `Upload ${path}`, content: base64 }),
  });
  if (!response.ok) throw new Error("GitHub " + response.status + " при загрузке фото");
  return path;
}
async function uploadDraftImages() {
  let cover = draftCover;
  const noteImgs = [...draftImgs];
  if (/^data:image\//i.test(cover)) {
    cover = await uploadImageToGitHub(cover, "cover");
    draftCover = cover;
  }
  for (let i = 0; i < noteImgs.length; i++) {
    if (/^data:image\//i.test(noteImgs[i])) {
      noteImgs[i] = await uploadImageToGitHub(noteImgs[i], "note");
      draftImgs[i] = noteImgs[i];
    }
  }
  return { cover, noteImgs };
}

async function compress(file) {
  if (file.size > 12 * 1024 * 1024) throw new Error("Файл больше 12 МБ");
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
    throw new Error("Нужен JPG, PNG или WebP");
  const src = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = src;
    await image.decode();
    const scale = Math.min(1, 1000 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.65, 0.45]) {
      const url = canvas.toDataURL("image/jpeg", quality);
      if (url.length <= 600000) return url;
    }
    throw new Error("Слишком большое фото");
  } finally {
    URL.revokeObjectURL(src);
  }
}
async function addPhotos(input, cover) {
  if (saving || !input.files.length) return;
  const files = Array.from(input.files);
  input.value = "";
  if (!cover && files.length + draftImgs.length > 4)
    return formError("Можно загрузить до четырёх фото");
  setSaving(true);
  formError("");
  try {
    const images = [];
    for (const file of files) images.push(await compress(file));
    if (cover) draftCover = images[0];
    else draftImgs.push(...images);
    renderPreviews();
  } catch (error) {
    formError(error.message);
  } finally {
    setSaving(false);
    updateSaveButton();
  }
}
function handleCover(event) {
  return addPhotos(event.target, true);
}
function handleNoteImgs(event) {
  return addPhotos(event.target, false);
}
function removeCover(e) {
  e.preventDefault();
  e.stopPropagation();
  draftCover = "";
  renderPreviews();
}
function removeNoteImg(e, i) {
  e.preventDefault();
  e.stopPropagation();
  draftImgs.splice(i, 1);
  renderPreviews();
}
function renderPreviews() {
  $("coverPreview").innerHTML = draftCover
    ? `<div class="preview-item"><img src="${esc(imgUrl(draftCover))}"><button type="button" class="preview-del" data-act="removeCover">×</button></div>`
    : "";
  $("noteImgsPreview").innerHTML = draftImgs
    .map(
      (s, i) =>
        `<div class="preview-item"><img src="${esc(imgUrl(s))}"><button type="button" class="preview-del" data-act="removeNoteImg" data-arg="${i}">×</button></div>`,
    )
    .join("");
}
function updateSaveButton() {
  $("saveButton").textContent = editId === null ? "Добавить ферму" : "Сохранить";
}

function stamp() {
  const now = new Date();
  return (
    now.toLocaleDateString("ru-RU", { day: "2-digit", month: "2-digit" }) +
    " " +
    now.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })
  );
}
async function send(payload, modal, message) {
  if (!canEdit() || saving) return;
  const backup = JSON.stringify(farms);
  setSaving(true);
  setStatus("Сохранение…");
  try {
    switch (payload.action) {
      case "create":
      case "edit": {
        const imgs = await uploadDraftImages();
        const item = { ...payload.item, cover: imgs.cover, noteImgs: imgs.noteImgs };
        if (payload.action === "edit") {
          const i = farms.findIndex((f) => String(f.id) === String(payload.id));
          if (i === -1) throw new Error("Ферма не найдена");
          farms[i] = { ...farms[i], ...item, id: farms[i].id, reports: farms[i].reports || [] };
        } else {
          farms.unshift({ ...item, id: Date.now(), reports: [] });
        }
        break;
      }
      case "delete":
        farms = farms.filter((f) => String(f.id) !== String(payload.id));
        break;
      case "report": {
        const f = farms.find((x) => String(x.id) === String(payload.id));
        if (!f) throw new Error("Ферма не найдена");
        f.reports = [
          ...(f.reports || []),
          { author: payload.author || "Игрок", text: payload.text, date: stamp() },
        ];
        break;
      }
      case "clear": {
        const f = farms.find((x) => String(x.id) === String(payload.id));
        if (f) f.reports = [];
        break;
      }
      case "import":
        farms.unshift(...payload.items.map((item, i) => ({ ...item, id: Date.now() + i })));
        break;
      case "approve":
      case "reject":
        toast("Модерация доступна только в версии с сервером");
        return;
      default:
        return;
    }
    await pushFarms();
    saveLocalCopy();
    if (modal) closeModal(modal);
    setStatus(`Каталог синхронизирован · ферм: ${farms.length}`);
    render();
    if (typeof refreshDetail === "function") refreshDetail();
    toast(message);
  } catch (error) {
    const restored = JSON.parse(backup);
    applyDbPayload(restored);
    setStatus("Изменения не сохранены", true);
    if (modal === "addModal") formError(error.message);
    else toast(error.message);
  } finally {
    setSaving(false);
  }
}

function openAddModal() {
  if (!canEdit()) return;
  editId = null;
  $("modalTitle").textContent = "Добавить ферму";
  ["fName", "fAuthor", "fX", "fY", "fZ", "fRate", "fNote", "fCoverInput", "fNoteImgsInput"].forEach(
    (id) => ($(id).value = ""),
  );
  $("fType").selectedIndex = 0;
  $("fDim").value = "Верхний мир";
  $("fPrio").value = "med";
  draftCover = "";
  draftImgs = [];
  renderPreviews();
  updateSaveButton();
  formError("");
  openModal("addModal");
}
function openEditModal(id) {
  if (!canEdit()) return;
  const f = farms.find((x) => String(x.id) === String(id));
  if (!f) return;
  editId = f.id;
  $("modalTitle").textContent = "Редактировать ферму";
  if (!Array.from($("fType").options).some((o) => o.value === f.type))
    $("fType").add(new Option(f.type, f.type));
  $("fType").value = f.type || FARM_TYPES[0];
  $("fName").value = f.name || "";
  $("fDim").value = f.dim || "Верхний мир";
  $("fAuthor").value = f.author === "Не указан" ? "" : f.author || "";
  $("fX").value = f.x ?? "";
  $("fY").value = f.y ?? "";
  $("fZ").value = f.z ?? "";
  $("fRate").value = f.rate || "";
  $("fPrio").value = f.prio || "med";
  $("fNote").value = f.note || "";
  draftCover = f.cover || "";
  draftImgs = Array.isArray(f.noteImgs) ? [...f.noteImgs] : [];
  renderPreviews();
  updateSaveButton();
  formError("");
  openModal("addModal");
}
function saveFarm() {
  if (saving) return;
  const name = $("fName").value.trim();
  const rate = $("fRate").value.trim();
  if (!name || !rate) return formError("Введите название и выработку в час.");
  const item = {
    name,
    rate,
    type: $("fType").value,
    dim: $("fDim").value,
    x: $("fX").value || 0,
    y: $("fY").value || 64,
    z: $("fZ").value || 0,
    prio: $("fPrio").value,
    note: $("fNote").value.trim(),
    author: $("fAuthor").value.trim() || "Не указан",
    cover: draftCover,
    noteImgs: draftImgs,
  };
  return send(
    { action: editId === null ? "create" : "edit", item, id: editId },
    "addModal",
    editId === null ? "Ферма добавлена" : "Ферма обновлена",
  );
}
function openSonyaModal() {
  if (!canEdit()) return;
  $("sonyaCodeInput").value = "";
  openModal("sonyaModal");
}
function importSonyaCode() {
  const lines = $("sonyaCodeInput")
    .value.trim()
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (!lines.length) return alert("Вставьте код!");
  const items = [];
  lines.forEach((line, idx) => {
    const p = line.split("@").map((s) => s.trim());
    if (p.length < 2) return;
    const nums = (p[2] || "").match(/-?\d+(\.\d+)?/g) || [];
    const [x, y, z] =
      nums.length === 2
        ? [Math.round(+nums[0]), 64, Math.round(+nums[1])]
        : nums.length >= 3
          ? [Math.round(+nums[0]), Math.round(+nums[1]), Math.round(+nums[2])]
          : [0, 64, 0];
    const d = (p[3] || "").toLowerCase();
    const pr = (p[5] || "").toLowerCase();
    items.push({
      id: Date.now() + idx,
      name: p[0] || "Без названия",
      rate: p[1] || "Не указано",
      x,
      y,
      z,
      dim:
        p.length <= 4
          ? "Верхний мир"
          : d.includes("незер") || d.includes("ад")
            ? "Незер"
            : d.includes("энд")
              ? "Энд"
              : "Верхний мир",
      type: p.length <= 4 ? "Другое" : p[4] || "Другое",
      prio: p.length <= 4 ? "med" : pr.includes("крит") ? "crit" : pr.includes("низ") ? "low" : "med",
      author: p.length <= 4 ? "Не указан" : p[6] || "Не указан",
      note: p.length <= 4 ? p[3] || "" : p.slice(7).join("@"),
      cover: "",
      noteImgs: [],
      reports: [],
    });
  });
  if (!items.length) return alert("Не распознано!");
  return send({ action: "import", items }, "sonyaModal", "Фермы добавлены");
}
function openReportModal(id) {
  if (!canEdit()) return;
  const f = farms.find((x) => String(x.id) === String(id));
  if (!f) return;
  reportId = f.id;
  $("reportFarmName").textContent = "Ферма: " + f.name;
  $("rAuthor").value = "";
  $("rText").value = "";
  openModal("reportModal");
}
function submitReport() {
  const text = $("rText").value.trim();
  if (!text) return toast("Опишите поломку!");
  return send(
    { action: "report", id: reportId, author: $("rAuthor").value.trim(), text },
    "reportModal",
    "Сообщение отправлено",
  );
}
function clearReports(id) {
  if (!canEdit()) return;
  if (!confirm("Ферма снова работает? Удалить все сообщения о поломке?")) return;
  return send({ action: "clear", id }, null, "Сообщения сняты");
}
function deleteFarm(id) {
  if (!canEdit()) return;
  const f = farms.find((x) => String(x.id) === String(id));
  if (!f || !confirm("Удалить ферму «" + f.name + "»?")) return;
  return send({ action: "delete", id: f.id }, null, "Ферма удалена");
}
function dimKind(dim) {
  const d = String(dim || "").toLowerCase();
  if (d.includes("незер") || d.includes("nether") || d === "ад") return "nether";
  if (d.includes("энд") || d.includes("end")) return "end";
  if (d.includes("верх") || d.includes("overworld") || d.includes("мир")) return "overworld";
  return "other";
}
function dimLabel(dim) {
  const k = dimKind(dim);
  return k === "nether"
    ? "Незер"
    : k === "end"
      ? "Энд"
      : k === "overworld"
        ? "Верхний мир"
        : String(dim || "Мир");
}
