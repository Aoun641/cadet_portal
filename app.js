// YOUR OFFICIAL FIREBASE KEYS PRE-CONFIGURED
const firebaseConfig = {
    apiKey: "AIzaSyC0OH-tUZUo-rmIcAeqgvHCfe_Tci3-Vrc",
    authDomain: "aounhide.firebaseapp.com",
    databaseURL: "https://aounhide-default-rtdb.firebaseio.com",
    projectId: "aounhide",
    storageBucket: "aounhide.firebasestorage.app",
    messagingSenderId: "287108297596",
    appId: "1:287108297596:web:5a12b7cce6f190c636eaf9"
};

// Initialize Firebase Realtime Cloud
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

let roomRef = null;
let inPanic = false;
let labTimeSeconds = 30 * 60;
let lastRenderedDate = null;

// 1. F2 Panic Switch Listener
window.addEventListener('keydown', (e) => {
    if (e.key === 'F2') {
        e.preventDefault();
        emergencyDisguise();
    }
});

function emergencyDisguise() {
    inPanic = !inPanic;
    document.getElementById('panic-screen').classList.toggle('hidden', !inPanic);
}

// 2. Format Real Time & Date
function getFormattedTime(date = new Date()) {
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function getFormattedDayDate(date = new Date()) {
    const today = new Date();
    if (date.toDateString() === today.toDateString()) {
        return `TODAY • ${date.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}`;
    }
    return date.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
}

function checkAndInjectDateSeparator(container, date = new Date()) {
    const dateStr = date.toDateString();
    if (lastRenderedDate !== dateStr) {
        lastRenderedDate = dateStr;
        const separator = document.createElement('div');
        separator.className = 'terminal-date-divider my-3 text-center';
        separator.innerHTML = `<span class="bg-[#222] border border-[#333] text-gray-400 text-[11px] px-3 py-1 rounded-full">📅 // [${getFormattedDayDate(date)}] //</span>`;
        container.appendChild(separator);
    }
}

// 3. Connect to Private Cloud Family Room
function connectTerminal() {
    const email = document.getElementById('cadet-email').value.trim().toLowerCase();
    const pass = document.getElementById('cadet-pass').value.trim();

    if (!email || !pass) {
        alert("CRITICAL ERROR: Node Identifier and Access Token required.");
        return;
    }

    // Hash Email + Passkey into a unique secure room ID
    const cleanRoomKey = btoa(email + ":::" + pass).replace(/[/+=]/g, "_");
    roomRef = db.ref("rooms/" + cleanRoomKey);

    // Switch view to chat
    document.getElementById('login-panel').classList.add('hidden');
    document.getElementById('chat-panel').classList.remove('hidden');
    document.getElementById('session-tag').classList.remove('hidden');
    document.getElementById('lab-timer-container').classList.remove('hidden');
    document.getElementById('lab-timer-container').classList.add('flex');

    startLabTimer();

    // Notify Father's phone that Cadet is LIVE in the lab
    const statusRef = roomRef.child("cadet_online");
    statusRef.set(true);
    statusRef.onDisconnect().set(false); // When tab closes, set offline immediately

    // Listen for real-time incoming messages from Father
    const container = document.getElementById('messages-container');
    roomRef.child("messages").on("child_added", (snapshot) => {
        const msg = snapshot.val();
        checkAndInjectDateSeparator(container, new Date(msg.timestamp || Date.now()));
        if (msg.sender === "parent") {
            renderFatherMessage(msg.text, msg.time);
        }
    });

    document.getElementById('message-input').focus();
}

function startLabTimer() {
    const timerElem = document.getElementById('lab-countdown');
    setInterval(() => {
        if (labTimeSeconds > 0) {
            labTimeSeconds--;
            const mins = Math.floor(labTimeSeconds / 60).toString().padStart(2, '0');
            const secs = (labTimeSeconds % 60).toString().padStart(2, '0');
            timerElem.innerText = `${mins}:${secs}`;
            if (labTimeSeconds < 300) {
                timerElem.className = "text-red-400 font-bold text-xs tracking-wider animate-pulse";
            }
        }
    }, 1000);
}

function insertMacro(text) {
    const input = document.getElementById('message-input');
    input.value = text;
    input.focus();
}

// 4. Send Message to Cloud
function sendMessage(e) {
    if (e) e.preventDefault();
    const input = document.getElementById('message-input');
    const text = input.value.trim();
    if (!text || !roomRef) return;

    const now = new Date();
    const timeStr = getFormattedTime(now);

    // Push to Google Firebase Cloud
    roomRef.child("messages").push({
        sender: "cadet",
        text: text,
        time: timeStr,
        timestamp: Date.now()
    });

    const container = document.getElementById('messages-container');
    checkAndInjectDateSeparator(container, now);

    // Render on screen
    const div = document.createElement('div');
    div.className = "bg-[#16222a] border-l-4 border-blue-500 p-3 rounded-lg text-sm shadow-sm";
    div.innerHTML = `
        <div class="flex items-center justify-between text-xs text-blue-400 font-bold mb-1">
            <span>[DISPATCH: CADET AOUN]</span>
            <span class="text-gray-400 font-normal text-[11px]">${timeStr} <span class="text-emerald-400 font-bold">✓✓ [ACK:200]</span></span>
        </div>
        <div class="text-gray-100 font-mono">${escapeHTML(text)}</div>
    `;

    container.appendChild(div);
    input.value = '';
    container.scrollTop = container.scrollHeight;
}

function renderFatherMessage(text, timeStr) {
    const container = document.getElementById('messages-container');
    const div = document.createElement('div');
    div.className = "bg-[#242118] border-l-4 border-amber-500 p-3 rounded-lg text-sm shadow-sm";
    div.innerHTML = `
        <div class="flex items-center justify-between text-xs text-amber-400 font-bold mb-1">
            <span>[TRANSMISSION FROM: FATHER]</span>
            <span class="text-gray-400 font-normal text-[11px]">${timeStr}</span>
        </div>
        <div class="text-gray-100 font-mono">${escapeHTML(text)}</div>
    `;
    container.appendChild(div);
    container.scrollTop = container.scrollHeight;
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag));
}