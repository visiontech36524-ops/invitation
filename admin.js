/* ─────────────────────────────────────────────
   Utilities
───────────────────────────────────────────── */
function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function token() {
  return document.querySelector("#adminToken").value.trim();
}

function setStatus(el, message, isError = false) {
  el.textContent = message;
  el.classList.toggle("error", isError);
}

/* ─────────────────────────────────────────────
   Tab switching
───────────────────────────────────────────── */
const tabBtns = document.querySelectorAll(".tab-btn");
const tabPanels = document.querySelectorAll(".tab-panel");

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    tabBtns.forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === target);
      b.setAttribute("aria-selected", b.dataset.tab === target ? "true" : "false");
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle("hidden", panel.id !== `tab-${target}`);
    });
  });
});

/* ─────────────────────────────────────────────
   Config / Details tab
───────────────────────────────────────────── */
const configForm = document.querySelector("#configForm");
const configStatus = document.querySelector("#configStatus");

async function loadConfig() {
  try {
    const res = await fetch("/api/config");
    const config = await res.json();

    // Populate text fields
    const textFields = [
      "brideName", "groomName", "weddingDate", "displayDate",
      "displayTime", "venue", "mapQuery", "upiId", "liveUrl", "story"
    ];
    textFields.forEach((key) => {
      const el = configForm.elements[key];
      if (el && config[key] != null) el.value = config[key];
    });

    // Populate photo slots
    const photoMap = {
      bride: config.bridePhotoUrl,
      groom: config.groomPhotoUrl,
      bottom: config.bottomImageUrl,
    };
    Object.entries(photoMap).forEach(([slot, url]) => {
      if (url) applyPhotoPreview(slot, url);
    });

    // Populate gallery
    if (Array.isArray(config.galleryImages)) {
      config.galleryImages.forEach((item) => addGalleryItem(item.id, item.url, item.caption || ""));
      updateGalleryCount();
      syncGalleryActions();
    }
  } catch (err) {
    console.error("Failed to load config:", err);
  }
}

async function saveConfig(event) {
  event.preventDefault();
  setStatus(configStatus, "Saving…");

  const data = Object.fromEntries(new FormData(configForm).entries());

  try {
    const res = await fetch("/api/config", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Token": token(),
      },
      body: JSON.stringify(data),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatus(configStatus, err.error || "Could not save. Check the admin token.", true);
      return;
    }

    setStatus(configStatus, "Saved ✓ — refresh the invitation page to see changes.");
  } catch {
    setStatus(configStatus, "Network error. Please try again.", true);
  }
}

configForm.addEventListener("submit", saveConfig);

/* ─────────────────────────────────────────────
   Photo upload (bride / groom / bottom)
───────────────────────────────────────────── */

// Map slot name → config key
const SLOT_CONFIG_KEY = {
  bride: "bridePhotoUrl",
  groom: "groomPhotoUrl",
  bottom: "bottomImageUrl",
};

function applyPhotoPreview(slot, url) {
  const preview = document.querySelector(`#preview-${slot}`);
  const placeholder = document.querySelector(`#placeholder-${slot}`);
  const clearBtn = document.querySelector(`#clear-${slot}`);

  preview.src = url;
  preview.hidden = false;
  placeholder.hidden = true;
  clearBtn.hidden = false;
}

function clearPhotoPreview(slot) {
  const preview = document.querySelector(`#preview-${slot}`);
  const placeholder = document.querySelector(`#placeholder-${slot}`);
  const clearBtn = document.querySelector(`#clear-${slot}`);

  preview.src = "";
  preview.hidden = true;
  placeholder.hidden = false;
  clearBtn.hidden = true;
}

