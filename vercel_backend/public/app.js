import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";
import { getFirestore, collection, query, where, onSnapshot, doc, updateDoc, increment, getDocs, orderBy, setDoc, deleteDoc, getDoc } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD7VRsjeGx3VCtc0fpwFeToAuI6q-cvh2I",
  authDomain: "monprojet-12cac.firebaseapp.com",
  projectId: "monprojet-12cac",
  storageBucket: "monprojet-12cac.firebasestorage.app",
  messagingSenderId: "1003203015443",
  appId: "1:1003203015443:web:82db451cc8833b9a6320e6",
  measurementId: "G-R3J2G7BN0D"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// Active listeners
let unsubRecharges = null;
let unsubRefunds = null;
let unsubUsers = null;
let unsubBlacklist = null;

const ADMIN_EMAIL = "admin@sna3i.com";

// DOM
const loginContainer = document.getElementById('loginContainer');
const dashboardContainer = document.getElementById('dashboardContainer');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');
const tabBtns = document.querySelectorAll('.tab-btn');
const tabContents = document.querySelectorAll('.tab-content');
const rechargeList = document.getElementById('rechargeList');
const refundList = document.getElementById('refundList');
const imageModal = document.getElementById('imageModal');
const modalImage = document.getElementById('modalImage');
const closeModal = document.getElementById('closeModal');
const banModal = document.getElementById('banModal');
const banUserName = document.getElementById('banUserName');
const banUserEmail = document.getElementById('banUserEmail');
const banReason = document.getElementById('banReason');
const cancelBanBtn = document.getElementById('cancelBanBtn');
const confirmBanBtn = document.getElementById('confirmBanBtn');

let pendingBanUser = null; // { uid, email, name }

// ── Auth ──────────────────────────────────────────────────────
onAuthStateChanged(auth, (user) => {
    if (user && user.email === ADMIN_EMAIL) {
        loginContainer.classList.add('hidden');
        dashboardContainer.classList.remove('hidden');
        loadDashboardData();
    } else {
        if (user) signOut(auth);
        loginContainer.classList.remove('hidden');
        dashboardContainer.classList.add('hidden');
        if (unsubRecharges) unsubRecharges();
        if (unsubRefunds) unsubRefunds();
        if (unsubUsers) unsubUsers();
        if (unsubBlacklist) unsubBlacklist();
        if (unsubAlerts) unsubAlerts();
    }
});

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.classList.add('hidden');
    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;
    if (email !== ADMIN_EMAIL) {
        loginError.textContent = "Unauthorized email address.";
        loginError.classList.remove('hidden');
        return;
    }
    try {
        await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
        loginError.textContent = err.message;
        loginError.classList.remove('hidden');
    }
});

logoutBtn.addEventListener('click', () => signOut(auth));

// ── Tabs ──────────────────────────────────────────────────────
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        tabBtns.forEach(b => { b.classList.remove('tab-active'); b.classList.add('tab-inactive'); });
        btn.classList.add('tab-active');
        btn.classList.remove('tab-inactive');
        const targetId = btn.getAttribute('data-target');
        tabContents.forEach(c => c.classList.add('hidden'));
        document.getElementById(targetId).classList.remove('hidden');
        lucide.createIcons();
    });
});

// ── Load All Dashboard Data ───────────────────────────────────
function loadDashboardData() {
    loadRecharges();
    loadRefunds();
    loadUsers();
    loadBlacklist();
    loadAdminAlerts();
}

// ══════════════════════════════════════════════════════════════
// ADMIN ALERTS — AI sends these when it can't decide
// ══════════════════════════════════════════════════════════════
let unsubAlerts = null;

