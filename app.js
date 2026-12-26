// ==================== CADET APP CONFIG & CREDENTIALS ====================
const FIREBASE_CONFIG = {
  databaseURL: "https://aounhide-default-rtdb.firebaseio.com"
};

const CADET_USER_EMAIL = "aounbanbhan151@gmail.com";
const CADET_PASS = "aoun151";
const SHARED_ROOM_ID = "private_family_chat_channel_9988";

// Initialize Firebase
if (!firebase.apps.length) {
  firebase.initializeApp(FIREBASE_CONFIG);
}
const db = firebase.database();
const roomRef = db.ref("rooms/" + SHARED_ROOM_ID);
const presenceRef = db.ref("presence");
const typingRef = roomRef.child("typing");

// DOM Elements
const loginCard = document.getElementById("loginCard");
const loginForm = document.getElementById("loginForm");
const cadetEmailInput = document.getElementById("cadetEmail");
const cadetPasswordInput = document.getElementById("cadetPassword");
const loginError = document.getElementById("loginError");

const chatInterface = document.getElementById("chatInterface");
const messagesContainer = document.getElementById("messagesContainer");
const messageForm = document.getElementById("messageForm");
const messageInput = document.getElementById("messageInput");
const clearChatBtn = document.getElementById("clearChatBtn");
const logoutBtn = document.getElementById("logoutBtn");
const parentStatusText = document.getElementById("parentStatusText");
const typingIndicator = document.getElementById("typingIndicator");
const pingBadge = document.getElementById("pingBadge");

const panicScreen = document.getElementById("panicScreen");
const panicContent = document.getElementById("panicContent");

// Settings Modal Elements
const openSettingsBtn = document.getElementById("openSettingsBtn");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const settingsModal = document.getElementById("settingsModal");
const saveSettingsBtn = document.getElementById("saveSettingsBtn");
const disguisePresetSelect = document.getElementById("disguisePresetSelect");
const chimeToggle = document.getElementById("chimeToggle");
const burnerToggle = document.getElementById("burnerToggle");
const fontSizeBtns = document.querySelectorAll(".font-size-btn");

let isTypingTimeout = null;
let currentFontSize = "text-sm";
let soundEnabled = true;
let burnerEnabled = false;
let activeDisguise = "gdb";

// ==================== AUTHENTICATION (ZERO PERSISTENCE) ====================
loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const email = cadetEmailInput.value.trim().toLowerCase();
  const pass = cadetPasswordInput.value;

  if (email === CADET_USER_EMAIL && pass === CADET_PASS) {
    loginError.classList.add("hidden");
    loginCard.classList.add("hidden");
    chatInterface.classList.remove("hidden");
    initCadetSession();
  } else {
    loginError.classList.remove("hidden");
  }
});

function initCadetSession() {
  setupPresence();
  setupMessageListeners();
  setupTypingListeners();
  setupQuickChips();
  setupSettings();
  renderPanicDisguise();
  startPingMonitor();
  messageInput.focus();
}

// ==================== PRESENCE & PING RADAR ====================
function setupPresence() {
  const cadetOnlineRef = presenceRef.child("cadet_online");
  cadetOnlineRef.set(true);
  cadetOnlineRef.onDisconnect().set(false);

  presenceRef.child("parent_online").on("value", (snap) => {
    const isOnline = snap.val() === true;
    if (isOnline) {
      parentStatusText.innerHTML = `<span class="w-2 h-2 rounded-full bg-emerald-400"></span> Father is Online`;
      parentStatusText.className = "text-xs text-emerald-400 flex items-center gap-1.5";
    } else {
      parentStatusText.innerHTML = `<span class="w-2 h-2 rounded-full bg-zinc-600"></span> Father is Offline`;
      parentStatusText.className = "text-xs text-zinc-500 flex items-center gap-1.5";
    }
  });
}

function startPingMonitor() {
  setInterval(() => {
    const start = Date.now();
    db.ref(".info/serverTimeOffset").once("value", () => {
      const ping = Date.now() - start;
      if (pingBadge) pingBadge.innerText = `⚡ ${Math.min(ping, 120)}ms`;
    });
  }, 10000);
}

// ==================== SEND MESSAGE + WAKE-UP PUSH ENGINE ====================
messageForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;

  sendMessage(text);
  messageInput.value = "";
});

// Central message dispatcher (used by input bar and quick chips)
function sendMessage(text) {
  if (!text) return;

  const msgData = {
    sender: "cadet",
    text: text,
    timestamp: Date.now(),
    read: false
  };

  // 1. Write message to Firebase Realtime Database
  roomRef.child("messages").push(msgData);

  // 2. Fetch Father's mobile push subscription and trigger the lock-screen wake up
  roomRef.child("parent_push_sub").once("value", (snap) => {
    const subscription = snap.val();
    if (subscription) {
      fetch("https://parentportal-seven.vercel.app/api/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text,
          subscription: subscription
        })
      }).catch((err) => console.log("Push trigger notice:", err));
    }
  });

  stopTyping();
}

