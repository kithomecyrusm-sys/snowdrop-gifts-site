const giftIcons = {
  gift: "🎁",
  letter: "💌",
  kiss: "💋",
  hug: "🧸",
  snow: "❄️"
};

let room = sessionStorage.getItem("snowdrop-room") || "";
let password = sessionStorage.getItem("snowdrop-password") || "";
let gifts = [];
let activeGift = null;

const roomName = document.querySelector("#roomName");
const giftGrid = document.querySelector("#giftGrid");
const giftCount = document.querySelector("#giftCount");
const sendDialog = document.querySelector("#sendDialog");
const openDialog = document.querySelector("#openDialog");
const roomDialog = document.querySelector("#roomDialog");
const giftReveal = document.querySelector("#giftReveal");
const toast = document.querySelector("#toast");

function apiUrl(action) {
  const isLocal = ["localhost", "127.0.0.1"].includes(window.location.hostname);
  return isLocal
    ? `/api/${action}`
    : `/.netlify/functions/api?action=${encodeURIComponent(action)}`;
}

roomName.textContent = room || "choose a room";
document.querySelector("#roomInput").value = room;
document.querySelector("#fromName").value = localStorage.getItem("snowdrop-name") || "";

async function loadGifts() {
  if (!room || !password) return;
  try {
    const response = await fetch(apiUrl("gifts/list"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room, password })
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Could not load gifts");
    }
    gifts = await response.json();
    renderGifts();
  } catch (error) {
    showToast(error.message);
  }
}

function renderGifts() {
  giftCount.textContent = gifts.length;

  if (!gifts.length) {
    giftGrid.innerHTML = `
      <div class="empty-state">
        <div><span style="font-size:34px">🕯️</span><br /><br />No gifts here yet.<br />Send the first one to start the magic.</div>
      </div>`;
    return;
  }

  giftGrid.innerHTML = [...gifts].reverse().map(gift => `
    <article class="gift-card" data-id="${gift.id}" data-opened="${gift.opened}" tabindex="0" aria-label="Open gift from ${escapeHtml(gift.from)}">
      <div class="mini-box">${gift.reaction || giftIcons[gift.type] || "🎁"}</div>
      <div class="gift-meta">
        <span class="from">From ${escapeHtml(gift.from)}</span>
        <h3>${gift.opened ? `For ${escapeHtml(gift.to)}` : "A surprise awaits"}</h3>
        <p>${escapeHtml(gift.message || "Something lovely is inside...")}</p>
        <span class="gift-state">${gift.opened ? "Opened" : "Ready to open"}${gift.reaction ? ` · ${gift.reaction}` : ""}</span>
      </div>
    </article>
  `).join("");
}

function escapeHtml(value) {
  const element = document.createElement("span");
  element.textContent = value;
  return element.innerHTML;
}

document.querySelector("#sendGiftButton").addEventListener("click", () => sendDialog.showModal());
document.querySelector("#roomButton").addEventListener("click", () => roomDialog.showModal());
document.querySelector("#refreshButton").addEventListener("click", loadGifts);

document.querySelectorAll("[data-close]").forEach(button => {
  button.addEventListener("click", () => document.querySelector(`#${button.dataset.close}`).close());
});

document.querySelector("#giftForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const name = data.get("from").trim();
  localStorage.setItem("snowdrop-name", name);

  try {
    const response = await fetch(apiUrl("gifts"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        room,
        password,
        from: name,
        to: data.get("to"),
        type: data.get("type"),
        message: data.get("message"),
        color: data.get("color")
      })
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Could not send gift");
    }
    sendDialog.close();
    form.reset();
    document.querySelector("#fromName").value = name;
    showToast("Your gift is wrapped and sent!");
    await loadGifts();
  } catch (error) {
    showToast(error.message);
  }
});

giftGrid.addEventListener("click", event => {
  const card = event.target.closest(".gift-card");
  if (card) openGift(card.dataset.id);
});
giftGrid.addEventListener("keydown", event => {
  if (event.key !== "Enter") return;
  const card = event.target.closest(".gift-card");
  if (card) openGift(card.dataset.id);
});

