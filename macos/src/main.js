"use strict";

/* ---------- Penyimpanan (Rust lewat Tauri, atau localStorage saat dibuka di browser) ---------- */
const tauri = window.__TAURI__ && window.__TAURI__.core;
const store = {
  async load() {
    const raw = tauri ? await tauri.invoke("load_data") : localStorage.getItem("dw-data") || "{}";
    return JSON.parse(raw || "{}");
  },
  save(raw) {
    if (tauri) return tauri.invoke("save_data", { data: raw }).catch((e) => console.error("Save failed:", e));
    try { localStorage.setItem("dw-data", raw); } catch (e) { console.error(e); }
  },
};

const THEME = document.body.dataset.theme || "pegboard"; // "pegboard" atau "macos"
let state = { todos: {}, notes: [], photos: [{}, {}, {}], layout: {}, dock: null };
let canSave = false; // jangan menimpa data kalau gagal dibaca
let saveTimer = null;

function persist() {
  if (!canSave) return;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flush, 400);
}
function flush() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (canSave) store.save(JSON.stringify(state));
}
window.addEventListener("beforeunload", () => { if (saveTimer) flush(); });

/* ---------- Util ---------- */
const $ = (id) => document.getElementById(id);
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") n.className = v;
    else if (k === "style") n.style.cssText = v;
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k in n) n[k] = v;
    else n.setAttribute(k, v);
  }
  for (const c of kids) if (c != null) n.append(c);
  return n;
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const fmtLong = new Intl.DateTimeFormat("en-US", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmtShort = new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short" });
const fmtMenu = new Intl.DateTimeFormat("en-US", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const fmtMonth = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric" });

let todayKey = keyOf(new Date());
let selectedKey = todayKey;
let viewMonth = new Date(); viewMonth.setDate(1);

/* ---------- Jam ---------- */
function tick() {
  const now = new Date();
  $("clock-time").textContent = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  $("clock-sec").textContent = pad(now.getSeconds());
  const k = keyOf(now);
  if (k !== todayKey) {
    // Ganti hari: pindah ke hari baru, catatan hari sebelumnya tetap tersimpan
    const followToday = selectedKey === todayKey;
    todayKey = k;
    if (followToday) { selectedKey = k; viewMonth = new Date(now.getFullYear(), now.getMonth(), 1); }
    renderCalendar(); renderTodos();
  }
  $("clock-date").textContent = fmtLong.format(now);
  if ($("mb-clock")) $("mb-clock").textContent = fmtMenu.format(now).replace(/,/g, "");
  if ($("hand-h")) {
    const s = now.getSeconds(), m = now.getMinutes() + s / 60, h = (now.getHours() % 12) + m / 60;
    $("hand-h").setAttribute("transform", `rotate(${h * 30} 50 50)`);
    $("hand-m").setAttribute("transform", `rotate(${m * 6} 50 50)`);
    $("hand-s").setAttribute("transform", `rotate(${s * 6} 50 50)`);
  }
}

/* ---------- Kalender ---------- */
function renderCalendar() {
  $("cal-title").textContent = fmtMonth.format(viewMonth);
  const head = $("cal-head");
  if (!head.childElementCount) DAYS.forEach((d) => head.append(el("span", {}, d)));

  const days = $("cal-days");
  days.replaceChildren();
  const y = viewMonth.getFullYear(), m = viewMonth.getMonth();
  const start = new Date(y, m, 1 - new Date(y, m, 1).getDay());
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const k = keyOf(d);
    const list = state.todos[k];
    const cls = ["cal-day"];
    if (d.getMonth() !== m) cls.push("other");
    if (d.getDay() === 0) cls.push("sun");
    if (k === todayKey) cls.push("today");
    if (k === selectedKey) cls.push("selected");
    if (list && list.some((t) => !t.done)) cls.push("has-todo");
    days.append(el("button", {
      class: cls.join(" "),
      title: fmtLong.format(d),
      onclick: () => {
        selectedKey = k;
        if (d.getMonth() !== m) viewMonth = new Date(d.getFullYear(), d.getMonth(), 1);
        renderCalendar(); renderTodos();
      },
    }, String(d.getDate())));
  }
}
$("cal-prev").onclick = () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1); renderCalendar(); };
$("cal-next").onclick = () => { viewMonth = new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1); renderCalendar(); };
$("cal-today").onclick = () => {
  selectedKey = todayKey;
  const t = new Date(); viewMonth = new Date(t.getFullYear(), t.getMonth(), 1);
  renderCalendar(); renderTodos();
};