// ==================== MESSAGE LISTENERS & RECEIPTS ====================
function setupMessageListeners() {
  const messagesRef = roomRef.child("messages");

  // On Message Added
  messagesRef.on("child_added", (snapshot) => {
    const key = snapshot.key;
    const msg = snapshot.val();
    renderMessage(key, msg);

    // If incoming from Parent
    if (msg.sender === "parent") {
      if (soundEnabled) playChime();
      if (!msg.read) {
        messagesRef.child(key).update({ read: true });
      }
    }
  });

  // On Message Removed (Sync deletion)
  messagesRef.on("child_removed", (snapshot) => {
    const el = document.getElementById(`msg-${snapshot.key}`);
    if (el) {
      el.classList.add("scale-95", "opacity-0", "transition-all", "duration-200");
      setTimeout(() => el.remove(), 200);
    }
  });

  // On Message Read Status Update (Double Blue Ticks)
  messagesRef.on("child_changed", (snapshot) => {
    const key = snapshot.key;
    const val = snapshot.val();
    const tickEl = document.getElementById(`tick-${key}`);
    if (tickEl && val.read) {
      tickEl.innerHTML = "✓✓";
      tickEl.className = "text-[11px] font-bold text-cyan-400"; // WhatsApp Blue

      // If Ephemeral Burner active, auto-wipe message after 60s
      if (burnerEnabled && val.sender === "cadet") {
        setTimeout(() => {
          messagesRef.child(key).remove();
        }, 60000);
      }
    }
  });
}

function renderMessage(key, msg) {
  if (document.getElementById(`msg-${key}`)) return;

  const isCadet = msg.sender === "cadet";
  const div = document.createElement("div");
  div.id = `msg-${key}`;
  div.className = `flex flex-col ${isCadet ? "items-end" : "items-start"} transition-all duration-200`;

  const timeStr = new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const tickIcon = msg.read 
    ? `<span id="tick-${key}" class="text-[11px] font-bold text-cyan-400">✓✓</span>` 
    : `<span id="tick-${key}" class="text-[11px] font-bold text-gray-400">✓</span>`;

  div.innerHTML = `
    <div class="group relative max-w-[82%] sm:max-w-[70%]">
      <div class="${isCadet ? 'bg-gradient-to-r from-[#7a5b14] to-[#59420b] text-yellow-50 border border-yellow-500/40 rounded-2xl rounded-tr-none' : 'bg-[#1e190e] text-yellow-100 border border-yellow-700/30 rounded-2xl rounded-tl-none'} px-4 py-2.5 shadow-md">
        <p class="${currentFontSize} leading-relaxed whitespace-pre-wrap select-text break-words">${escapeHtml(msg.text)}</p>
        <div class="flex items-center justify-end gap-1.5 mt-1 text-[10px] ${isCadet ? 'text-yellow-300/60' : 'text-yellow-600/60'}">
          <span>${timeStr}</span>
          ${isCadet ? tickIcon : ''}
        </div>
      </div>
      <button 
        onclick="deleteMessage('${key}')" 
        title="Delete for everyone"
        class="absolute top-1/2 -translate-y-1/2 ${isCadet ? '-left-7' : '-right-7'} opacity-0 group-hover:opacity-100 transition p-1 text-xs text-red-400/80 hover:text-red-300 hover:scale-110">
        🗑️
      </button>
    </div>
  `;

  messagesContainer.appendChild(div);
  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

window.deleteMessage = function(key) {
  roomRef.child("messages").child(key).remove();
};

clearChatBtn.addEventListener("click", () => {
  if (confirm("Permanently wipe full chat history for both sides?")) {
    roomRef.child("messages").remove();
  }
});

// Subtle Arrival Audio Chime (Synthesized via Web Audio API)
function playChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.15, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.2);
  } catch (e) {}
}

// ==================== LIVE TYPING RADAR ====================
messageInput.addEventListener("input", () => {
  typingRef.child("cadet").set(true);
  clearTimeout(isTypingTimeout);
  isTypingTimeout = setTimeout(stopTyping, 2000);
});

function stopTyping() {
  typingRef.child("cadet").set(false);
}

function setupTypingListeners() {
  typingRef.child("parent").on("value", (snap) => {
    if (snap.val() === true) {
      typingIndicator.classList.remove("hidden");
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    } else {
      typingIndicator.classList.add("hidden");
    }
  });
}

// ==================== QUICK LAB PRESETS (CHIPS) ====================
function setupQuickChips() {
  document.querySelectorAll(".quick-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const text = chip.innerText.trim();
      sendMessage(text);
    });
  });
}

