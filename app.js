// =============================================================================
// 1. SET YOUR CADET EMAIL & PASSWORD
// =============================================================================
const CADET_EMAIL    = "aounbanbhan151@gmail.com";    // <--- Your Cadet Login Email
const CADET_PASS     = "aoun151";          // <--- Your Cadet Login Password

// SHARED CHANNEL (Must match parent_portal exactly)
const SHARED_ROOM_ID = "private_family_chat_channel_9988";

// =============================================================================
// 2. FIREBASE CONFIGURATION
// =============================================================================
const firebaseConfig = {
    apiKey: "AIzaSyC0OH-tUZUo-rmIcAeqgvHCfe_Tci3-Vrc",
    authDomain: "aounhide.firebaseapp.com",
    databaseURL: "https://aounhide-default-rtdb.firebaseio.com",
    projectId: "aounhide",
    storageBucket: "aounhide.firebasestorage.app",
    messagingSenderId: "287108297596",
    appId: "1:287108297596:web:5a12b7cce6f190c636eaf9"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let roomRef = null;
let lastRenderedDate = null;
let labTimerInterval = null;
let audioContext = null;

// DOM Elements
const authScreen = document.getElementById("auth-screen");
const mainApp = document.getElementById("main-app");
const panicScreen = document.getElementById("panic-screen");
const emailInput = document.getElementById("auth-email");
const passInput = document.getElementById("auth-pass");
const authBtn = document.getElementById("auth-btn");
const authError = document.getElementById("auth-error");
const msgContainer = document.getElementById("message-container");
const msgInput = document.getElementById("message-input");
const sendBtn = document.getElementById("send-btn");
const timerDisplay = document.getElementById("timer-display");
const panicToggleBtn = document.getElementById("panic-toggle-btn");

// =============================================================================
// 3. LAB LOGIN (NEVER SAVED LOCALLY ON LAB PC)
// =============================================================================
authBtn.addEventListener("click", () => {
    const enteredEmail = emailInput.value.trim().toLowerCase();
    const enteredPass = passInput.value.trim();

    if (enteredEmail !== CADET_EMAIL.toLowerCase() || enteredPass !== CADET_PASS) {
        authError.innerText = "Invalid credentials. Please verify.";
        authError.classList.remove("hidden");
        return;
    }

    authError.classList.add("hidden");
    emailInput.value = "";
    passInput.value = "";

    roomRef = db.ref("rooms/" + SHARED_ROOM_ID);

    authScreen.classList.add("hidden");
    mainApp.classList.remove("hidden");

    // Track Cadet Lab status
    const presenceRef = roomRef.child("cadet_online");
    presenceRef.set(true);
    presenceRef.onDisconnect().set(false);

    startLabTimer();
    listenForMessages();
});

// F2 Panic Button listeners
window.addEventListener("keydown", (e) => {
    if (e.key === "F2") {
        e.preventDefault();
        panicScreen.classList.toggle("hidden");
    }
});
if (panicToggleBtn) {
    panicToggleBtn.addEventListener("click", () => {
        panicScreen.classList.toggle("hidden");
    });
}

// Send Message Listeners
sendBtn.addEventListener("click", sendMessage);
msgInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

function sendMessage() {
    const text = msgInput.value.trim();
    if (!text || !roomRef) return;

    roomRef.child("messages").push({
        sender: "cadet",
        text: text,
        timestamp: Date.now()
    });

    msgInput.value = "";
    msgInput.focus();
}

function listenForMessages() {
    let isInitialLoad = true;

    roomRef.child("messages").once("value", () => {
        isInitialLoad = false;
    });

    roomRef.child("messages").on("child_added", (snapshot) => {
        const data = snapshot.val();
        renderMessage(data);

        // Chime for incoming message from father
        if (!isInitialLoad && data.sender === "parent") {
            playLuxuryChime();
        }
    });
}

// =============================================================================
// 4. THEME 5 (GOLD LUXURY) MESSAGE RENDERING
// =============================================================================
function renderMessage(data) {
    const isCadet = data.sender === "cadet";
    const dateObj = new Date(data.timestamp);
    const dateStr = dateObj.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    // Date Divider (Gold Capsule)
    if (lastRenderedDate !== dateStr) {
        lastRenderedDate = dateStr;
        const dateBadge = document.createElement("div");
        dateBadge.className = "flex justify-center my-3";
        dateBadge.innerHTML = `<span class="bg-[#181820] text-[#D4AF37] border border-[#D4AF37]/30 text-[11px] font-semibold px-3 py-1 rounded-full shadow">${dateStr}</span>`;
        msgContainer.appendChild(dateBadge);
    }

    const msgDiv = document.createElement("div");
    msgDiv.className = `flex flex-col ${isCadet ? "items-end" : "items-start"} mb-2.5`;

    msgDiv.innerHTML = `
        <div class="max-w-[80%] px-4 py-2.5 rounded-2xl text-[13.5px] leading-relaxed shadow-lg ${
            isCadet 
                ? "bg-gradient-to-br from-[#E2BE58] via-[#C59B27] to-[#A07615] text-[#0A0A0E] font-medium rounded-br-xs shadow-[#D4AF37]/10" 
                : "bg-[#181820] text-stone-200 border border-[#D4AF37]/30 rounded-bl-xs shadow-black"
        }">
            <div class="whitespace-pre-wrap break-words">${escapeHTML(data.text)}</div>
            <div class="flex items-center justify-end gap-1 text-[10px] ${isCadet ? "text-[#3D2C02] font-semibold" : "text-[#D4AF37]/80"} mt-1">
                <span>${timeStr}</span>
                ${isCadet ? '<span class="font-bold text-black">✓✓</span>' : ''}
            </div>
        </div>
    `;

    msgContainer.appendChild(msgDiv);
    msgContainer.scrollTop = msgContainer.scrollHeight;
}

function startLabTimer() {
    let timeLeft = 30 * 60;
    labTimerInterval = setInterval(() => {
        timeLeft--;
        if (timeLeft <= 0) {
            clearInterval(labTimerInterval);
            timerDisplay.innerText = "00:00 (Expired)";
            return;
        }
        const m = Math.floor(timeLeft / 60).toString().padStart(2, "0");
        const s = (timeLeft % 60).toString().padStart(2, "0");
        timerDisplay.innerText = `${m}:${s}`;
    }, 1000);
}

function playLuxuryChime() {
    try {
        if (!audioContext) {
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (audioContext.state === "suspended") {
            audioContext.resume();
        }
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.connect(gain);
        gain.connect(audioContext.destination);

        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, audioContext.currentTime); // D5
        osc.frequency.setValueAtTime(880, audioContext.currentTime + 0.1); // A5
        gain.gain.setValueAtTime(0.2, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.35);

        osc.start();
        osc.stop(audioContext.currentTime + 0.35);
    } catch (e) {}
}

function escapeHTML(str) {
    const p = document.createElement("p");
    p.textContent = str;
    return p.innerHTML;
}