async function uploadPhoto(slot, file) {
  const progressWrap = document.querySelector(`#progress-${slot}`);
  const progressFill = progressWrap.querySelector(".progress-fill");
  const statusEl = document.querySelector(`#status-${slot}`);

  progressWrap.classList.remove("hidden");
  progressFill.style.width = "0%";
  setStatus(statusEl, "Uploading…");

  // Animate indeterminate progress while uploading
  let fakeProgress = 0;
  const ticker = setInterval(() => {
    fakeProgress = Math.min(fakeProgress + Math.random() * 12, 85);
    progressFill.style.width = `${fakeProgress}%`;
  }, 200);

  try {
    const formData = new FormData();
    formData.append("file", file);

    const res = await fetch("/api/upload", {
      method: "POST",
      headers: { "X-Admin-Token": token() },
      body: formData,
    });

    clearInterval(ticker);
    progressFill.style.width = "100%";

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatus(statusEl, err.error || "Upload failed.", true);
      setTimeout(() => progressWrap.classList.add("hidden"), 800);
      return;
    }

    const { url } = await res.json();

    // Save URL to config immediately
    const configKey = SLOT_CONFIG_KEY[slot];
    const saveRes = await fetch("/api/config", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Token": token(),
      },
      body: JSON.stringify({ [configKey]: url }),
    });

    if (!saveRes.ok) {
      setStatus(statusEl, "Uploaded but could not save URL. Check token.", true);
    } else {
      applyPhotoPreview(slot, url);
      setStatus(statusEl, "Saved ✓");
    }
  } catch {
    clearInterval(ticker);
    setStatus(statusEl, "Network error. Please try again.", true);
  } finally {
    setTimeout(() => {
      progressWrap.classList.add("hidden");
      progressFill.style.width = "0%";
    }, 900);
  }
}

async function removePhoto(slot) {
  const configKey = SLOT_CONFIG_KEY[slot];
  const statusEl = document.querySelector(`#status-${slot}`);

  try {
    const res = await fetch("/api/config", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Token": token(),
      },
      body: JSON.stringify({ [configKey]: "" }),
    });

    if (!res.ok) {
      setStatus(statusEl, "Could not remove. Check token.", true);
      return;
    }

    clearPhotoPreview(slot);
    setStatus(statusEl, "Removed ✓");
  } catch {
    setStatus(statusEl, "Network error.", true);
  }
}

// Wire up file inputs
["bride", "groom", "bottom"].forEach((slot) => {
  const input = document.querySelector(`#input-${slot}`);
  const clearBtn = document.querySelector(`#clear-${slot}`);

  input.addEventListener("change", () => {
    const file = input.files[0];
    if (file) uploadPhoto(slot, file);
    input.value = ""; // reset so same file can be re-selected
  });

  clearBtn.addEventListener("click", () => removePhoto(slot));
});

/* ─────────────────────────────────────────────
   Gallery tab
───────────────────────────────────────────── */
const galleryGrid = document.querySelector("#galleryAdminGrid");
const galleryCountEl = document.querySelector("#galleryCount");
const galleryActions = document.querySelector("#galleryActions");
const galleryStatus = document.querySelector("#galleryStatus");
const galleryUploadStatus = document.querySelector("#galleryUploadStatus");
const galleryProgressFill = document.querySelector("#galleryProgressFill");
const galleryProgressLabel = document.querySelector("#galleryProgressLabel");
const dropZone = document.querySelector("#galleryDropZone");
const galleryFileInput = document.querySelector("#galleryFileInput");

// In-memory list of gallery items (id, url, caption)
let galleryItems = [];

function updateGalleryCount() {
  const n = galleryItems.length;
  galleryCountEl.textContent = `${n} image${n !== 1 ? "s" : ""}`;
}

function syncGalleryActions() {
  galleryActions.style.display = galleryItems.length > 0 ? "flex" : "none";
}

function addGalleryItem(id, url, caption = "") {
  galleryItems.push({ id, url, caption });
  renderGalleryItem(id, url, caption);
}