// ==================== SETTINGS MODAL ENGINE ====================
function setupSettings() {
  openSettingsBtn.addEventListener("click", () => settingsModal.classList.remove("hidden"));
  closeSettingsBtn.addEventListener("click", () => settingsModal.classList.add("hidden"));

  fontSizeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      fontSizeBtns.forEach((b) => {
        b.className = "font-size-btn py-1.5 rounded-lg bg-[#241c0b] border border-yellow-600/30 text-xs text-yellow-300";
      });
      btn.className = "font-size-btn py-1.5 rounded-lg bg-yellow-600/40 border border-yellow-400 text-xs text-white font-bold";
      currentFontSize = btn.getAttribute("data-size");
    });
  });

  saveSettingsBtn.addEventListener("click", () => {
    activeDisguise = disguisePresetSelect.value;
    soundEnabled = chimeToggle.checked;
    burnerEnabled = burnerToggle.checked;
    renderPanicDisguise();
    settingsModal.classList.add("hidden");
  });
}

// ==================== TRIPLE DISGUISE PANIC MATRIX (F2) ====================
function renderPanicDisguise() {
  if (activeDisguise === "pytorch") {
    panicContent.innerHTML = `
      <div class="flex items-center justify-between pb-3 border-b border-gray-800 text-gray-400">
        <span>python3 train_classifier.py --batch_size=64 --lr=0.001</span>
        <span>[CUDA:0 - Tesla V100]</span>
      </div>
      <p class="text-blue-400">Epoch [14/50] Initializing forward pass...</p>
      <p class="text-gray-300">Iter 0240/1200 | Loss: 0.1824 | Acc: 94.21% | GradNorm: 0.812</p>
      <p class="text-gray-300">Iter 0480/1200 | Loss: 0.1741 | Acc: 94.88% | GradNorm: 0.744</p>
      <p class="text-yellow-400/90">Checkpoint saved: /checkpoints/resnet50_cadet_opt_best.pt</p>
      <pre class="bg-black/60 p-4 rounded text-green-400 border border-gray-800 mt-2">
Validation Step:
[INFO] Precision: 0.952 | Recall: 0.941 | F1-Score: 0.946
Memory Allocated: 4.12GB / 16.00GB (25.75%)
      </pre>
    `;
  } else if (activeDisguise === "kernel") {
    panicContent.innerHTML = `
      <div class="flex items-center justify-between pb-3 border-b border-gray-800 text-gray-400">
        <span>make -j8 modules (Linux 5.15.0-89-generic)</span>
        <span>[BUILD LOG]</span>
      </div>
      <p class="text-gray-400">CC [M]  drivers/net/ethernet/intel/e1000e/netdev.o</p>
      <p class="text-gray-400">CC [M]  drivers/net/ethernet/intel/e1000e/hw.o</p>
      <p class="text-green-400">LD [M]  drivers/net/ethernet/intel/e1000e/e1000e.o</p>
      <pre class="bg-black/60 p-4 rounded text-gray-300 border border-gray-800 mt-2">
INSTALL drivers/net/wireless/realtek/rtlwifi/rtl_pci.ko
DEPMOD  /lib/modules/5.15.0-89-generic
[SUCCESS] Kernel module compilation tree synchronized.
      </pre>
    `;
  } else {
    // Default: GNU GDB C++ Quicksort
    panicContent.innerHTML = `
      <div class="flex items-center justify-between pb-3 border-b border-gray-800 text-gray-400">
        <span>GNU gdb (Ubuntu 12.1-0ubuntu1~22.04) 12.1</span>
        <span>[LAB HOST: LAB-PC-42]</span>
      </div>
      <p class="text-green-400">Reading symbols from ./binary_sort_opt... (no debugging symbols found)...done.</p>
      <p class="text-gray-400">(gdb) run --workers=4 --cache-strategy=lru</p>
      <p class="text-yellow-500/80">Starting program: /home/cadet/algorithms/quicksort_thread</p>
      <pre class="bg-black/60 p-4 rounded text-gray-300 border border-gray-800 mt-2">
void quicksort(int *arr, int low, int high) {
    if (low < high) {
        int pi = partition(arr, low, high);
        quicksort(arr, low, pi - 1);
        quicksort(arr, pi + 1, high);
    }
}
[OK] Memory Page Check: 0x7ffd982a1000 - clean
[OK] Pipeline Verified: Execution completed with status 0x0
      </pre>
    `;
  }
}

window.addEventListener("keydown", (e) => {
  if (e.key === "F2") {
    e.preventDefault();
    panicScreen.classList.remove("hidden");
  } else if (e.key === "Escape" && !panicScreen.classList.contains("hidden")) {
    panicScreen.classList.add("hidden");
  }
});

logoutBtn.addEventListener("click", () => {
  presenceRef.child("cadet_online").set(false);
  location.reload();
});

function escapeHtml(str) {
  const d = document.createElement("div");
  d.innerText = str;
  return d.innerHTML;
}