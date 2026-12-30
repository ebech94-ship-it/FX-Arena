
import { db } from "./firebase.js";

import {
  doc,
  collection,
  onSnapshot,
  setDoc,
  deleteDoc,
  increment,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/11.9.1/firebase-firestore.js";

// Financial literacy statistics only
const stats = {
  reads: doc(db, "websiteStats", "financialLiteracyReads"),
  shares: doc(db, "websiteStats", "financialLiteracyShares"),
  downloads: doc(db, "websiteStats", "financialLiteracyDownloads"),
  online: doc(db, "websiteStats", "financialLiteracyOnline")
};

const isGiftPage =
  window.location.pathname.endsWith("financial-literacy.html");

const elements = {
  reads: "gift-reads",
  shares: "gift-shares",
  downloads: "gift-downloads",
  online: "gift-online"
};

// Update the three permanent counters
["reads", "shares", "downloads"].forEach(key => {
  onSnapshot(stats[key], snapshot => {
    const element = document.getElementById(elements[key]);

    if (element) {
      element.textContent =
        (snapshot.data()?.count || 0).toLocaleString();
    }
  }, error => console.error(`${key} counter error:`, error));
});

// Count one gift-page visit per browser tab session
async function increaseCounter(reference) {
  await setDoc(reference, {
    count: increment(1)
  }, { merge: true });
}

if (isGiftPage && !sessionStorage.getItem("gsGiftRead")) {
  increaseCounter(stats.reads)
    .then(() => sessionStorage.setItem("gsGiftRead", "true"))
    .catch(error => console.error("Read tracking failed:", error));
}

// Track successful share actions
window.trackGiftShare = async function () {
  try {
    await increaseCounter(stats.shares);
  } catch (error) {
    console.error("Share tracking failed:", error);
  }
};

// Track download clicks
window.trackGiftDownload = async function () {
  try {
    await increaseCounter(stats.downloads);
  } catch (error) {
    console.error("Download tracking failed:", error);
  }
};

// Track visitors currently viewing the financial gift page
const onlineSessions = collection(stats.online, "sessions");

let sessionRef = null;
let heartbeat = null;

function updateOnlineCount(snapshot) {
  const now = Date.now();

  const activeCount = snapshot.docs.filter(item => {
    const lastSeen = item.data().lastSeen;

    return lastSeen &&
      now - lastSeen.toMillis() < 45000;
  }).length;

  const element = document.getElementById(elements.online);

  if (element) {
    element.textContent = activeCount.toLocaleString();
  }
}

// Listen on both the homepage and gift page
onSnapshot(
  onlineSessions,
  updateOnlineCount,
  error => console.error("Online counter error:", error)
);

// Only the gift page creates an active visitor session
if (isGiftPage) {
  let sessionId = sessionStorage.getItem("gsGiftOnlineSession");

  if (!sessionId) {
    sessionId =
      window.crypto?.randomUUID?.() ||
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    sessionStorage.setItem("gsGiftOnlineSession", sessionId);
  }

  sessionRef = doc(onlineSessions, sessionId);

  async function updatePresence() {
    try {
      await setDoc(sessionRef, {
        lastSeen: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      console.error("Online presence update failed:", error);
    }
  }

  updatePresence();
  heartbeat = setInterval(updatePresence, 20000);

  window.addEventListener("pagehide", () => {
    clearInterval(heartbeat);

    deleteDoc(sessionRef).catch(error => {
      console.error("Session cleanup failed:", error);
    });
  }, { once: true });
}