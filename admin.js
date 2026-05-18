const tokenInput = document.querySelector("#adminToken");
const configForm = document.querySelector("#configForm");
const configStatus = document.querySelector("#configStatus");
const blessingsEl = document.querySelector("#adminBlessings");

function token() {
  return tokenInput.value.trim();
}

function setStatus(message) {
  configStatus.textContent = message;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function loadConfig() {
  const response = await fetch("/api/config");
  const config = await response.json();
  Object.entries(config).forEach(([key, value]) => {
    const field = configForm.elements[key];
    if (field) field.value = value;
  });
}

async function saveConfig(event) {
  event.preventDefault();
  setStatus("Saving...");
  const payload = Object.fromEntries(new FormData(configForm).entries());
  const response = await fetch("/api/config", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Token": token()
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    setStatus("Could not save. Check the admin token.");
    return;
  }

  setStatus("Saved. Refresh the invitation page to see changes.");
}

async function loadBlessings() {
  blessingsEl.innerHTML = "Loading...";
  const response = await fetch("/api/blessings");
  const blessings = await response.json();
  blessingsEl.innerHTML = blessings.map((blessing) => `
    <article class="admin-blessing">
      <div>
        <strong>${escapeHtml(blessing.name)}</strong>
        <p>${escapeHtml(blessing.message)}</p>
      </div>
      <button class="danger" type="button" data-id="${escapeHtml(blessing.id)}">Delete</button>
    </article>
  `).join("") || "<p>No blessings yet.</p>";
}

async function deleteBlessing(id) {
  const response = await fetch(`/api/blessings/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "X-Admin-Token": token() }
  });
  if (response.ok) await loadBlessings();
}

configForm.addEventListener("submit", saveConfig);
document.querySelector("#refreshBlessings").addEventListener("click", loadBlessings);
blessingsEl.addEventListener("click", (event) => {
  const button = event.target.closest("[data-id]");
  if (button) deleteBlessing(button.dataset.id);
});

loadConfig();
loadBlessings();