/* ---------- To-do per tanggal ---------- */
function todosOf(k) { return state.todos[k] || []; }
function setTodos(k, list) {
  if (list.length) state.todos[k] = list; else delete state.todos[k];
  persist(); renderTodos(); renderCalendar();
}
function renderTodos() {
  const isToday = selectedKey === todayKey;
  document.querySelector("#w-todo h2").textContent = isToday ? "today's to-do ✏️" : "to-do ✏️";
  $("todo-date").textContent = fmtShort.format(fromKey(selectedKey));

  const list = todosOf(selectedKey);
  const ul = $("todo-list");
  ul.replaceChildren();
  if (!list.length) ul.append(el("li", { class: "todo-empty" }, isToday ? "No tasks yet. Time for a coffee ☕" : "No tasks on this day."));
  list.forEach((t) => {
    ul.append(el("li", { class: t.done ? "done" : "" },
      el("input", {
        type: "checkbox", checked: t.done,
        onchange: (e) => setTodos(selectedKey, todosOf(selectedKey).map((x) => x.id === t.id ? { ...x, done: e.target.checked } : x)),
      }),
      el("span", { class: "todo-text" }, t.text),
      el("button", { class: "del-btn", title: "Delete", onclick: () => setTodos(selectedKey, todosOf(selectedKey).filter((x) => x.id !== t.id)) }, "✕"),
    ));
  });
  const done = list.filter((t) => t.done).length;
  $("todo-foot").textContent = list.length ? `${done}/${list.length} done${done === list.length ? " 🎉" : ""}` : "";
}
$("todo-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const input = $("todo-input");
  const text = input.value.trim();
  if (!text) return;
  setTodos(selectedKey, [...todosOf(selectedKey), { id: uid(), text, done: false }]);
  input.value = "";
});

/* ---------- Sticky notes ---------- */
const COLORS = ["yellow", "pink", "blue", "green", "purple"];
function renderNotes() {
  const grid = $("notes-grid");
  grid.replaceChildren();
  if (!state.notes.length) grid.append(el("div", { class: "notes-empty" }, "Click “+ note” to pin a new note."));
  state.notes.forEach((n, i) => {
    const note = el("div", { class: `note c-${n.color}`, style: `--tilt:${i % 2 ? 1.2 : -1.2}deg` });
    const ta = el("textarea", {
      value: n.text, placeholder: "write something…", maxLength: 2000,
      oninput: (e) => { n.text = e.target.value; persist(); },
    });
    const bar = el("div", { class: "note-bar" },
      ...COLORS.map((c) => el("button", {
        class: `color-dot c-${c}`, title: c,
        onclick: () => { n.color = c; note.className = `note c-${c}`; persist(); },
      })),
      el("button", {
        class: "del-btn", title: "Delete note",
        onclick: () => {
          if (n.text.trim() && !confirm("Delete this note?")) return;
          state.notes = state.notes.filter((x) => x.id !== n.id); persist(); renderNotes();
        },
      }, "✕"),
    );
    note.append(ta, bar);
    grid.append(note);
  });
}
$("note-add").onclick = () => {
  state.notes.push({ id: uid(), text: "", color: COLORS[state.notes.length % COLORS.length] });
  persist(); renderNotes();
  const tas = $("notes-grid").querySelectorAll("textarea");
  tas[tas.length - 1]?.focus();
};

/* ---------- Bingkai foto ---------- */
let photoSlot = 0;
function renderPhotos() {
  const row = $("photos-row");
  row.replaceChildren();
  state.photos.forEach((p, i) => {
    const img = el("button", {
      class: "frame-img" + (p.img ? "" : " empty"), title: "Click to change photo",
      onclick: () => { photoSlot = i; $("photo-input").click(); },
    });
    if (p.img) img.style.backgroundImage = `url("${p.img}")`;
    row.append(el("div", { class: "frame", style: `--tilt:${[-3, 2, -1.5][i % 3]}deg` },
      img,
      el("input", {
        class: "frame-caption", value: p.caption || "", placeholder: "caption…", maxLength: 40,
        oninput: (e) => { p.caption = e.target.value; persist(); },
      }),
      p.img ? el("button", { class: "del-btn", title: "Remove photo", onclick: () => { p.img = ""; persist(); renderPhotos(); } }, "✕") : null,
    ));
  });
}
// Foto diperkecil dulu (maks 480px) supaya file data tetap kecil dan aplikasi ringan
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const s = Math.min(1, 480 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL("image/jpeg", 0.85));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read this image")); };
    img.src = url;
  });
}
$("photo-input").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    state.photos[photoSlot].img = await shrinkPhoto(file);
    persist(); renderPhotos();
  } catch (err) { alert(err.message); }
});