function loadAdminAlerts() {
    const badge       = document.getElementById('alertsBadge');
    const bellBtn     = document.getElementById('alertsBellBtn');
    const bellLabel   = document.getElementById('alertsBellLabel');
    const panel       = document.getElementById('alertsPanel');
    const panelList   = document.getElementById('alertsPanelList');
    const closeBtn    = document.getElementById('closeAlertsPanel');

    if (!badge || !bellBtn) return;

    // Bell toggle
    bellBtn.addEventListener('click', () => {
        panel.classList.toggle('hidden');
        lucide.createIcons();
    });
    closeBtn?.addEventListener('click', () => panel.classList.add('hidden'));

    // Real-time listener on adminAlerts
    unsubAlerts = onSnapshot(
        query(collection(db, 'adminAlerts'), where('read', '==', false)),
        (snap) => {
            const alerts = [];
            snap.forEach(d => alerts.push({ id: d.id, ...d.data() }));
            alerts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

            // Update badge
            const count = alerts.length;
            if (count > 0) {
                badge.textContent = count > 9 ? '9+' : count;
                badge.classList.remove('hidden');
                bellLabel.classList.remove('hidden');
                bellBtn.classList.add('animate-pulse');
            } else {
                badge.classList.add('hidden');
                bellLabel.classList.add('hidden');
                bellBtn.classList.remove('animate-pulse');
            }

            // Render alert cards
            panelList.innerHTML = '';
            if (alerts.length === 0) {
                panelList.innerHTML = '<p class="text-sm text-violet-500 italic">No pending alerts — AI is handling everything ✅</p>';
                return;
            }

            alerts.forEach(alert => {
                const typeIcon  = alert.type === 'recharge' ? '💰' : alert.type === 'refund' ? '🔄' : '👤';
                const typeLabel = alert.type === 'recharge' ? 'Recharge' : alert.type === 'refund' ? 'Refund' : 'User';
                const timeAgo   = formatAlertTime(alert.createdAt);

                const el = document.createElement('div');
                el.className = 'flex items-start gap-3 bg-white border border-violet-200 rounded-xl p-4 shadow-sm';
                el.innerHTML = `
                    <div class="text-2xl flex-shrink-0">${typeIcon}</div>
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2 flex-wrap mb-1">
                            <span class="px-2 py-0.5 bg-violet-100 text-violet-700 text-xs font-bold rounded-full">${typeLabel}</span>
                            <span class="text-xs text-slate-400">${timeAgo}</span>
                        </div>
                        <p class="text-sm font-semibold text-slate-800 truncate">${alert.subject}</p>
                        <p class="text-xs text-slate-500 mt-0.5">${alert.reason}</p>
                    </div>
                    <button class="mark-alert-done flex-shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold transition"
                            data-id="${alert.id}">
                        <i data-lucide="check" class="w-3 h-3"></i> Done
                    </button>`;
                panelList.appendChild(el);
            });

            lucide.createIcons();
            attachAlertDoneListeners();
        }
    );
}

function attachAlertDoneListeners() {
    document.querySelectorAll('.mark-alert-done').forEach(btn => {
        btn.addEventListener('click', async e => {
            const id = e.currentTarget.getAttribute('data-id');
            try {
                await updateDoc(doc(db, 'adminAlerts', id), { read: true });
                showToast('Alert marked as done.', 'green');
            } catch (err) { alert('Error: ' + err.message); }
        });
    });
}

function formatAlertTime(iso) {
    if (!iso) return '';
    const diff = (Date.now() - new Date(iso)) / 1000;
    if (diff < 60)   return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400)return `${Math.floor(diff / 3600)}h ago`;
    return new Date(iso).toLocaleDateString();
}

