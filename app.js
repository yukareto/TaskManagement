const STORAGE_KEY = "taskboard.cards.v1";
const PRIORITY_LABEL = { high: "高", mid: "中", low: "低" };

// カード: { id, title, description, priority, due, status }
let cards = load();
let editingId = null;     // 編集中のカードID(新規なら null)
let targetStatus = "todo"; // 新規追加先のカラム

const dialog = document.getElementById("dialog");
const form = document.getElementById("form");

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cards));
}

function render() {
  document.querySelectorAll(".card-list").forEach((list) => {
    const status = list.dataset.status;
    const items = cards.filter((c) => c.status === status);
    list.textContent = "";
    items.forEach((c) => list.appendChild(createCardEl(c)));
    list.closest(".column").querySelector(".count").textContent = `(${items.length})`;
  });
}

function createCardEl(card) {
  const el = document.createElement("div");
  el.className = "card";
  el.draggable = true;
  el.dataset.id = card.id;

  const title = document.createElement("div");
  title.className = "title";
  title.textContent = card.title;
  el.appendChild(title);

  if (card.description) {
    const desc = document.createElement("div");
    desc.className = "desc";
    desc.textContent = card.description;
    el.appendChild(desc);
  }

  const meta = document.createElement("div");
  meta.className = "meta";
  const badge = document.createElement("span");
  badge.className = `badge ${card.priority}`;
  badge.textContent = `優先度: ${PRIORITY_LABEL[card.priority]}`;
  meta.appendChild(badge);
  if (card.due) {
    const due = document.createElement("span");
    due.className = "due";
    if (card.status !== "done" && card.due < todayStr()) due.classList.add("overdue");
    due.textContent = `期限: ${card.due}`;
    meta.appendChild(due);
  }
  el.appendChild(meta);

  el.addEventListener("click", () => openDialog(card.id));
  el.addEventListener("dragstart", (e) => {
    e.dataTransfer.setData("text/plain", card.id);
    e.dataTransfer.effectAllowed = "move";
    el.classList.add("dragging");
  });
  el.addEventListener("dragend", () => el.classList.remove("dragging"));
  return el;
}

function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---- ダイアログ(追加・編集) ----
function openDialog(id, status) {
  editingId = id || null;
  const card = id ? cards.find((c) => c.id === id) : null;
  if (!card) targetStatus = status || "todo";

  document.getElementById("dialog-title").textContent = card ? "カードを編集" : "カードを追加";
  document.getElementById("f-title").value = card ? card.title : "";
  document.getElementById("f-desc").value = card ? card.description : "";
  document.getElementById("f-priority").value = card ? card.priority : "mid";
  document.getElementById("f-due").value = card ? card.due : "";
  document.getElementById("btn-delete").style.display = card ? "" : "none";
  dialog.showModal();
  document.getElementById("f-title").focus();
}

form.addEventListener("submit", () => {
  const data = {
    title: document.getElementById("f-title").value.trim(),
    description: document.getElementById("f-desc").value.trim(),
    priority: document.getElementById("f-priority").value,
    due: document.getElementById("f-due").value,
  };
  if (!data.title) return;
  if (editingId) {
    Object.assign(cards.find((c) => c.id === editingId), data);
  } else {
    cards.push({ id: crypto.randomUUID(), status: targetStatus, ...data });
  }
  save();
  render();
});

document.getElementById("btn-cancel").addEventListener("click", () => dialog.close());
document.getElementById("btn-delete").addEventListener("click", () => {
  if (!confirm("このカードを削除しますか?")) return;
  cards = cards.filter((c) => c.id !== editingId);
  save();
  render();
  dialog.close();
});

document.querySelectorAll(".add-btn").forEach((btn) =>
  btn.addEventListener("click", () => openDialog(null, btn.dataset.status))
);

// ---- ドラッグ&ドロップ ----
document.querySelectorAll(".card-list").forEach((list) => {
  list.addEventListener("dragover", (e) => {
    e.preventDefault();
    list.classList.add("drag-over");
  });
  list.addEventListener("dragleave", () => list.classList.remove("drag-over"));
  list.addEventListener("drop", (e) => {
    e.preventDefault();
    list.classList.remove("drag-over");
    const id = e.dataTransfer.getData("text/plain");
    const card = cards.find((c) => c.id === id);
    if (!card) return;
    card.status = list.dataset.status;
    // 並び順: ドロップ位置の直前のカードの前に挿入
    const after = [...list.querySelectorAll(".card:not(.dragging)")].find((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    cards = cards.filter((c) => c.id !== id);
    const idx = after ? cards.findIndex((c) => c.id === after.dataset.id) : cards.length;
    cards.splice(idx, 0, card);
    save();
    render();
  });
});

render();