/* ---------- Widget bisa digeser (posisi disimpan dalam %) ---------- */
let zTop = 10;
function makeDraggable(w) {
  const h = w.querySelector(".handle");
  w.addEventListener("pointerdown", () => { w.style.zIndex = ++zTop; });
  h.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || e.target.closest("button, input, textarea")) return;
    e.preventDefault();
    h.setPointerCapture(e.pointerId);
    const r = w.getBoundingClientRect();
    const ox = e.clientX - r.left, oy = e.clientY - r.top;
    w.classList.add("dragging");
    const move = (ev) => {
      const W = innerWidth, H = innerHeight;
      const x = Math.min(Math.max(ev.clientX - ox, 0), W - r.width);
      const y = Math.min(Math.max(ev.clientY - oy, 0), H - r.height);
      w.style.left = (x / W * 100).toFixed(2) + "%";
      w.style.top = (y / H * 100).toFixed(2) + "%";
    };
    const up = () => {
      h.removeEventListener("pointermove", move);
      h.removeEventListener("pointerup", up);
      h.removeEventListener("pointercancel", up);
      w.classList.remove("dragging");
      state.layout[w.id] = { left: w.style.left, top: w.style.top };
      persist();
    };
    h.addEventListener("pointermove", move);
    h.addEventListener("pointerup", up);
    h.addEventListener("pointercancel", up);
  });
}

/* ---------- Jam analog ---------- */
function buildAnalogFace() {
  const g = $("ticks");
  if (!g) return;
  const NS = "http://www.w3.org/2000/svg";
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0;
    const a = (i * 6 * Math.PI) / 180;
    const r1 = major ? 40 : 43, r2 = 45;
    const line = document.createElementNS(NS, "line");
    line.setAttribute("x1", 50 + r1 * Math.sin(a)); line.setAttribute("y1", 50 - r1 * Math.cos(a));
    line.setAttribute("x2", 50 + r2 * Math.sin(a)); line.setAttribute("y2", 50 - r2 * Math.cos(a));
    line.setAttribute("class", "tick");
    line.setAttribute("stroke-width", major ? 1.6 : 0.6);
    g.append(line);
    if (major) {
      const t = document.createElementNS(NS, "text");
      t.setAttribute("x", 50 + 33 * Math.sin(a)); t.setAttribute("y", 50 - 33 * Math.cos(a));
      t.setAttribute("class", "num");
      t.textContent = String(i / 5 || 12);
      g.append(t);
    }
  }
}

/* ---------- Baterai (dibaca oleh Rust) ---------- */
async function refreshBattery() {
  const el2 = $("mb-battery");
  if (!el2 || !tauri) return;
  try {
    const p = await tauri.invoke("power_status");
    if (p.percent == null) { el2.hidden = true; return; }
    el2.hidden = false;
    el2.textContent = `${p.charging ? "⚡" : "🔋"} ${p.percent}%`;
  } catch (e) { el2.hidden = true; }
}

/* ---------- Dock ---------- */
const DEFAULT_DOCK = [
  { name: "File Explorer", icon: "📁", target: "shell:MyComputerFolder", c: ["#5ac8fa", "#0a6cff"] },
  { name: "Browser", icon: "🌐", target: "https://www.google.com", c: ["#64d2ff", "#5e5ce6"] },
  { name: "VS Code", icon: "💻", target: "%LOCALAPPDATA%\\Programs\\Microsoft VS Code\\Code.exe", c: ["#3aa0ff", "#0057b8"] },
  { name: "Terminal", icon: "⌨️", target: "shell:AppsFolder\\Microsoft.WindowsTerminal_8wekyb3d8bbwe!App", c: ["#48484a", "#111114"] },
  { name: "Notepad", icon: "📝", target: "notepad.exe", c: ["#ffd60a", "#ff9f0a"] },
  { name: "Calculator", icon: "🧮", target: "calculator:", c: ["#8e8e93", "#3a3a3c"] },
  { name: "Settings", icon: "⚙️", target: "ms-settings:", c: ["#aeaeb2", "#5a5a5f"] },
];
const PALETTE = [["#ff6482", "#d70050"], ["#30d158", "#00873a"], ["#bf5af2", "#7d2ae8"], ["#ff9f0a", "#e65c00"], ["#64d2ff", "#0071e3"]];