// ── Recharges ─────────────────────────────────────────────────
function loadRecharges() {
    unsubRecharges = onSnapshot(query(collection(db, 'rechargeRequests')), (snap) => {
        rechargeList.innerHTML = '';
        const requests = [];
        snap.forEach(d => requests.push({ id: d.id, ...d.data() }));
        requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (requests.length === 0) {
            rechargeList.innerHTML = '<p class="text-slate-500 text-center py-6">No recharge requests found.</p>';
            return;
        }
        requests.forEach(req => {
            const el = document.createElement('div');
            el.className = `p-5 rounded-xl border flex flex-col md:flex-row justify-between items-center bg-white shadow-sm hover:shadow-md transition gap-4 ${req.status !== 'pending' ? 'opacity-70' : ''}`;
            let statusBadge = '';
            if (req.status === 'pending') statusBadge = '<span class="px-3 py-1 bg-yellow-100 text-yellow-800 text-sm font-bold rounded-full">Pending</span>';
            else if (req.status === 'approved') statusBadge = '<span class="px-3 py-1 bg-green-100 text-green-800 text-sm font-bold rounded-full">Approved</span>';
            else statusBadge = '<span class="px-3 py-1 bg-red-100 text-red-800 text-sm font-bold rounded-full">Rejected</span>';

            el.innerHTML = `
                <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                        <span class="font-bold text-lg">${req.userName || 'Provider'}</span>
                        ${statusBadge}
                    </div>
                    <div class="text-sm text-slate-500 mb-1">
                        Amount: <span class="font-bold text-slate-800">${req.coinsRequested || req.amount} Coins (${req.amount} DT)</span> &bull; Ref: ${req.id.substring(0, 8)}
                    </div>
                    <div class="text-xs text-slate-400">
                        Method: ${req.paymentMethod || 'N/A'} &bull; Date: ${new Date(req.createdAt).toLocaleString()}
                    </div>
                </div>
                ${req.receiptImage ? `
                <button class="view-receipt bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2" data-url="${req.receiptImage}">
                    <i data-lucide="image" class="w-4 h-4"></i> View Receipt
                </button>
                ` : '<span class="text-xs text-slate-400">No receipt</span>'}
                ${req.status === 'pending' ? `
                <div class="flex flex-col gap-2 flex-shrink-0">
                    <div class="flex gap-2">
                        <button class="reject-recharge border border-red-200 hover:bg-red-50 text-red-600 px-3 py-2 rounded-lg text-sm font-medium transition" data-id="${req.id}">Reject</button>
                        <button class="approve-recharge bg-primary hover:bg-amber-600 text-white px-3 py-2 rounded-lg text-sm font-bold transition" data-id="${req.id}" data-amount="${req.coinsRequested || req.amount}" data-uid="${req.userId}">Approve</button>
                    </div>
                    <button class="ai-analyze-recharge w-full flex items-center justify-center gap-2 bg-violet-600 hover:bg-violet-700 text-white px-3 py-2 rounded-lg text-sm font-bold transition"
                            data-id="${req.id}" data-uid="${req.userId}" data-amount="${req.amount}" data-coins="${req.coinsRequested || req.amount}" data-name="${req.userName || ''}" data-img="${req.receiptImage || ''}">
                        <i data-lucide="bot" class="w-4 h-4"></i> AI Auto-Process
                    </button>
                    <div class="ai-verdict-${req.id} hidden text-xs rounded-lg p-2 mt-1"></div>
                </div>
                ` : req.processedBy === 'AI-Autopilot' ? `
                <span class="text-xs text-violet-600 font-medium flex items-center gap-1">
                    <i data-lucide="bot" class="w-3 h-3"></i> Processed by AI
                </span>` : ''}
            `;
            rechargeList.appendChild(el);
        });
        lucide.createIcons();
        attachRechargeListeners();
    });
}

// ── Refunds ───────────────────────────────────────────────────
function loadRefunds() {
    unsubRefunds = onSnapshot(query(collection(db, 'refundRequests')), (snap) => {
        refundList.innerHTML = '';
        const requests = [];
        snap.forEach(d => requests.push({ id: d.id, ...d.data() }));
        requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (requests.length === 0) {
            refundList.innerHTML = '<p class="text-slate-500 text-center py-6">No refund requests found.</p>';
            return;
        }
        requests.forEach(req => {
            const el = document.createElement('div');
            el.className = `p-5 rounded-xl border flex flex-col md:flex-row justify-between items-center bg-white shadow-sm hover:shadow-md transition gap-4 ${req.status !== 'pending' ? 'opacity-70' : ''}`;
            let statusBadge = '';
            if (req.status === 'pending') statusBadge = '<span class="px-3 py-1 bg-yellow-100 text-yellow-800 text-sm font-bold rounded-full">Pending</span>';
            else if (req.status === 'approved') statusBadge = '<span class="px-3 py-1 bg-green-100 text-green-800 text-sm font-bold rounded-full">Approved</span>';
            else statusBadge = '<span class="px-3 py-1 bg-red-100 text-red-800 text-sm font-bold rounded-full">Rejected</span>';

            el.innerHTML = `
                <div class="flex-1">
                    <div class="flex items-center gap-2 mb-1">
                        <span class="font-bold text-lg">${req.userName}</span>
                        <span class="text-sm text-slate-500">requested refund for client</span>
                        <span class="font-bold text-slate-800">${req.clientName || 'Unknown'}</span>
                        ${statusBadge}
                    </div>
                    <div class="text-sm text-slate-700 bg-slate-50 p-2 rounded truncate mt-2 border">
                        <span class="font-bold text-slate-900">Reason:</span> ${req.reason}
                    </div>
                    <div class="text-xs text-slate-400 mt-2">
                        Booking ID: ${req.bookingId} &bull; Date: ${new Date(req.createdAt).toLocaleString()}
                    </div>
                </div>
                ${req.proofImage ? `
                <button class="view-receipt bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2" data-url="${req.proofImage}">
                    <i data-lucide="image" class="w-4 h-4"></i> View Proof
                </button>
                ` : '<span class="text-xs text-slate-400">No proof</span>'}
                ${req.status === 'pending' ? `
                <div class="flex gap-2 w-full md:w-auto mt-2 md:mt-0">
                    <button class="reject-refund flex-1 md:flex-none border border-red-200 hover:bg-red-50 text-red-600 px-4 py-2 rounded-lg text-sm font-medium transition" data-id="${req.id}">Reject</button>
                    <button class="approve-refund flex-1 md:flex-none bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition flex items-center gap-1" data-id="${req.id}" data-uid="${req.userId}">
                        <i data-lucide="coins" class="w-4 h-4"></i> Approve (+1 Coin)
                    </button>
                </div>
                ` : ''}
            `;
            refundList.appendChild(el);
        });
        lucide.createIcons();
        attachRefundListeners();
    });
}