function renderGalleryItem(id, url, caption) {
  const item = document.createElement("div");
  item.className = "gallery-item";
  item.dataset.id = id;
  item.innerHTML = `
    <div class="gallery-item-img-wrap">
      <img src="${escapeHtml(url)}" alt="Gallery image" loading="lazy">
      <button class="gallery-item-delete" type="button" title="Remove image" aria-label="Remove image">×</button>
    </div>
    <div class="gallery-item-caption">
      <input type="text" placeholder="Caption (optional)" value="${escapeHtml(caption)}" maxlength="120">
    </div>
  `;

  // Delete button
  item.querySelector(".gallery-item-delete").addEventListener("click", () => {
    galleryItems = galleryItems.filter((g) => g.id !== id);
    item.remove();
    updateGalleryCount();
    syncGalleryActions();
  });

  // Caption sync
  item.querySelector("input").addEventListener("input", (e) => {
    const entry = galleryItems.find((g) => g.id === id);
    if (entry) entry.caption = e.target.value;
  });

  galleryGrid.appendChild(item);
}

async function uploadGalleryFiles(files) {
  if (!files.length) return;

  galleryUploadStatus.classList.remove("hidden");
  galleryProgressFill.style.width = "0%";

  let done = 0;
  const total = files.length;

  for (const file of files) {
    galleryProgressLabel.textContent = `Uploading ${done + 1} / ${total}…`;

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "X-Admin-Token": token() },
        body: formData,
      });

      if (res.ok) {
        const { url, filename } = await res.json();
        addGalleryItem(filename, url, "");
      } else {
        const err = await res.json().catch(() => ({}));
        console.warn("Gallery upload failed:", err.error || res.status);
      }
    } catch (err) {
      console.warn("Gallery upload error:", err);
    }

    done++;
    galleryProgressFill.style.width = `${Math.round((done / total) * 100)}%`;
  }

  galleryProgressLabel.textContent = `Done — ${done} of ${total} uploaded.`;
  updateGalleryCount();
  syncGalleryActions();

  setTimeout(() => {
    galleryUploadStatus.classList.add("hidden");
    galleryProgressFill.style.width = "0%";
  }, 1800);
}

async function saveGallery() {
  setStatus(galleryStatus, "Saving…");

  const payload = galleryItems.map((item) => ({
    id: item.id,
    url: item.url,
    caption: item.caption || "",
  }));

  try {
    const res = await fetch("/api/config", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Admin-Token": token(),
      },
      body: JSON.stringify({ galleryImages: payload }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      setStatus(galleryStatus, err.error || "Could not save. Check token.", true);
      return;
    }

    setStatus(galleryStatus, "Gallery saved ✓");
  } catch {
    setStatus(galleryStatus, "Network error. Please try again.", true);
  }
}

// Drop zone events
dropZone.addEventListener("click", () => galleryFileInput.click());
dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") galleryFileInput.click();
});

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});
dropZone.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith("image/"));
  uploadGalleryFiles(files);
});

galleryFileInput.addEventListener("change", () => {
  const files = Array.from(galleryFileInput.files);
  uploadGalleryFiles(files);
  galleryFileInput.value = "";
});

document.querySelector("#saveGalleryBtn").addEventListener("click", saveGallery);

/* ─────────────────────────────────────────────
   Blessings tab
───────────────────────────────────────────── */
const blessingsEl = document.querySelector("#adminBlessings");

async function loadBlessings() {
  blessingsEl.innerHTML = "<p>Loading…</p>";
  try {
    const res = await fetch("/api/blessings");
    const blessings = await res.json();
    blessingsEl.innerHTML = blessings.map((b) => `
      <article class="admin-blessing">
        <div>
          <strong>${escapeHtml(b.name)}</strong>
          <p>${escapeHtml(b.message)}</p>
        </div>
        <button class="danger" type="button" data-id="${escapeHtml(b.id)}">Delete</button>
      </article>
    `).join("") || "<p>No blessings yet.</p>";
  } catch {
    blessingsEl.innerHTML = "<p>Failed to load blessings.</p>";
  }
}

async function deleteBlessing(id) {
  const res = await fetch(`/api/blessings/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-Admin-Token": token() },
  });
  if (res.ok) await loadBlessings();
}

document.querySelector("#refreshBlessings").addEventListener("click", loadBlessings);
blessingsEl.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-id]");
  if (btn) deleteBlessing(btn.dataset.id);
});

/* ─────────────────────────────────────────────
   Init
───────────────────────────────────────────── */
loadConfig();
loadBlessings();
