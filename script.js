const weddingDate = new Date("2026-11-24T11:30:00+05:30");
const countdown = document.querySelectorAll("#countdown span b");
const modal = document.querySelector("#modal");
const modalContent = document.querySelector("#modalContent");
const blessingList = document.querySelector("#blessingList");

const blessings = [
  ["Riya Sharma", "Wishing you both a lifetime of happiness!"],
  ["Arjun Mehta", "Congratulations! May your love grow stronger every day."],
  ["Priya & Family", "Best wishes for your new journey together!"]
];

function updateCountdown() {
  const distance = Math.max(0, weddingDate - new Date());
  const seconds = Math.floor(distance / 1000) % 60;
  const minutes = Math.floor(distance / 1000 / 60) % 60;
  const hours = Math.floor(distance / 1000 / 60 / 60) % 24;
  const days = Math.floor(distance / 1000 / 60 / 60 / 24);
  [days, hours, minutes, seconds].forEach((value, index) => {
    countdown[index].textContent = String(value).padStart(2, "0");
  });
}

function renderBlessings() {
  blessingList.innerHTML = blessings.slice(-3).map(([name, message]) => `
    <article class="blessing">
      <img src="assets/avatar.png" alt="">
      <div>
        <strong>${name}</strong>
        <p>${message}</p>
      </div>
    </article>
  `).join("");
}

function showModal(html) {
  modalContent.innerHTML = html;
  modal.showModal();
}

document.querySelector("#calendarBtn").addEventListener("click", () => {
  const start = "20261124T060000Z";
  const end = "20261124T103000Z";
  const text = "Ananya and Rahul Wedding";
  const details = "Wedding ceremony at The Grand Palace, Jaipur, Rajasthan.";
  const location = "The Grand Palace, Jaipur, Rajasthan";
  const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(text)}&dates=${start}/${end}&details=${encodeURIComponent(details)}&location=${encodeURIComponent(location)}`;
  window.open(url, "_blank", "noopener");
});

document.querySelector("#liveBtn").addEventListener("click", () => {
  showModal(`
    <h2>Wedding Live</h2>
    <p>The live stream opens on 24 November 2026 at 11:30 AM.</p>
    <a class="primary-btn" href="https://www.youtube.com/" target="_blank" rel="noreferrer">Open Live Event</a>
  `);
});

document.querySelector("#storyBtn").addEventListener("click", () => {
  showModal(`
    <h2>Our Love Story</h2>
    <p>What began as a quiet conversation became a promise for a lifetime. With family, blessings, laughter, and faith, Ananya and Rahul begin their new chapter together.</p>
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
    title: "Ananya & Rahul Wedding Invitation",
    text: "You are invited to Ananya and Rahul's wedding celebration.",
    url: window.location.href
  };
  if (navigator.share) {
    await navigator.share(shareData);
  } else {
    await navigator.clipboard.writeText(window.location.href);
    showModal("<h2>Invitation Link Copied</h2><p>The page link is ready to share with family and friends.</p>");
  }
});

document.querySelector("#blessingForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#blessingInput");
  const message = input.value.trim();
  if (!message) return;
  blessings.push(["Guest", message]);
  input.value = "";
  renderBlessings();
});

document.querySelector("#closeModal").addEventListener("click", () => modal.close());
modal.addEventListener("click", (event) => {
  if (event.target === modal) modal.close();
});

renderBlessings();
updateCountdown();
setInterval(updateCountdown, 1000);