// ── Users sorted by Coins ─────────────────────────────────────
function loadUsers() {
    const usersList = document.getElementById('usersList');
    const totalUsersCount = document.getElementById('totalUsersCount');

    unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
        usersList.innerHTML = '';
        const users = [];
        snap.forEach(d => users.push({ id: d.id, ...d.data() }));
        // Sort by coins descending
        users.sort((a, b) => (b.coins || 0) - (a.coins || 0));

        const maxCoins = users[0]?.coins || 1;
        totalUsersCount.textContent = `${users.length} total users`;

        if (users.length === 0) {
            usersList.innerHTML = '<p class="text-slate-500 text-center py-6">No users found.</p>';
            return;
        }

        users.forEach((u, index) => {
            const isBanned = u.isBanned === true;
            const coins = u.coins || 0;
            const barWidth = Math.min(100, Math.round((coins / maxCoins) * 100));
            const rank = index + 1;
            const rankColor = rank === 1 ? 'text-amber-500' : rank === 2 ? 'text-slate-400' : rank === 3 ? 'text-amber-700' : 'text-slate-300';

            const el = document.createElement('div');
            el.className = `p-4 rounded-xl border bg-white shadow-sm hover:shadow-md transition ${isBanned ? 'border-red-200 bg-red-50 opacity-80' : 'border-slate-200'}`;
            el.innerHTML = `
                <div class="flex items-center gap-4">
                    <!-- Rank -->
                    <div class="text-2xl font-black ${rankColor} w-8 text-center">#${rank}</div>

                    <!-- Avatar -->
                    <div class="w-10 h-10 rounded-full flex items-center justify-center font-bold text-white text-lg flex-shrink-0"
                         style="background: ${isBanned ? '#ef4444' : `hsl(${(u.fullName || 'U').charCodeAt(0) * 15 % 360}, 60%, 50%)`}">
                        ${(u.fullName || u.email || 'U').charAt(0).toUpperCase()}
                    </div>

                    <!-- Info -->
                    <div class="flex-1 min-w-0">
                        <div class="flex items-center gap-2 flex-wrap">
                            <span class="font-bold text-slate-800 truncate">${u.fullName || 'Unknown'}</span>
                            ${isBanned ? '<span class="px-2 py-0.5 bg-red-100 text-red-700 text-xs font-bold rounded-full flex items-center gap-1"><i data-lucide="ban" class="w-3 h-3"></i> BANNED</span>' : ''}
                        </div>
                        <div class="text-xs text-slate-500 truncate">${u.email || 'No email'}</div>
                        <div class="text-xs text-slate-400">${u.city || ''} ${u.region ? '&bull; ' + u.region : ''}</div>
                        <!-- Coin bar -->
                        <div class="mt-2 flex items-center gap-2">
                            <div class="coin-bar flex-1">
                                <div class="coin-bar-fill" style="width: ${barWidth}%"></div>
                            </div>
                            <span class="text-xs font-bold text-amber-600 w-14 text-right">${coins} coins</span>
                        </div>
                    </div>

                    <!-- Actions -->
                    <div class="flex gap-2 flex-shrink-0">
                        ${isBanned ? `
                        <button class="unban-btn ban-btn flex items-center gap-1 px-3 py-2 rounded-lg bg-green-50 border border-green-200 hover:bg-green-100 text-green-700 text-sm font-bold"
                                data-uid="${u.id}" data-email="${u.email || ''}" data-name="${u.fullName || 'Unknown'}">
                            <i data-lucide="check-circle" class="w-4 h-4"></i> Unban
                        </button>
                        ` : `
                        <button class="ban-user-btn ban-btn flex items-center gap-1 px-3 py-2 rounded-lg bg-red-50 border border-red-200 hover:bg-red-100 text-red-600 text-sm font-bold"
                                data-uid="${u.id}" data-email="${u.email || ''}" data-name="${u.fullName || 'Unknown'}">
                            <i data-lucide="ban" class="w-4 h-4"></i> Ban
                        </button>
                        `}
                    </div>
                </div>
            `;
            usersList.appendChild(el);
        });

        lucide.createIcons();
        attachUserListeners();
    });
}

