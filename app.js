// =============================================================================
// 1. CREDENTIALS & SHARED CHANNEL
// =============================================================================
const CADET_EMAIL    = "aounbanbhan151@gmail.com";
const CADET_PASS     = "12345678"; // Your Password
const SHARED_ROOM_ID = "private_family_chat_channel_9988";

// =============================================================================
// 2. FIREBASE INITIALIZATION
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

try {
    if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
    }
} catch (e) {
    console.error("Firebase init:", e);
}
const db = firebase.database();

let roomRef = null;
let lastRenderedDate = null;
let audioContext = null;
let ringtoneInterval = null;

// WebRTC Engine Variables
let peerConnection = null;
let localStream = null;
let callTimerInterval = null;
let callSeconds = 0;
let currentCallType = "video";

const rtcConfig = {
    iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" }
    ]
};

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
const panicToggleBtn = document.getElementById("panic-toggle-btn");
const parentStatus = document.getElementById("parent-status");
const statusDot = document.getElementById("status-dot");
const clearAllBtn = document.getElementById("clear-all-btn");

// Call DOM Elements
const startAudioCallBtn = document.getElementById("start-audio-call");
const startVideoCallBtn = document.getElementById("start-video-call");
const callModal = document.getElementById("call-modal");
const incomingCallModal = document.getElementById("incoming-call-modal");
const incomingCallTypeLabel = document.getElementById("incoming-call-type");
const acceptCallBtn = document.getElementById("accept-call-btn");
const rejectCallBtn = document.getElementById("reject-call-btn");
const endCallBtn = document.getElementById("end-call-btn");
const toggleMicBtn = document.getElementById("toggle-mic-btn");
const toggleCamBtn = document.getElementById("toggle-cam-btn");
const localVideo = document.getElementById("local-video");
const remoteVideo = document.getElementById("remote-video");
const localVideoContainer = document.getElementById("local-video-container");
const audioCallPlaceholder = document.getElementById("audio-call-placeholder");
const callStatusLabel = document.getElementById("call-status-label");
const callTimer = document.getElementById("call-timer");

// =============================================================================
// 3. LOGIN CONTROLLER
// =============================================================================
function handleLogin() {
    const enteredEmail = (emailInput.value || "").trim().toLowerCase();
    const enteredPass  = (passInput.value || "").trim();

    if (!enteredEmail || !enteredPass) {
        showError("Please enter both email and password.");
        return;
    }

    if (enteredEmail !== CADET_EMAIL.toLowerCase()) {
        showError("Incorrect email address.");
        return;
    }

    if (enteredPass !== CADET_PASS) {
        showError("Incorrect password.");
        return;
    }

    authError.classList.add("hidden");
    emailInput.value = "";
    passInput.value = "";

    roomRef = db.ref("rooms/" + SHARED_ROOM_ID);

    authScreen.style.setProperty("display", "none", "important");
    mainApp.classList.remove("hidden");
    mainApp.style.setProperty("display", "flex", "important");

    // Online Status in Lab
    const presenceRef = roomRef.child("cadet_online");
    presenceRef.set(true);
    presenceRef.onDisconnect().set(false);

    // Track Parent Presence
    roomRef.child("parent_online").on("value", (snap) => {
        const isOnline = snap.val() === true;
        if (isOnline) {
            parentStatus.innerText = "Online";
            parentStatus.className = "text-[11px] text-emerald-400 font-medium";
            statusDot.className = "absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-[#121217] rounded-full animate-pulse";
        } else {
            parentStatus.innerText = "Offline";
            parentStatus.className = "text-[11px] text-slate-400 font-medium";
            statusDot.className = "absolute bottom-0 right-0 w-3 h-3 bg-slate-500 border-2 border-[#121217] rounded-full";
        }
    });

    listenForMessages();
    listenForCallSignaling();
}

function showError(msg) {
    authError.innerText = msg;
    authError.classList.remove("hidden");
}

authBtn.addEventListener("click", handleLogin);
passInput.addEventListener("keydown", (e) => { if (e.key === "Enter") handleLogin(); });
emailInput.addEventListener("keydown", (e) => { if (e.key === "Enter") handleLogin(); });