async function openGift(id) {
  activeGift = gifts.find(gift => gift.id === id);
  if (!activeGift) return;

  giftReveal.innerHTML = `
    <div class="reveal-icon">${giftIcons[activeGift.type] || "🎁"}</div>
    <p class="eyebrow">A GIFT FOR ${escapeHtml(activeGift.to).toUpperCase()}</p>
    <h2>With love, ${escapeHtml(activeGift.from)}</h2>
    <p class="reveal-message">${escapeHtml(activeGift.message || "A little bit of Christmas magic, just for you.")}</p>
    <div class="reactions" aria-label="React to this gift">
      <button type="button" data-reaction="❤️" aria-label="Love">❤️</button>
      <button type="button" data-reaction="🥹" aria-label="Touched">🥹</button>
      <button type="button" data-reaction="✨" aria-label="Magical">✨</button>
    </div>
  `;
  openDialog.showModal();

  try {
    const response = await fetch(apiUrl("gifts/open"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room, password, id })
    });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || "Could not open gift");
    }
    await loadGifts();
  } catch (error) {
    showToast(error.message);
  }
}

giftReveal.addEventListener("click", async event => {
  const button = event.target.closest("[data-reaction]");
  if (!button || !activeGift) return;

  const response = await fetch(apiUrl("gifts/open"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ room, password, id: activeGift.id, reaction: button.dataset.reaction })
  });
  if (!response.ok) {
    const result = await response.json();
    showToast(result.error || "Could not send your reaction");
    return;
  }
  showToast("Your reaction was sent");
  await loadGifts();
});

document.querySelector("#roomForm").addEventListener("submit", async event => {
  event.preventDefault();
  const button = document.querySelector("#roomSubmit");
  const nextRoom = document.querySelector("#roomInput").value.trim().toLowerCase();
  const nextPassword = document.querySelector("#roomPassword").value;
  button.disabled = true;
  try {
    const response = await fetch(apiUrl("rooms/enter"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ room: nextRoom, password: nextPassword })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Could not join room");
    room = result.room;
    password = nextPassword;
    sessionStorage.setItem("snowdrop-room", room);
    sessionStorage.setItem("snowdrop-password", password);
    roomName.textContent = room;
    roomDialog.close();
    document.querySelector("#roomPassword").value = "";
    showToast(result.created ? "Your room is ready—share its name and password!" : `Joined room: ${room}`);
    gifts = result.gifts;
    renderGifts();
  } catch (error) {
    showToast(error.message);
  } finally {
    button.disabled = false;
  }
});

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(showToast.timeout);
  showToast.timeout = setTimeout(() => toast.classList.remove("visible"), 2600);
}

function startSnow() {
  const canvas = document.querySelector("#snow");
  const context = canvas.getContext("2d");
  let flakes = [];

  function resize() {
    canvas.width = window.innerWidth * devicePixelRatio;
    canvas.height = window.innerHeight * devicePixelRatio;
    context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  }

  function resetFlake(flake) {
    flake.x = Math.random() * window.innerWidth;
    flake.y = -10;
    flake.r = Math.random() * 2 + 0.5;
    flake.speed = Math.random() * 0.7 + 0.25;
    flake.drift = Math.random() * 0.4 - 0.2;
  }

  resize();
  flakes = Array.from({ length: 55 }, () => {
    const flake = {};
    resetFlake(flake);
    flake.y = Math.random() * window.innerHeight;
    return flake;
  });

  function draw() {
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    context.fillStyle = "rgba(255,255,255,0.78)";
    for (const flake of flakes) {
      context.beginPath();
      context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
      context.fill();
      flake.y += flake.speed;
      flake.x += flake.drift;
      if (flake.y > window.innerHeight + 10) resetFlake(flake);
    }
    requestAnimationFrame(draw);
  }

  window.addEventListener("resize", resize);
  draw();
}

if (room && password) {
  loadGifts();
} else {
  roomDialog.showModal();
}
startSnow();