// ── Blacklist ─────────────────────────────────────────────────
function loadBlacklist() {
    const blacklistEl = document.getElementById('blacklistUsers');

    unsubBlacklist = onSnapshot(collection(db, 'blacklist'), (snap) => {
        blacklistEl.innerHTML = '';
        const banned = [];
        snap.forEach(d => banned.push({ id: d.id, ...d.data() }));
        banned.sort((a, b) => new Date(b.bannedAt || 0) - new Date(a.bannedAt || 0));

        if (banned.length === 0) {
            blacklistEl.innerHTML = '<div class="text-center py-10 text-slate-400"><p class="text-lg">No banned users</p><p class="text-sm mt-1">The blacklist is empty.</p></div>';
            return;
        }

        banned.forEach(u => {
            const el = document.createElement('div');
            el.className = 'p-4 rounded-xl border border-red-200 bg-red-50 flex flex-col md:flex-row justify-between items-start md:items-center gap-4';
            el.innerHTML = `
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 rounded-full bg-red-200 flex items-center justify-center">
                        <i data-lucide="user-x" class="w-5 h-5 text-red-600"></i>
                    </div>
                    <div>
                        <div class="font-bold text-slate-800">${u.name || 'Unknown'}</div>
                        <div class="text-sm text-slate-500">${u.email || 'No email'}</div>
                        <div class="text-xs text-red-600 font-medium mt-1">Reason: ${u.reason || 'Not specified'}</div>
                        <div class="text-xs text-slate-400">Banned: ${u.bannedAt ? new Date(u.bannedAt).toLocaleString() : 'Unknown'}</div>
                    </div>
                </div>
                <button class="unban-blacklist-btn flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-green-200 hover:bg-green-50 text-green-700 text-sm font-bold transition"
                        data-uid="${u.id}" data-email="${u.email || ''}" data-name="${u.name || 'Unknown'}">
                    <i data-lucide="check-circle" class="w-4 h-4"></i> Remove from Blacklist
                </button>
            `;
            blacklistEl.appendChild(el);
        });

        lucide.createIcons();
        attachBlacklistListeners();
    });
}

// ── Attach user listeners ─────────────────────────────────────
function attachUserListeners() {
    document.querySelectorAll('.ban-user-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const uid = e.currentTarget.getAttribute('data-uid');
            const email = e.currentTarget.getAttribute('data-email');
            const name = e.currentTarget.getAttribute('data-name');
            openBanModal({ uid, email, name });
        });
    });

    document.querySelectorAll('.unban-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const uid = e.currentTarget.getAttribute('data-uid');
            const name = e.currentTarget.getAttribute('data-name');
            if (confirm(`Remove ban for ${name}?`)) {
                await unbanUser(uid);
            }
        });
    });
}

function attachBlacklistListeners() {
    document.querySelectorAll('.unban-blacklist-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const uid = e.currentTarget.getAttribute('data-uid');
            const name = e.currentTarget.getAttribute('data-name');
            if (confirm(`Remove ${name} from blacklist and restore access?`)) {
                await unbanUser(uid);
            }
        });
    });
}

// ── Ban Modal ─────────────────────────────────────────────────
function openBanModal(user) {
    pendingBanUser = user;
    banUserName.textContent = user.name;
    banUserEmail.textContent = user.email;
    banModal.classList.remove('hidden');
    lucide.createIcons();
}

cancelBanBtn.addEventListener('click', () => {
    banModal.classList.add('hidden');
    pendingBanUser = null;
});

confirmBanBtn.addEventListener('click', async () => {
    if (!pendingBanUser) return;
    const { uid, email, name } = pendingBanUser;
    const reason = banReason.value;

    confirmBanBtn.disabled = true;
    confirmBanBtn.innerHTML = '<div class="loader" style="width:16px;height:16px;border-width:2px;"></div>';

    try {
        // 1. Set isBanned on user document
        await updateDoc(doc(db, 'users', uid), {
            isBanned: true,
            bannedAt: new Date().toISOString(),
            banReason: reason,
        });

        // 2. Write to blacklist collection (keyed by uid so it's easy to remove)
        await setDoc(doc(db, 'blacklist', uid), {
            uid,
            email,
            name,
            reason,
            bannedAt: new Date().toISOString(),
        });

        banModal.classList.add('hidden');
        pendingBanUser = null;
        showToast(`${name} has been banned successfully.`, 'red');
    } catch (err) {
        alert('Error banning user: ' + err.message);
    } finally {
        confirmBanBtn.disabled = false;
        confirmBanBtn.innerHTML = '<i data-lucide="ban" class="w-4 h-4"></i> Confirm Ban';
        lucide.createIcons();
    }
});

