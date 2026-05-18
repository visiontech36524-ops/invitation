let appConfig = {
  brideName: "Ananya",
  groomName: "Rahul",
  weddingDate: "2026-11-24T11:30:00+05:30",
  displayDate: "24 | November | 2026",
  displayTime: "Monday, 11:30 AM Onwards",
  venue: "The Grand Palace, Jaipur, Rajasthan",
  mapQuery: "The Grand Palace Jaipur",
  upiId: "ananyarahul@upi",
  liveUrl: "https://www.youtube.com/",
  story: "What began as a quiet conversation became a promise for a lifetime. With family, blessings, laughter, and faith, Ananya and Rahul begin their new chapter together."
};

const countdown = document.querySelectorAll("#countdown span b");
const modal = document.querySelector("#modal");
const modalContent = document.querySelector("#modalContent");
const blessingList = document.querySelector("#blessingList");

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatDisplayDate(value) {
  return escapeHtml(value).replaceAll("|", "<span>|</span>");
}

function applyConfig(config) {
  appConfig = { ...appConfig, ...config };
  document.querySelector(".names span:first-child").textContent = appConfig.brideName;
  document.querySelector(".names span:last-child").textContent = appConfig.groomName;
  document.querySelector("#displayDate").innerHTML = formatDisplayDate(appConfig.displayDate);
  document.querySelector("#displayTime").textContent = appConfig.displayTime;
  document.querySelector("#displayVenue").textContent = appConfig.venue;
  document.querySelector("#upiId").textContent = appConfig.upiId;
  document.querySelector("#liveLink").href = appConfig.liveUrl;
  document.querySelector("#mapLink").href = `https://maps.google.com/?q=${encodeURIComponent(appConfig.mapQuery || appConfig.venue)}`;
  document.title = `${appConfig.brideName} & ${appConfig.groomName} Wedding Invitation`;
}

function updateCountdown() {
  const weddingDate = new Date(appConfig.weddingDate);
  const distance = Math.max(0, weddingDate - new Date());
  const seconds = Math.floor(distance / 1000) % 60;
  const minutes = Math.floor(distance / 1000 / 60) % 60;
  const hours = Math.floor(distance / 1000 / 60 / 60) % 24;
  const days = Math.floor(distance / 1000 / 60 / 60 / 24);
  [days, hours, minutes, seconds].forEach((value, index) => {
    countdown[index].textContent = String(value).padStart(2, "0");
  });
}

function renderBlessings(blessings) {
  blessingList.innerHTML = blessings.slice(0, 3).map((blessing) => `
    <article class="blessing">
      <img src="assets/avatar.png" alt="">
      <div>
        <strong>${escapeHtml(blessing.name)}</strong>
        <p>${escapeHtml(blessing.message)}</p>
      </div>
    </article>
  `).join("");
}

function showModal(html) {
  modalContent.innerHTML = html;
  modal.showModal();
}

async function loadConfig() {
  try {
    const response = await fetch("/api/config");
    if (!response.ok) throw new Error("Could not load config");
    applyConfig(await response.json());
  } catch {
    applyConfig(appConfig);
  }
}

async function loadBlessings() {
  try {
    const response = await fetch("/api/blessings");
    if (!response.ok) throw new Error("Could not load blessings");
    renderBlessings(await response.json());
  } catch {
    renderBlessings([
      { name: "Riya Sharma", message: "Wishing you both a lifetime of happiness!" },
      { name: "Arjun Mehta", message: "Congratulations! May your love grow stronger every day." },
      { name: "Priya & Family", message: "Best wishes for your new journey together!" }
    ]);
  }
}

document.querySelector("#calendarBtn").addEventListener("click", () => {
  const start = new Date(appConfig.weddingDate).toISOString().replaceAll("-", "").replaceAll(":", "").split(".")[0] + "Z";
  const endDate = new Date(new Date(appConfig.weddingDate).getTime() + 4.5 * 60 * 60 * 1000);
  const end = endDate.toISOString().replaceAll("-", "").replaceAll(":", "").split(".")[0] + "Z";
  const text = `${appConfig.brideName} and ${appConfig.groomName} Wedding`;
  const details = `Wedding ceremony at ${appConfig.venue}.`;
  const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(text)}&dates=${start}/${end}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(appConfig.venue)}`;
  window.open(url, "_blank", "noopener");
});

document.querySelector("#liveBtn").addEventListener("click", () => {
  showModal(`
    <h2>Wedding Live</h2>
    <p>The live stream opens on ${escapeHtml(appConfig.displayDate)} at ${escapeHtml(appConfig.displayTime)}.</p>
    <a class="primary-btn" href="${escapeHtml(appConfig.liveUrl)}" target="_blank" rel="noreferrer">Open Live Event</a>
  `);
});

document.querySelector("#storyBtn").addEventListener("click", () => {
  showModal(`
    <h2>Our Love Story</h2>
    <p>${escapeHtml(appConfig.story)}</p>
  `);
});

document.querySelector("#copyBtn").addEventListener("click", async (event) => {
  await navigator.clipboard.writeText(document.querySelector("#upiId").textContent);
  event.currentTarget.textContent = "Copied";
  setTimeout(() => event.currentTarget.textContent = "Copy UPI ID", 1400);
});

document.querySelector("#galleryBtn").addEventListener("click", () => {
  showModal(`
    <h2>Wedding Gallery</h2>
    <div class="modal-gallery">
      <img src="assets/bride-photo.png" alt="Bride">
      <img src="assets/groom-photo.png" alt="Groom">
      <img src="assets/couple-crop.png" alt="Couple">
      <img src="assets/flowers.png" alt="Flowers">
      <img src="assets/kalash.png" alt="Kalash">
      <img src="assets/elephant.png" alt="Wedding elephant">
      <img src="assets/mandala.png" alt="Mandala">
    </div>
  `);
});

document.querySelector("#shareBtn").addEventListener("click", async () => {
  const shareData = {
    title: `${appConfig.brideName} & ${appConfig.groomName} Wedding Invitation`,
    text: `You are invited to ${appConfig.brideName} and ${appConfig.groomName}'s wedding celebration.`,
    url: window.location.href
  };
  if (navigator.share) {
    await navigator.share(shareData);
  } else {
    await navigator.clipboard.writeText(window.location.href);
    showModal("<h2>Invitation Link Copied</h2><p>The page link is ready to share with family and friends.</p>");
  }
});

document.querySelector("#blessingForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = document.querySelector("#blessingInput");
  const message = input.value.trim();
  if (!message) return;

  const submitButton = event.currentTarget.querySelector("button");
  submitButton.disabled = true;
  try {
    const response = await fetch("/api/blessings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Guest", message })
    });
    if (!response.ok) throw new Error("Could not save blessing");
    input.value = "";
    await loadBlessings();
  } catch {
    showModal("<h2>Not Saved</h2><p>Please try sending your blessing again.</p>");
  } finally {
    submitButton.disabled = false;
  }
});

document.querySelector("#closeModal").addEventListener("click", () => modal.close());
modal.addEventListener("click", (event) => {
  if (event.target === modal) modal.close();
});

async function init() {
  await loadConfig();
  await loadBlessings();
  updateCountdown();
  setInterval(updateCountdown, 1000);
}

init();