// =============================================================================
// 4. PANIC BUTTON (F2) — KILLS ALL MEDIA AND CALLS IMMEDIATELY
// =============================================================================
window.addEventListener("keydown", (e) => {
    if (e.key === "F2") {
        e.preventDefault();
        triggerEmergencyPanic();
    }
});

if (panicToggleBtn) {
    panicToggleBtn.addEventListener("click", triggerEmergencyPanic);
}

function triggerEmergencyPanic() {
    // Kill hardware camera, mic, and connection immediately
    if (peerConnection || localStream) {
        endCall();
    }
    stopRingtone();
    incomingCallModal.classList.add("hidden");
    panicScreen.classList.toggle("hidden");
}

// =============================================================================
// 5. WEBRTC ENGINE (AUDIO & VIDEO CALLS)
// =============================================================================
startAudioCallBtn.addEventListener("click", () => initiateCall("audio"));
startVideoCallBtn.addEventListener("click", () => initiateCall("video"));

async function initiateCall(type) {
    currentCallType = type;
    setupCallUI(type);

    callStatusLabel.innerText = type === "video" ? "Calling Baba (Video)..." : "Calling Baba (Audio)...";
    callModal.classList.remove("hidden");

    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: type === "video" ? { width: { ideal: 640 }, height: { ideal: 480 } } : false
        });
        localVideo.srcObject = localStream;

        peerConnection = new RTCPeerConnection(rtcConfig);
        localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

        peerConnection.ontrack = (event) => {
            remoteVideo.srcObject = event.streams[0];
            callStatusLabel.innerText = "Connected";
            startCallTimer();
        };

        const callRef = roomRef.child("call");
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                callRef.child("cadet_candidates").push(event.candidate.toJSON());
            }
        };

        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);

        await callRef.set({
            status: "ringing",
            caller: "cadet",
            type: type,
            offer: { type: offer.type, sdp: offer.sdp }
        });

        // Listen for parent's answer
        callRef.child("answer").on("value", async (snapshot) => {
            const answer = snapshot.val();
            if (answer && peerConnection && !peerConnection.currentRemoteDescription) {
                await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
            }
        });

        // Listen for parent's ICE candidates
        callRef.child("parent_candidates").on("child_added", async (snapshot) => {
            const data = snapshot.val();
            if (data && peerConnection) {
                try {
                    await peerConnection.addIceCandidate(new RTCIceCandidate(data));
                } catch (err) {}
            }
        });

    } catch (err) {
        alert("Camera or Microphone is unavailable or blocked on this PC.");
        endCall();
    }
}

function listenForCallSignaling() {
    roomRef.child("call").on("value", (snapshot) => {
        const callData = snapshot.val();
        if (!callData) {
            // Call ended
            stopRingtone();
            incomingCallModal.classList.add("hidden");
            if (!callModal.classList.contains("hidden")) {
                cleanUpCallState();
            }
            return;
        }

        // Incoming call from Father
        if (callData.caller === "parent" && callData.status === "ringing") {
            currentCallType = callData.type || "video";
            incomingCallTypeLabel.innerText = currentCallType === "video" ? "Incoming Video Call" : "Incoming Audio Call";
            incomingCallModal.classList.remove("hidden");
            startRingtone();
        }
    });
}