// ── Unban ─────────────────────────────────────────────────────
async function unbanUser(uid) {
    try {
        await updateDoc(doc(db, 'users', uid), {
            isBanned: false,
            bannedAt: null,
            banReason: null,
        });
        // Remove from blacklist
        const blRef = doc(db, 'blacklist', uid);
        const blSnap = await getDoc(blRef);
        if (blSnap.exists()) await deleteDoc(blRef);
        showToast('User has been unbanned.', 'green');
    } catch (err) {
        alert('Error unbanning user: ' + err.message);
    }
}

// ── Toast ─────────────────────────────────────────────────────
function showToast(message, color = 'green') {
    const toast = document.createElement('div');
    const bg = color === 'red' ? 'bg-red-600' : 'bg-green-600';
    toast.className = `fixed bottom-6 right-6 z-50 ${bg} text-white px-5 py-3 rounded-xl shadow-lg font-medium text-sm transition-all`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// ── Recharge Listeners ────────────────────────────────────────
function attachRechargeListeners() {
    document.querySelectorAll('.approve-recharge').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const uid = e.currentTarget.getAttribute('data-uid');
            const amount = parseInt(e.currentTarget.getAttribute('data-amount'));
            if (confirm(`Approve this recharge of ${amount} coins?`)) {
                await updateDoc(doc(db, 'rechargeRequests', id), { status: 'approved', processedAt: new Date().toISOString() });
                await updateDoc(doc(db, 'users', uid), { coins: increment(amount) });
            }
        });
    });
    document.querySelectorAll('.reject-recharge').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            if (confirm('Reject this recharge request?')) {
                await updateDoc(doc(db, 'rechargeRequests', id), { status: 'rejected', processedAt: new Date().toISOString() });
            }
        });
    });
    document.querySelectorAll('.view-receipt').forEach(btn => {
        btn.addEventListener('click', (e) => {
            modalImage.src = e.currentTarget.getAttribute('data-url');
            imageModal.classList.remove('hidden');
        });
    });


    // AI Auto-Process button
    document.querySelectorAll('.ai-analyze-recharge').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id     = e.currentTarget.getAttribute('data-id');
            const uid    = e.currentTarget.getAttribute('data-uid');
            const amount = parseFloat(e.currentTarget.getAttribute('data-amount'));
            const coins  = parseInt(e.currentTarget.getAttribute('data-coins'));
            const name   = e.currentTarget.getAttribute('data-name');
            const img    = e.currentTarget.getAttribute('data-img');
            const verdictEl = document.querySelector('.ai-verdict-' + id);

            e.currentTarget.disabled = true;
            e.currentTarget.innerHTML = '<div class="loader" style="width:14px;height:14px;border-width:2px;display:inline-block;margin-right:6px;"></div> Analyzing receipt...';

            try {
                const resp = await fetch('/api/aiAgent', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: 'analyze_recharge',
                        data: { requestId: id, userId: uid, amount, coinsRequested: coins, userName: name, receiptImageUrl: img }
                    })
                });
                const result = await resp.json();
                const isApprove = result.recommendation === 'approve';
                const isReject  = result.recommendation === 'reject';

                if (verdictEl) {
                    verdictEl.classList.remove('hidden');
                    const cls = isApprove
                        ? 'bg-green-50 text-green-700 border border-green-200'
                        : isReject
                        ? 'bg-red-50 text-red-700 border border-red-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200';
                    verdictEl.className = 'ai-verdict-' + id + ' text-xs rounded-lg p-2 mt-1 ' + cls;
                    const icon  = isApprove ? '\u2705' : isReject ? '\u274c' : '\u26a0\ufe0f';
                    const acted = result.autoActioned ? '<strong>Auto-actioned</strong>' : 'Sent to Alerts \uD83D\uDD14';
                    verdictEl.innerHTML = icon + ' <strong>' + (result.recommendation || 'review').toUpperCase() + '</strong>'
                        + ' (' + (result.confidence || '?') + '%) \u2014 ' + acted
                        + '<br><span class="opacity-80">' + (result.reason || '') + '</span>'
                        + (result.imageVerdict ? '<br><span class="opacity-60">Image: ' + result.imageVerdict + '</span>' : '');
                }

                showToast(
                    result.autoActioned
                        ? 'AI Auto-' + result.recommendation + 'd recharge for ' + name + ' \u2705'
                        : 'AI unsure \u2014 sent to your Alerts Bell \uD83D\uDD14',
                    isApprove ? 'green' : isReject ? 'red' : 'green'
                );

            } catch (err) {
                if (verdictEl) { verdictEl.classList.remove('hidden'); verdictEl.textContent = 'Error: ' + err.message; }
                showToast('AI error: ' + err.message, 'red');
            } finally {
                e.currentTarget.disabled = false;
                e.currentTarget.innerHTML = '<i data-lucide="bot" class="w-4 h-4"></i> AI Auto-Process';
                lucide.createIcons();
            }
        });
    });
}