function renderDock() {
  const dock = $("dock");
  dock.replaceChildren();
  state.dock.forEach((d) => {
    const btn = el("button", {
      class: "dock-item",
      style: `--c1:${d.c?.[0] || "#6e7bff"};--c2:${d.c?.[1] || "#3a46c8"}`,
      onclick: () => launch(d, btn),
      oncontextmenu: (e) => {
        e.preventDefault();
        if (confirm(`Remove "${d.name}" from the Dock?`)) {
          state.dock = state.dock.filter((x) => x.id !== d.id); persist(); renderDock();
        }
      },
    }, d.icon || "⬜", el("span", { class: "tip" }, d.name));
    dock.append(btn);
  });
  dock.append(el("span", { class: "dock-sep" }));
  dock.append(el("button", {
    class: "dock-item dock-add",
    onclick: () => { $("dock-form").reset(); $("dock-dialog").showModal(); },
  }, "+", el("span", { class: "tip" }, "Add app (right-click an icon to remove it)")));
}

async function launch(d, btn) {
  btn.classList.remove("bounce"); void btn.offsetWidth; btn.classList.add("bounce");
  if (!tauri) { console.log("Open:", d.target); return; }
  try { await tauri.invoke("launch", { target: d.target }); }
  catch (e) { alert(`Could not open ${d.name}:\n${e}`); }
}

if ($("dock-dialog")) $("dock-dialog").addEventListener("close", () => {
  if ($("dock-dialog").returnValue !== "ok") return;
  const f = new FormData($("dock-form"));
  const name = String(f.get("name") || "").trim();
  const target = String(f.get("target") || "").trim();
  if (!name || !target) return;
  state.dock.push({
    id: uid(), name, target,
    icon: String(f.get("icon") || "").trim() || name[0].toUpperCase(),
    c: PALETTE[state.dock.length % PALETTE.length],
  });
  persist(); renderDock();
});

/* ---------- Mulai ---------- */
(async function init() {
  try {
    const saved = await store.load();
    const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
    state = {
      todos: obj(saved.todos),
      notes: Array.isArray(saved.notes) ? saved.notes : [],
      photos: Array.isArray(saved.photos) && saved.photos.length === 3 ? saved.photos : [{}, {}, {}],
      // data dari versi gabungan lama: ambil posisi widget milik style ini
      layout: obj(saved.layout && !saved.layouts ? saved.layout : obj(saved.layouts)[THEME]),
      dock: Array.isArray(saved.dock) ? saved.dock : null,
    };
    canSave = true;
  } catch (e) {
    console.error("Data gagal dibaca, perubahan tidak akan disimpan agar data lama aman:", e);
  }

  document.querySelectorAll(".widget").forEach((w) => {
    const pos = state.layout[w.id];
    if (pos) { w.style.left = pos.left; w.style.top = pos.top; }
    makeDraggable(w);
  });
  buildAnalogFace();
  if ($("dock")) {
    if (!state.dock) state.dock = DEFAULT_DOCK.map((d) => ({ ...d, id: uid() }));
    const RENAME = { Kalkulator: "Calculator", Pengaturan: "Settings" }; // nama lama
    state.dock.forEach((d) => { if (RENAME[d.name]) d.name = RENAME[d.name]; });
    renderDock();
  }
  if ($("mb-battery")) { refreshBattery(); setInterval(refreshBattery, 60000); }

  tick();
  // Sinkron ke awal detik berikutnya, lalu update tiap detik (cuma ganti teks, sangat ringan)
  setTimeout(() => { tick(); setInterval(tick, 1000); }, 1000 - (Date.now() % 1000));

  renderCalendar();
  renderTodos();
  renderNotes();
  renderPhotos();
})();