acceptCallBtn.addEventListener("click", async () => {
    stopRingtone();
    incomingCallModal.classList.add("hidden");
    setupCallUI(currentCallType);
    callStatusLabel.innerText = "Connecting...";
    callModal.classList.remove("hidden");

    try {
        localStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: currentCallType === "video" ? { width: { ideal: 640 }, height: { ideal: 480 } } : false
        });
        localVideo.srcObject = localStream;

        peerConnection = new RTCPeerConnection(rtcConfig);
        localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));

        peerConnection.ontrack = (event) => {
            remoteVideo.srcObject = event.streams[0];
            callStatusLabel.innerText = "Connected";
            startCallTimer();
        };

        const callRef = roomRef.child("call");
        peerConnection.onicecandidate = (event) => {
            if (event.candidate) {
                callRef.child("cadet_candidates").push(event.candidate.toJSON());
            }
        };

        const snapshot = await callRef.once("value");
        const callData = snapshot.val();

        if (callData && callData.offer) {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(callData.offer));
            const answer = await peerConnection.createAnswer();
            await peerConnection.setLocalDescription(answer);

            await callRef.update({
                status: "connected",
                answer: { type: answer.type, sdp: answer.sdp }
            });
        }

        callRef.child("parent_candidates").on("child_added", async (snap) => {
            const data = snap.val();
            if (data && peerConnection) {
                try {
                    await peerConnection.addIceCandidate(new RTCIceCandidate(data));
                } catch (e) {}
            }
        });

    } catch (e) {
        alert("Camera or Microphone permission is required to answer.");
        endCall();
    }
});

rejectCallBtn.addEventListener("click", () => {
    stopRingtone();
    incomingCallModal.classList.add("hidden");
    if (roomRef) roomRef.child("call").remove();
});

endCallBtn.addEventListener("click", endCall);

function endCall() {
    stopRingtone();
    if (roomRef) {
        roomRef.child("call").remove();
    }
    cleanUpCallState();
}

function cleanUpCallState() {
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    if (callTimerInterval) {
        clearInterval(callTimerInterval);
        callTimerInterval = null;
    }
    callSeconds = 0;
    callTimer.innerText = "00:00";
    callModal.classList.add("hidden");
    localVideo.srcObject = null;
    remoteVideo.srcObject = null;
}

function setupCallUI(type) {
    if (type === "audio") {
        localVideoContainer.classList.add("hidden");
        remoteVideo.classList.add("hidden");
        audioCallPlaceholder.classList.remove("hidden");
        toggleCamBtn.classList.add("hidden");
    } else {
        localVideoContainer.classList.remove("hidden");
        remoteVideo.classList.remove("hidden");
        audioCallPlaceholder.classList.add("hidden");
        toggleCamBtn.classList.remove("hidden");
    }
}

function startCallTimer() {
    if (callTimerInterval) clearInterval(callTimerInterval);
    callSeconds = 0;
    callTimerInterval = setInterval(() => {
        callSeconds++;
        const m = Math.floor(callSeconds / 60).toString().padStart(2, "0");
        const s = (callSeconds % 60).toString().padStart(2, "0");
        callTimer.innerText = `${m}:${s}`;
    }, 1000);
}

// Media Controls (Mic Mute & Cam Toggle)
toggleMicBtn.addEventListener("click", () => {
    if (localStream) {
        const audioTrack = localStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            toggleMicBtn.innerText = audioTrack.enabled ? "🎤" : "🔇";
            toggleMicBtn.classList.toggle("bg-rose-900", !audioTrack.enabled);
        }
    }
});

toggleCamBtn.addEventListener("click", () => {
    if (localStream) {
        const videoTrack = localStream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            toggleCamBtn.innerText = videoTrack.enabled ? "📹" : "🚫";
            toggleCamBtn.classList.toggle("bg-rose-900", !videoTrack.enabled);
        }
    }
});

// Ringtone Alerts
function startRingtone() {
    stopRingtone();
    playBeep();
    ringtoneInterval = setInterval(playBeep, 2000);
}

function stopRingtone() {
    if (ringtoneInterval) {
        clearInterval(ringtoneInterval);
        ringtoneInterval = null;
    }
}

function playBeep() {
    try {
        if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
        if (audioContext.state === "suspended") audioContext.resume();
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.connect(gain);
        gain.connect(audioContext.destination);
        osc.type = "sine";
        osc.frequency.setValueAtTime(440, audioContext.currentTime);
        osc.frequency.setValueAtTime(480, audioContext.currentTime + 0.15);
        gain.gain.setValueAtTime(0.2, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.6);
        osc.start();
        osc.stop(audioContext.currentTime + 0.6);
    } catch (e) {}
}