// ── Refund Listeners ──────────────────────────────────────────
function attachRefundListeners() {
    document.querySelectorAll('.approve-refund').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const uid = e.currentTarget.getAttribute('data-uid');
            if (confirm('Approve refund? The provider will receive 1 Coin back.')) {
                await updateDoc(doc(db, 'refundRequests', id), { status: 'approved', processedAt: new Date().toISOString() });
                await updateDoc(doc(db, 'users', uid), { coins: increment(1) });
            }
        });
    });
    document.querySelectorAll('.reject-refund').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            if (confirm('Reject this refund request?')) {
                await updateDoc(doc(db, 'refundRequests', id), { status: 'rejected', processedAt: new Date().toISOString() });
            }
        });
    });
    document.querySelectorAll('.view-receipt').forEach(btn => {
        btn.addEventListener('click', (e) => {
            modalImage.src = e.currentTarget.getAttribute('data-url');
            imageModal.classList.remove('hidden');
        });
    });
}

// ── Modal close ───────────────────────────────────────────────
closeModal.addEventListener('click', () => { imageModal.classList.add('hidden'); modalImage.src = ''; });
imageModal.addEventListener('click', (e) => { if (e.target === imageModal) { imageModal.classList.add('hidden'); modalImage.src = ''; }});

// ══════════════════════════════════════════════════════════════
// AI AGENT
// ══════════════════════════════════════════════════════════════

// Move AI tab panel into <main> so the tab system can show/hide it
(function moveAiTab() {
    const aiTab = document.getElementById('aiAgentTab');
    const mainEl = document.querySelector('main');
    if (aiTab && mainEl && !mainEl.contains(aiTab)) mainEl.appendChild(aiTab);
})();

// Hook up Run Fraud Scan button
const runAiBtn = document.getElementById('runAiScanBtn');
if (runAiBtn) runAiBtn.addEventListener('click', runFraudScan);

// ── Run Fraud Scan ────────────────────────────────────────────
async function runFraudScan() {
    const runBtn = document.getElementById('runAiScanBtn');
    const statusEl = document.getElementById('aiScanStatus');
    const resultsList = document.getElementById('aiResultsList');
    const statsRow = document.getElementById('aiStatsRow');

    runBtn.disabled = true;
    runBtn.innerHTML = '<div class="loader" style="width:18px;height:18px;border-width:2px;display:inline-block;margin-right:8px;"></div> Scanning...';
    statusEl.textContent = 'AI is analyzing all users...';
    resultsList.innerHTML = '';
    statsRow.classList.add('hidden');

    try {
        const resp = await fetch('/api/aiAgent', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'scan_users' })
        });
        if (!resp.ok) throw new Error('Server error: ' + resp.status);
        const data = await resp.json();

        const flagged = data.flagged || [];
        document.getElementById('aiStatHigh').textContent   = flagged.filter(u => u.risk === 'HIGH').length;
        document.getElementById('aiStatMedium').textContent = flagged.filter(u => u.risk === 'MEDIUM').length;
        document.getElementById('aiStatLow').textContent    = flagged.filter(u => u.risk === 'LOW').length;
        statsRow.classList.remove('hidden');
        statsRow.classList.add('grid');

        statusEl.textContent = `Scan complete — ${flagged.length} flagged, ${data.totalAutoBanned || 0} auto-banned by AI.` +
            (data.hasGemini ? ' (Gemini AI active ✨)' : ' (Rule-based mode)');

        if (flagged.length === 0) {
            resultsList.innerHTML = '<div class="text-center py-12 text-slate-400"><p class="text-3xl mb-2">✅</p><p class="font-medium">No suspicious users detected.</p></div>';
        } else {
            renderFlaggedUsers(flagged);
        }
    } catch (err) {
        statusEl.textContent = 'Error: ' + err.message;
        resultsList.innerHTML = `<p class="text-red-500 text-center py-6">${err.message}</p>`;
    } finally {
        runBtn.disabled = false;
        runBtn.innerHTML = '<i data-lucide="scan-search" class="w-5 h-5"></i> Run Fraud Scan';
        lucide.createIcons();
    }
}

