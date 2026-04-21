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
                        Amount: <span class="font-bold text-slate-800">${req.amount} Coins (${req.amount} DT)</span> &bull; Ref: ${req.id.substring(0, 8)}
                    </div>
                    <div class="text-xs text-slate-400">
                        Method: ${req.paymentMethod} &bull; Date: ${new Date(req.createdAt).toLocaleString()}
                    </div>
                </div>
                ${req.receiptImage ? `
                <button class="view-receipt bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium transition flex items-center gap-2" data-url="${req.receiptImage}">
                    <i data-lucide="image" class="w-4 h-4"></i> View Receipt
                </button>
                ` : '<span class="text-xs text-slate-400">No receipt</span>'}
                ${req.status === 'pending' ? `
                <div class="flex gap-2 w-full md:w-auto">
                    <button class="reject-recharge flex-1 md:flex-none border border-red-200 hover:bg-red-50 text-red-600 px-4 py-2 rounded-lg text-sm font-medium transition" data-id="${req.id}">Reject</button>
                    <button class="approve-recharge flex-1 md:flex-none bg-primary hover:bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-bold transition" data-id="${req.id}" data-amount="${req.amount}" data-uid="${req.userId}">Approve</button>
                </div>
                ` : ''}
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