// =============================================================================
// 6. MESSAGING & DELETE / CLEAR CHAT
// =============================================================================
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

window.deleteMsg = function(msgKey) {
    if (confirm("Delete this message for everyone?")) {
        if (roomRef) {
            roomRef.child("messages").child(msgKey).remove();
        }
    }
};

clearAllBtn.addEventListener("click", () => {
    if (confirm("Are you sure you want to clear all chat messages?")) {
        if (roomRef) {
            roomRef.child("messages").remove();
            msgContainer.innerHTML = "";
            lastRenderedDate = null;
        }
    }
});

function listenForMessages() {
    let isInitialLoad = true;
    roomRef.child("messages").once("value", () => { isInitialLoad = false; });

    roomRef.child("messages").on("child_added", (snapshot) => {
        const data = snapshot.val();
        if (!data) return;
        renderMessage(snapshot.key, data);

        if (!isInitialLoad && data.sender === "parent") {
            playLuxuryChime();
        }
    });

    roomRef.child("messages").on("child_removed", (snapshot) => {
        const el = document.getElementById("msg-" + snapshot.key);
        if (el) {
            el.style.opacity = "0";
            el.style.transform = "scale(0.9)";
            el.style.transition = "all 0.25s ease";
            setTimeout(() => el.remove(), 250);
        }
    });
}

function renderMessage(key, data) {
    const isCadet = data.sender === "cadet";
    const ts = data.timestamp || Date.now();
    const dateObj = new Date(ts);
    const dateStr = dateObj.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    const timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true });

    if (lastRenderedDate !== dateStr) {
        lastRenderedDate = dateStr;
        const dateBadge = document.createElement("div");
        dateBadge.className = "flex justify-center my-3";
        dateBadge.innerHTML = `<span class="bg-[#181820] text-[#D4AF37] border border-[#D4AF37]/30 text-[11px] font-semibold px-3 py-1 rounded-full shadow">${dateStr}</span>`;
        msgContainer.appendChild(dateBadge);
    }

    const msgDiv = document.createElement("div");
    msgDiv.id = "msg-" + key;
    msgDiv.className = `flex flex-col ${isCadet ? "items-end" : "items-start"} mb-2.5 group`;

    msgDiv.innerHTML = `
        <div class="flex items-center gap-1.5 max-w-[85%] ${isCadet ? "flex-row-reverse" : "flex-row"}">
            <div class="px-4 py-2.5 rounded-2xl text-[13.5px] leading-relaxed shadow-lg ${
                isCadet 
                    ? "bg-gradient-to-br from-[#E2BE58] via-[#C59B27] to-[#A07615] text-[#0A0A0E] font-medium rounded-br-xs shadow-[#D4AF37]/10" 
                    : "bg-[#181820] text-stone-200 border border-[#D4AF37]/30 rounded-bl-xs shadow-black"
            }">
                <div class="whitespace-pre-wrap break-words">${escapeHTML(data.text || "")}</div>
                <div class="flex items-center justify-end gap-1 text-[10px] ${isCadet ? "text-[#3D2C02] font-semibold" : "text-[#D4AF37]/80"} mt-1">
                    <span>${timeStr}</span>
                    ${isCadet ? '<span class="font-bold text-black">✓✓</span>' : ''}
                </div>
            </div>

            <button onclick="window.deleteMsg('${key}')" title="Delete message"
                class="opacity-0 group-hover:opacity-100 hover:text-rose-400 text-stone-500 text-xs p-1.5 rounded-full transition active:scale-90 cursor-pointer">
                🗑️
            </button>
        </div>
    `;

    msgContainer.appendChild(msgDiv);
    msgContainer.scrollTop = msgContainer.scrollHeight;
}

function playLuxuryChime() {
    try {
        if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
        if (audioContext.state === "suspended") audioContext.resume();
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.connect(gain);
        gain.connect(audioContext.destination);
        osc.type = "sine";
        osc.frequency.setValueAtTime(587.33, audioContext.currentTime);
        osc.frequency.setValueAtTime(880, audioContext.currentTime + 0.1);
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