// ── Render Flagged Users ──────────────────────────────────────
function renderFlaggedUsers(flagged) {
    const resultsList = document.getElementById('aiResultsList');
    resultsList.innerHTML = '';

    flagged.forEach(user => {
        const riskClass  = user.risk === 'HIGH' ? 'risk-high' : user.risk === 'MEDIUM' ? 'risk-medium' : 'risk-low';
        const badgeClass = user.risk === 'HIGH' ? 'ai-badge-high' : user.risk === 'MEDIUM' ? 'ai-badge-medium' : 'ai-badge-low';
        const riskIcon   = user.risk === 'HIGH' ? '🔴' : user.risk === 'MEDIUM' ? '🟡' : '🟢';
        const barColor   = user.fraudScore >= 70 ? '#ef4444' : user.fraudScore >= 50 ? '#f59e0b' : '#22c55e';
        const reasonsHtml = (user.reasons || []).map(r =>
            `<li class="flex items-start gap-2 text-sm text-slate-600"><span class="text-slate-400 mt-0.5">•</span>${r}</li>`
        ).join('');
        const initials = (user.name || 'U').charAt(0).toUpperCase();
        const hue = (user.name || 'U').charCodeAt(0) * 15 % 360;

        const el = document.createElement('div');
        el.className = `${riskClass} p-5 rounded-xl shadow-sm mb-3`;
        el.innerHTML = `
            <div class="flex flex-col md:flex-row md:items-start gap-4">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-3">
                        <div class="w-10 h-10 rounded-full flex items-center justify-center font-bold text-white text-lg flex-shrink-0"
                             style="background:hsl(${hue},55%,48%)">${initials}</div>
                        <div class="flex-1">
                            <div class="font-bold text-slate-800">${user.name}</div>
                            <div class="text-xs text-slate-500">${user.email}</div>
                        </div>
                        <span class="${badgeClass} px-2 py-0.5 rounded-full text-xs font-bold">${riskIcon} ${user.risk}</span>
                    </div>
                    <div class="flex items-center gap-3 mb-3">
                        <span class="text-xs text-slate-500 w-24 flex-shrink-0">Fraud Score</span>
                        <div class="flex-1 h-2 rounded-full bg-slate-200 overflow-hidden">
                            <div class="h-full rounded-full" style="width:${user.fraudScore}%;background:${barColor}"></div>
                        </div>
                        <span class="text-xs font-bold text-slate-700 w-12 text-right">${user.fraudScore}/100</span>
                    </div>
                    <ul class="space-y-1 mb-2">${reasonsHtml}</ul>
                    <div class="text-xs text-slate-400">💰 ${user.coins} coins &bull; ✅ ${user.rechargeCount} approved deposits</div>
                </div>
                <div class="flex flex-col gap-2 flex-shrink-0">
                    <button class="ai-ban-btn flex items-center gap-2 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition"
                            data-uid="${user.userId}" data-name="${user.name}" data-email="${user.email}">
                        <i data-lucide="ban" class="w-4 h-4"></i> Ban
                    </button>
                    <button class="ai-whitelist-btn flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-sm font-medium transition"
                            data-uid="${user.userId}" data-name="${user.name}">
                        <i data-lucide="shield-check" class="w-4 h-4"></i> Whitelist
                    </button>
                </div>
            </div>`;
        resultsList.appendChild(el);
    });

    lucide.createIcons();
    attachAiActionListeners();
}

// ── AI Ban / Whitelist listeners ──────────────────────────────
function attachAiActionListeners() {
    document.querySelectorAll('.ai-ban-btn').forEach(btn => {
        btn.addEventListener('click', e => {
            // capture before any async/navigation
            const uid   = e.currentTarget.getAttribute('data-uid');
            const name  = e.currentTarget.getAttribute('data-name');
            const email = e.currentTarget.getAttribute('data-email') || '';
            openBanModal({ uid, email, name });
        });
    });
    document.querySelectorAll('.ai-whitelist-btn').forEach(btn => {
        btn.addEventListener('click', async e => {
            // Save references BEFORE any await — e.currentTarget becomes null after await
            const uid  = e.currentTarget.getAttribute('data-uid');
            const name = e.currentTarget.getAttribute('data-name');
            const card = e.currentTarget.closest('[class*="risk-"]');
            if (confirm(`Mark ${name} as trusted? AI won't flag them again.`)) {
                try {
                    await updateDoc(doc(db, 'users', uid), { aiWhitelisted: true });
                    card?.remove();   // safe — captured before await
                    showToast(`${name} whitelisted successfully.`, 'green');
                } catch (err) { alert('Error: ' + err.message); }
            }
        });
    });
}
