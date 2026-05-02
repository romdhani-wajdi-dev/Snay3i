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
let unsubAlerts = null;
let unsubDashboard = null;
let usersCache = {};

const ADMIN_EMAIL = "admin@sna3i.com";

// DOM Elements
const loginContainer = document.getElementById('loginContainer');
const appContainer = document.getElementById('appContainer');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const logoutBtn = document.getElementById('logoutBtn');

// Navigation
const navBtns = document.querySelectorAll('.nav-btn');
const viewContents = document.querySelectorAll('.view-content');
const subtabBtns = document.querySelectorAll('.subtab-btn');
const hubTabContents = document.querySelectorAll('.hub-tab-content');

// Provider subtabs
const proSubtabBtns = document.querySelectorAll('.pro-subtab-btn');
const proTabContents = document.querySelectorAll('.pro-tab-content');

// Lists
const rechargeList = document.getElementById('rechargeList');
const refundList = document.getElementById('refundList');
const usersList = document.getElementById('usersList');
const blacklistEl = document.getElementById('blacklistUsers');

// Modals
const imageModal = document.getElementById('imageModal');
const modalImage = document.getElementById('modalImage');
const closeModal = document.getElementById('closeModal');
const banModal = document.getElementById('banModal');
const banUserName = document.getElementById('banUserName');
const banUserEmail = document.getElementById('banUserEmail');
const banReason = document.getElementById('banReason');
const cancelBanBtn = document.getElementById('cancelBanBtn');
const confirmBanBtn = document.getElementById('confirmBanBtn');

let pendingBanUser = null; 
let revenueChartInstance = null;

// ── Auth ──────────────────────────────────────────────────────
onAuthStateChanged(auth, (user) => {
    if (user && user.email === ADMIN_EMAIL) {
        loginContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');
        loadDashboardData();
    } else {
        if (user) signOut(auth);
        loginContainer.classList.remove('hidden');
        appContainer.classList.add('hidden');
        unsubscribeAll();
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

function unsubscribeAll() {
    if (unsubRecharges) unsubRecharges();
    if (unsubRefunds) unsubRefunds();
    if (unsubUsers) unsubUsers();
    if (unsubBlacklist) unsubBlacklist();
    if (unsubAlerts) unsubAlerts();
    if (unsubDashboard) unsubDashboard();
}

// ── Navigation (Sidebar & Subtabs) ────────────────────────────
navBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        // Active state
        navBtns.forEach(b => {
            b.classList.remove('sidebar-link-active');
            b.classList.add('sidebar-link-inactive');
        });
        btn.classList.add('sidebar-link-active');
        btn.classList.remove('sidebar-link-inactive');
        
        // Show view
        const targetId = btn.getAttribute('data-view');
        viewContents.forEach(c => c.classList.add('hidden'));
        document.getElementById(targetId).classList.remove('hidden');
        lucide.createIcons();

        if (targetId === 'dashboardView' && !revenueChartInstance) {
            initChart();
        }
    });
});

subtabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        subtabBtns.forEach(b => {
            b.classList.remove('subtab-active');
            b.classList.add('subtab-inactive');
        });
        btn.classList.add('subtab-active');
        btn.classList.remove('subtab-inactive');
        
        const targetId = btn.getAttribute('data-target');
        hubTabContents.forEach(c => c.classList.add('hidden'));
        document.getElementById(targetId).classList.remove('hidden');
        lucide.createIcons();
    });
});

proSubtabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        proSubtabBtns.forEach(b => {
            b.classList.remove('subtab-active');
            b.classList.add('subtab-inactive');
        });
        btn.classList.add('subtab-active');
        btn.classList.remove('subtab-inactive');
        
        const targetId = btn.getAttribute('data-target');
        proTabContents.forEach(c => c.classList.add('hidden'));
        document.getElementById(targetId).classList.remove('hidden');
        lucide.createIcons();
    });
});

// ── Load All Dashboard Data ───────────────────────────────────
function loadDashboardData() {
    loadDashboardStats();
    loadRecharges();
    loadRefunds();
    loadUsers();
    loadBlacklist();
    loadAdminAlerts();
    loadProvidersDirectory();
    loadCategories();
    loadSignals();
    loadTopServices();
    loadOrders();
    setTimeout(initChart, 500); // init chart after a slight delay so canvas is ready
}

// ── Orders: Boost Requests ────────────────────────────────────
let allBoostRequests = [];
let currentBoostFilter = 'all';

function loadOrders() {
    onSnapshot(collection(db, 'boostRequests'), (snap) => {
        allBoostRequests = [];
        snap.forEach(d => allBoostRequests.push({ id: d.id, ...d.data() }));
        allBoostRequests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        // Update stats
        const pending = allBoostRequests.filter(r => r.status === 'pending').length;
        const approved = allBoostRequests.filter(r => r.status === 'approved').length;
        const revenue = approved * 10;

        const pendingCountEl = document.getElementById('pendingBoostCount');
        const statPending = document.getElementById('boostStatPending');
        const statApproved = document.getElementById('boostStatApproved');
        const statRevenue = document.getElementById('boostStatRevenue');

        if (pendingCountEl) pendingCountEl.textContent = pending;
        if (statPending) statPending.textContent = pending;
        if (statApproved) statApproved.textContent = approved;
        if (statRevenue) statRevenue.textContent = `${revenue} DT`;

        renderBoostRequests();
        lucide.createIcons();
    });
}

function renderBoostRequests() {
    const list = document.getElementById('boostRequestsList');
    if (!list) return;

    const filtered = currentBoostFilter === 'all'
        ? allBoostRequests
        : allBoostRequests.filter(r => r.status === currentBoostFilter);

    if (filtered.length === 0) {
        list.innerHTML = `<div class="flex flex-col items-center justify-center h-40 text-slate-400">
            <i data-lucide="inbox" class="w-10 h-10 mb-3 text-slate-300"></i>
            <p class="text-sm font-medium">No ${currentBoostFilter === 'all' ? '' : currentBoostFilter} boost requests.</p>
        </div>`;
        lucide.createIcons();
        return;
    }

    list.innerHTML = filtered.map(req => {
        const statusBadge = req.status === 'pending'
            ? `<span class="text-xs font-bold bg-amber-100 text-amber-700 px-3 py-1 rounded-full">⏳ Pending</span>`
            : req.status === 'approved'
            ? `<span class="text-xs font-bold bg-emerald-100 text-emerald-700 px-3 py-1 rounded-full">✅ Approved</span>`
            : `<span class="text-xs font-bold bg-red-100 text-red-700 px-3 py-1 rounded-full">❌ Rejected</span>`;

        const actions = req.status === 'pending' ? `
            <div class="flex gap-2 mt-3">
                <button onclick="viewProviderProfile('${req.serviceId}')"
                    class="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold py-2 px-3 rounded-lg transition flex items-center justify-center gap-1">
                    <i data-lucide="eye" class="w-4 h-4"></i> Profile
                </button>
                <button onclick="approveBoost('${req.id}', '${req.serviceId}')"
                    class="flex-[2] bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold py-2 px-3 rounded-lg transition flex items-center justify-center gap-1">
                    <i data-lucide="check" class="w-4 h-4"></i> Approve
                </button>
                <button onclick="rejectBoost('${req.id}', '${req.userId}')"
                    class="flex-1 bg-red-100 hover:bg-red-200 text-red-600 text-xs font-bold py-2 px-3 rounded-lg transition flex items-center justify-center gap-1">
                    <i data-lucide="x" class="w-4 h-4"></i> Reject
                </button>
            </div>` : '';

        const date = req.createdAt ? new Date(req.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Unknown';

        return `
        <div class="p-5 hover:bg-slate-50 transition">
            <div class="flex items-start justify-between">
                <div class="flex items-center gap-3">
                    <div class="w-10 h-10 rounded-xl bg-violet-100 text-violet-600 flex items-center justify-center font-bold text-sm flex-shrink-0">
                        ${(req.userName || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <p class="font-bold text-slate-800 text-sm">${req.userName || 'Unknown'}</p>
                        <p class="text-xs text-slate-500">${req.userEmail || ''}</p>
                        <p class="text-xs text-violet-600 font-semibold mt-0.5">📦 ${req.serviceName || 'Service'} &bull; 10 DT</p>
                        <p class="text-xs text-slate-400 mt-0.5">📅 ${date}</p>
                    </div>
                </div>
                <div class="flex flex-col items-end gap-2">
                    ${statusBadge}
                </div>
            </div>
            ${actions}
        </div>`;
    }).join('');

    lucide.createIcons();
}

window.filterBoosts = function(filter) {
    currentBoostFilter = filter;
    ['all', 'pending', 'approved'].forEach(f => {
        const btn = document.getElementById(`boostFilter${f.charAt(0).toUpperCase() + f.slice(1)}`);
        if (btn) {
            btn.className = f === filter
                ? 'px-3 py-1.5 text-xs font-semibold bg-slate-800 text-white rounded-lg'
                : 'px-3 py-1.5 text-xs font-semibold bg-white text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50';
        }
    });
    renderBoostRequests();
};

window.approveBoost = async function(boostId, serviceId) {
    if (!confirm('Approve this boost request? The provider will be boosted for 7 days.')) return;
    try {
        const boostedUntil = new Date();
        boostedUntil.setDate(boostedUntil.getDate() + 7); // 7 days duration

        // 1. Update boost request status
        await updateDoc(doc(db, 'boostRequests', boostId), { status: 'approved', approvedAt: new Date().toISOString() });
        // 2. Set boostedUntil on the professional doc
        if (serviceId) {
            await updateDoc(doc(db, 'professionals', serviceId), { boostedUntil: boostedUntil.toISOString() });
        }
        alert('✅ Boost approved! Provider is now boosted for 7 days.');
    } catch (e) {
        alert('Error: ' + e.message);
    }
};

window.rejectBoost = async function(boostId, userId) {
    if (!confirm('Reject this boost request? The 10 coins will be refunded to the provider.')) return;
    try {
        await updateDoc(doc(db, 'boostRequests', boostId), { status: 'rejected', rejectedAt: new Date().toISOString() });
        if (userId) {
            await updateDoc(doc(db, 'users', userId), { coins: increment(10) });
        }
        alert('❌ Boost rejected and coins refunded.');
    } catch (e) {
        alert('Error: ' + e.message);
    }
};

window.viewProviderProfile = async function(serviceId) {
    if (!serviceId) return;
    try {
        const docSnap = await getDoc(doc(db, 'professionals', serviceId));
        if (docSnap.exists()) {
            const data = docSnap.data();
            document.getElementById('previewProviderImg').src = data.image || 'https://randomuser.me/api/portraits/lego/1.jpg';
            document.getElementById('previewProviderName').textContent = data.name || 'Unknown';
            document.getElementById('previewProviderJob').textContent = data.job || data.category || 'Service Provider';
            document.getElementById('previewProviderRating').textContent = data.rating || 'New';
            document.getElementById('previewProviderJobs').textContent = (data.ratingCount || 0) + ' jobs';
            document.getElementById('previewProviderRegion').textContent = data.region || 'Not specified';
            
            document.getElementById('providerPreviewModal').classList.remove('hidden');
            document.getElementById('providerPreviewModal').classList.add('flex');
            lucide.createIcons();
        } else {
            alert('Provider profile not found.');
        }
    } catch (e) {
        alert('Error fetching profile: ' + e.message);
    }
};

window.closeProviderPreview = function() {
    document.getElementById('providerPreviewModal').classList.add('hidden');
    document.getElementById('providerPreviewModal').classList.remove('flex');
};

// ── Top Services ─────────────────────────────────────────────
function loadTopServices() {
    const grid = document.getElementById('topServicesGrid');
    if (!grid) return;

    onSnapshot(collection(db, 'professionals'), (snap) => {
        const categoryCounts = {};
        snap.forEach(doc => {
            const data = doc.data();
            const cat = data.category || 'Other';
            categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
        });

        // Convert to array and sort by count descending
        const sortedCats = Object.entries(categoryCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3);

        grid.innerHTML = '';
        
        if (sortedCats.length === 0) {
            grid.innerHTML = '<p class="text-slate-500 text-sm">No services found.</p>';
            return;
        }

        const icons = ['droplet', 'zap', 'sparkles', 'hammer', 'wrench', 'wind'];
        const colors = [
            { bg: 'bg-blue-100', text: 'text-blue-600' },
            { bg: 'bg-indigo-100', text: 'text-indigo-600' },
            { bg: 'bg-emerald-100', text: 'text-emerald-600' }
        ];

        sortedCats.forEach(([cat, count], index) => {
            const colorClass = colors[index % colors.length];
            const icon = icons[index % icons.length];
            
            grid.innerHTML += `
                <div class="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50 transition hover:border-slate-200">
                    <div class="flex items-center gap-3">
                        <div class="w-10 h-10 rounded-lg ${colorClass.bg} ${colorClass.text} flex items-center justify-center">
                            <i data-lucide="${icon}" class="w-5 h-5"></i>
                        </div>
                        <div>
                            <p class="font-bold text-slate-800 capitalize">${cat}</p>
                            <p class="text-xs text-slate-500">Active providers</p>
                        </div>
                    </div>
                    <div class="text-right">
                        <p class="font-bold text-slate-800">${count}</p>
                    </div>
                </div>
            `;
        });
        
        lucide.createIcons();
    });
}

// ── Dashboard Stats ───────────────────────────────────────────
function loadDashboardStats() {
    // We'll listen to users and rechargeRequests to build real stats
    unsubDashboard = onSnapshot(collection(db, 'users'), (snap) => {
        let totalUsers = 0;
        let totalCoins = 0;
        
        snap.forEach(doc => {
            totalUsers++;
            const data = doc.data();
            if (data.coins) totalCoins += data.coins;
        });

        document.getElementById('statTotalUsers').textContent = totalUsers.toLocaleString();
        document.getElementById('statTotalCoins').textContent = totalCoins.toLocaleString();
    });

    // Real Active Providers
    onSnapshot(collection(db, 'professionals'), (snap) => {
        document.getElementById('statActiveProviders').textContent = snap.size.toLocaleString();
    });

    // Track pending requests (Recharge + Refund)
    const updatePending = () => {
        let p = 0;
        document.querySelectorAll('.recharge-card, .refund-card').forEach(c => {
            if(c.dataset.status === 'pending') p++;
        });
        document.getElementById('statPendingRequests').textContent = p;
    };
    // Call this after recharges/refunds render
    window.updatePendingCount = updatePending;
}

// ── Chart.js Integration ──────────────────────────────────────
function initChart() {
    const ctx = document.getElementById('revenueChart');
    if (!ctx) return;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    getDocs(query(collection(db, 'rechargeRequests'), where('status', '==', 'approved'))).then(snap => {
        const dailyData = {};
        for(let i=0; i<=30; i++) {
            const d = new Date(thirtyDaysAgo);
            d.setDate(d.getDate() + i);
            const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            dailyData[dateStr] = 0;
        }

        snap.forEach(doc => {
            const data = doc.data();
            const dateStrField = data.createdAt ? new Date(data.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : null;
            if (dateStrField && dailyData[dateStrField] !== undefined) {
                dailyData[dateStrField] += (data.coinsRequested || data.amount || 0);
            }
        });

        const labels = Object.keys(dailyData);
        const dataPoints = Object.values(dailyData);

        if (revenueChartInstance) {
            revenueChartInstance.destroy();
        }

        const gradient = ctx.getContext('2d').createLinearGradient(0, 0, 0, 400);
        gradient.addColorStop(0, 'rgba(249, 115, 22, 0.4)'); // Primary orange
        gradient.addColorStop(1, 'rgba(249, 115, 22, 0.0)');

        revenueChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Coin Flow Volume',
                    data: dataPoints,
                    borderColor: '#f97316',
                    backgroundColor: gradient,
                    borderWidth: 4,
                    pointBackgroundColor: '#ffffff',
                    pointBorderColor: '#ea580c',
                    pointBorderWidth: 3,
                    pointRadius: 4,
                    pointHoverRadius: 6,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: '#1e293b',
                        padding: 12,
                        titleFont: { size: 14, family: 'Inter' },
                        bodyFont: { size: 14, family: 'Inter', weight: 'bold' },
                        displayColors: false,
                        callbacks: { label: (ctx) => `${ctx.raw} Coins processed` }
                    }
                },
                scales: {
                    x: {
                        grid: { display: false },
                        ticks: { font: { family: 'Inter' }, color: '#64748b', maxTicksLimit: 7 }
                    },
                    y: {
                        border: { display: false },
                        grid: { color: '#f1f5f9', drawTicks: false },
                        ticks: { font: { family: 'Inter' }, color: '#64748b', padding: 10 }
                    }
                },
                interaction: {
                    intersect: false,
                    mode: 'index',
                },
            }
        });
    });
}


// ══════════════════════════════════════════════════════════════
// ADMIN ALERTS 
// ══════════════════════════════════════════════════════════════
function loadAdminAlerts() {
    const badge       = document.getElementById('alertsBadge');
    const bellBtn     = document.getElementById('alertsBellBtn');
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

    unsubAlerts = onSnapshot(
        query(collection(db, 'adminAlerts'), where('read', '==', false)),
        (snap) => {
            const alerts = [];
            snap.forEach(d => alerts.push({ id: d.id, ...d.data() }));
            alerts.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

            const count = alerts.length;
            if (count > 0) {
                badge.classList.remove('hidden');
                bellBtn.classList.add('animate-pulse');
            } else {
                badge.classList.add('hidden');
                bellBtn.classList.remove('animate-pulse');
            }

            panelList.innerHTML = '';
            if (alerts.length === 0) {
                panelList.innerHTML = '<p class="text-sm text-slate-500 text-center py-8">No pending alerts</p>';
                return;
            }

            alerts.forEach(alert => {
                const typeIcon  = alert.type === 'recharge' ? 'coins' : alert.type === 'refund' ? 'refresh-cw' : 'user';
                const timeAgo   = formatAlertTime(alert.createdAt);

                const el = document.createElement('div');
                el.className = 'flex items-start gap-3 bg-slate-50 hover:bg-slate-100 rounded-xl p-3 transition border border-slate-100';
                el.innerHTML = `
                    <div class="bg-white p-2 rounded-lg shadow-sm text-primary"><i data-lucide="${typeIcon}" class="w-4 h-4"></i></div>
                    <div class="flex-1 min-w-0">
                        <div class="flex justify-between items-start mb-0.5">
                            <p class="text-sm font-bold text-slate-800 truncate pr-2">${alert.subject}</p>
                            <span class="text-[10px] text-slate-400 whitespace-nowrap pt-0.5">${timeAgo}</span>
                        </div>
                        <p class="text-xs text-slate-500 leading-snug">${alert.reason}</p>
                        <div class="mt-2 text-right">
                            <button class="mark-alert-done text-xs font-bold text-primary hover:text-orange-700 transition" data-id="${alert.id}">
                                Mark Resolved
                            </button>
                        </div>
                    </div>`;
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
                showToast('Alert resolved', 'green');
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
            rechargeList.innerHTML = '<div class="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl"><i data-lucide="inbox" class="w-10 h-10 text-slate-300 mx-auto mb-3"></i><p class="text-slate-500 font-medium">No recharge requests found</p></div>';
            return;
        }

        requests.forEach(req => {
            const el = document.createElement('div');
            el.className = `recharge-card p-5 rounded-2xl border bg-white transition hover:border-slate-300 ${req.status !== 'pending' ? 'border-slate-100 bg-slate-50/50' : 'border-slate-200 shadow-sm'}`;
            el.dataset.status = req.status;
            
            let statusBadge = '';
            if (req.status === 'pending') statusBadge = '<span class="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">Pending</span>';
            else if (req.status === 'approved') statusBadge = '<span class="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">Approved</span>';
            else statusBadge = '<span class="px-3 py-1 bg-rose-100 text-rose-700 text-xs font-bold rounded-full">Rejected</span>';

            const initials = (req.userName || 'U').charAt(0).toUpperCase();
            const dateStr = new Date(req.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

            el.innerHTML = `
                <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <!-- User Info -->
                    <div class="flex items-center gap-4 flex-1">
                        <div class="w-12 h-12 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-lg flex-shrink-0">${initials}</div>
                        <div>
                            <p class="font-bold text-slate-800 text-base">${req.userName || 'Unknown User'}</p>
                            <p class="text-sm text-slate-500 flex items-center gap-1.5"><i data-lucide="calendar" class="w-3.5 h-3.5"></i> ${dateStr} &bull; ${req.paymentMethod || 'D17 Transfer'}</p>
                        </div>
                    </div>

                    <!-- Coin Amount -->
                    <div class="flex-1 text-left lg:text-center">
                        <p class="text-lg font-black text-slate-800">${req.coinsRequested || req.amount} Coins</p>
                        <p class="text-sm text-slate-500">(${req.amount} DT)</p>
                    </div>

                    <!-- Badges -->
                    <div class="flex items-center justify-start lg:justify-center gap-3 w-48">
                        ${statusBadge}
                        ${req.processedBy === 'AI-Autopilot' ? `<span class="px-2.5 py-1 bg-violet-100 text-violet-700 text-[10px] font-bold rounded-full uppercase tracking-wider flex items-center gap-1"><i data-lucide="bot" class="w-3 h-3"></i> AI</span>` : ''}
                    </div>

                    <!-- Actions -->
                    <div class="flex items-center justify-end gap-3 flex-1">
                        ${req.receiptImage ? `
                        <button class="view-receipt text-primary hover:bg-orange-50 px-4 py-2 rounded-xl text-sm font-bold border border-orange-200 transition" data-url="${req.receiptImage}">
                            Review Receipt
                        </button>` : `<span class="text-xs text-slate-400">No Receipt</span>`}
                        
                        ${req.status === 'pending' ? `
                        <button class="approve-recharge bg-primary hover:bg-orange-600 text-white p-2.5 rounded-xl shadow-sm transition" data-id="${req.id}" data-amount="${req.coinsRequested || req.amount}" data-uid="${req.userId}" title="Approve">
                            <i data-lucide="check" class="w-4 h-4"></i>
                        </button>
                        <button class="reject-recharge bg-white border border-slate-200 text-red-500 hover:bg-red-50 p-2.5 rounded-xl transition" data-id="${req.id}" title="Reject">
                            <i data-lucide="x" class="w-4 h-4"></i>
                        </button>
                        <button class="ai-analyze-recharge bg-violet-50 text-violet-600 border border-violet-200 hover:bg-violet-100 p-2.5 rounded-xl transition" title="AI Scan"
                            data-id="${req.id}" data-uid="${req.userId}" data-amount="${req.amount}" data-coins="${req.coinsRequested || req.amount}" data-name="${req.userName || ''}" data-img="${req.receiptImage || ''}">
                            <i data-lucide="bot" class="w-4 h-4"></i>
                        </button>
                        ` : `
                        <button class="text-slate-400 border border-slate-200 px-4 py-2 rounded-xl text-sm font-medium bg-white">View Details</button>
                        `}
                    </div>
                </div>
                <div class="ai-verdict-${req.id} hidden text-xs rounded-lg p-3 mt-4 border"></div>
            `;
            rechargeList.appendChild(el);
        });
        lucide.createIcons();
        attachRechargeListeners();
        if(window.updatePendingCount) window.updatePendingCount();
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
            refundList.innerHTML = '<div class="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl"><i data-lucide="check-circle" class="w-10 h-10 text-emerald-300 mx-auto mb-3"></i><p class="text-slate-500 font-medium">No pending refund requests</p></div>';
            return;
        }

        requests.forEach(req => {
            const el = document.createElement('div');
            el.className = `refund-card p-5 rounded-2xl border bg-white transition ${req.status !== 'pending' ? 'border-slate-100 bg-slate-50/50' : 'border-slate-200 shadow-sm'}`;
            el.dataset.status = req.status;

            let statusBadge = '';
            if (req.status === 'pending') statusBadge = '<span class="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full">Pending</span>';
            else if (req.status === 'approved') statusBadge = '<span class="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">Approved</span>';
            else statusBadge = '<span class="px-3 py-1 bg-rose-100 text-rose-700 text-xs font-bold rounded-full">Rejected</span>';

            el.innerHTML = `
                <div class="flex flex-col lg:flex-row justify-between gap-6">
                    <div class="flex-1">
                        <div class="flex items-center gap-3 mb-2">
                            <span class="font-bold text-slate-800 text-lg">${req.userName}</span>
                            <i data-lucide="arrow-right" class="w-4 h-4 text-slate-400"></i>
                            <span class="font-bold text-slate-600">${req.clientName || 'Unknown Client'}</span>
                            ${statusBadge}
                        </div>
                        <div class="bg-slate-50 p-3 rounded-xl border border-slate-100 mb-2 mt-3">
                            <p class="text-sm font-medium text-slate-800"><span class="text-slate-500">Reason:</span> ${req.reason}</p>
                        </div>
                        <p class="text-xs text-slate-400">Booking ID: ${req.bookingId} &bull; ${new Date(req.createdAt).toLocaleString()}</p>
                    </div>

                    <div class="flex items-start lg:items-center gap-3">
                        ${req.proofImage ? `
                        <button class="view-receipt text-slate-600 hover:bg-slate-100 px-4 py-2.5 rounded-xl text-sm font-bold border border-slate-200 transition" data-url="${req.proofImage}">
                            View Proof
                        </button>` : ''}
                        
                        ${req.status === 'pending' ? `
                        <div class="flex gap-2">
                            <button class="reject-refund bg-white border border-red-200 text-red-600 hover:bg-red-50 px-4 py-2.5 rounded-xl text-sm font-bold transition" data-id="${req.id}">Reject</button>
                            <button class="approve-refund bg-primary hover:bg-orange-600 text-white px-4 py-2.5 rounded-xl text-sm font-bold shadow-sm transition flex items-center gap-2" data-id="${req.id}" data-uid="${req.userId}">
                                <i data-lucide="corner-up-left" class="w-4 h-4"></i> Refund (+1)
                            </button>
                        </div>
                        ` : ''}
                    </div>
                </div>
            `;
            refundList.appendChild(el);
        });
        lucide.createIcons();
        attachRefundListeners();
        if(window.updatePendingCount) window.updatePendingCount();
    });
}

// ── Users ─────────────────────────────────────────────────────
function loadUsers() {
    const totalUsersCount = document.getElementById('totalUsersCount');

    unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
        usersList.innerHTML = '';
        const users = [];
        snap.forEach(d => {
            const data = d.data();
            users.push({ id: d.id, ...data });
            usersCache[d.id] = data;
        });
        users.sort((a, b) => (b.coins || 0) - (a.coins || 0));

        totalUsersCount.textContent = `${users.length} Users`;

        if (users.length === 0) return;

        users.forEach((u, index) => {
            const isBanned = u.isBanned === true;
            const coins = u.coins || 0;
            const rank = index + 1;
            
            const el = document.createElement('div');
            el.className = `flex items-center justify-between p-4 rounded-xl border bg-white hover:border-slate-300 transition ${isBanned ? 'opacity-60 border-red-200 bg-red-50' : 'border-slate-200 shadow-sm'}`;
            el.innerHTML = `
                <div class="flex items-center gap-4">
                    <div class="w-8 font-black text-slate-300 text-lg">#${rank}</div>
                    <div class="w-10 h-10 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold">
                        ${(u.fullName || u.email || 'U').charAt(0).toUpperCase()}
                    </div>
                    <div>
                        <div class="flex items-center gap-2">
                            <p class="font-bold text-slate-800">${u.fullName || 'Unknown'}</p>
                            ${isBanned ? '<span class="bg-red-100 text-red-700 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Banned</span>' : ''}
                        </div>
                        <p class="text-xs text-slate-500">${u.email || 'No email'} &bull; ${u.city || 'No location'}</p>
                    </div>
                </div>
                <div class="flex items-center gap-6">
                    <div class="text-right">
                        <p class="text-lg font-black text-amber-600">${coins}</p>
                        <p class="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Coins</p>
                    </div>
                    ${isBanned ? `
                    <button class="unban-btn text-emerald-600 hover:bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 text-sm font-bold transition" data-uid="${u.id}" data-name="${u.fullName || 'Unknown'}">Unban</button>
                    ` : `
                    <button class="ban-user-btn text-slate-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition" data-uid="${u.id}" data-email="${u.email || ''}" data-name="${u.fullName || 'Unknown'}" title="Ban User"><i data-lucide="ban" class="w-4 h-4"></i></button>
                    `}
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
    unsubBlacklist = onSnapshot(collection(db, 'blacklist'), (snap) => {
        blacklistEl.innerHTML = '';
        const banned = [];
        snap.forEach(d => banned.push({ id: d.id, ...d.data() }));
        
        if (banned.length === 0) {
            blacklistEl.innerHTML = '<p class="text-slate-500 text-center py-6">Blacklist is empty.</p>';
            return;
        }

        banned.forEach(u => {
            const el = document.createElement('div');
            el.className = 'p-4 rounded-xl border border-red-200 bg-white shadow-sm flex items-center justify-between';
            el.innerHTML = `
                <div class="flex items-center gap-4">
                    <div class="bg-red-50 p-3 rounded-full text-red-500"><i data-lucide="user-x" class="w-5 h-5"></i></div>
                    <div>
                        <p class="font-bold text-slate-800">${u.name || 'Unknown'}</p>
                        <p class="text-sm text-slate-500">${u.email || 'No email'}</p>
                        <p class="text-xs text-red-600 font-medium mt-1">${u.reason || 'Not specified'} &bull; ${u.bannedAt ? new Date(u.bannedAt).toLocaleDateString() : ''}</p>
                    </div>
                </div>
                <button class="unban-blacklist-btn bg-white border border-slate-200 hover:bg-emerald-50 text-emerald-600 px-4 py-2 rounded-xl text-sm font-bold transition" data-uid="${u.id}" data-name="${u.name || 'Unknown'}">
                    Revoke Ban
                </button>
            `;
            blacklistEl.appendChild(el);
        });
        lucide.createIcons();
        attachBlacklistListeners();
    });
}

// ── Providers Directory ───────────────────────────────────────
let unsubProviders = null;
function loadProvidersDirectory() {
    const listEl = document.getElementById('providersList');
    if(!listEl) return;
    unsubProviders = onSnapshot(collection(db, 'professionals'), (snap) => {
        listEl.innerHTML = '';
        const pros = [];
        snap.forEach(d => pros.push({ id: d.id, ...d.data() }));
        if (pros.length === 0) {
            listEl.innerHTML = '<p class="text-slate-500 text-center py-6">No providers found.</p>';
            return;
        }
        pros.forEach(p => {
            const isBanned = p.isBanned === true;
            const el = document.createElement('div');
            el.className = `p-4 rounded-xl border bg-white flex items-center justify-between ${isBanned ? 'opacity-60 border-red-200 bg-red-50' : 'border-slate-200 shadow-sm'}`;
            el.innerHTML = `
                <div class="flex items-center gap-4">
                    <img src="${p.image || 'https://via.placeholder.com/150'}" class="w-12 h-12 rounded-full object-cover border border-slate-200">
                    <div>
                        <div class="flex items-center gap-2">
                            <p class="font-bold text-slate-800">${p.name || 'Unknown Provider'}</p>
                            ${isBanned ? '<span class="bg-red-100 text-red-700 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider">Banned</span>' : ''}
                        </div>
                        <p class="text-sm text-slate-500">${p.job || 'No category'} &bull; ${p.city || p.location || 'No location'}</p>
                    </div>
                </div>
                <div>
                    ${isBanned ? `
                    <button class="unban-btn text-emerald-600 hover:bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200 text-sm font-bold transition" data-uid="${p.id}" data-name="${p.name}">Unban</button>
                    ` : `
                    <button class="ban-user-btn text-slate-400 hover:text-red-600 hover:bg-red-50 p-2 rounded-lg transition" data-uid="${p.id}" data-email="${p.email || ''}" data-name="${p.name}" title="Ban Provider"><i data-lucide="ban" class="w-4 h-4"></i></button>
                    `}
                </div>
            `;
            listEl.appendChild(el);
        });
        lucide.createIcons();
        attachUserListeners(); // Reuses ban logic
    });
}

// ── Categories ────────────────────────────────────────────────
let unsubCategories = null;
function loadCategories() {
    const listEl = document.getElementById('categoriesList');
    const countEl = document.getElementById('catCount');
    if(!listEl) return;
    unsubCategories = onSnapshot(collection(db, 'categories'), (snap) => {
        listEl.innerHTML = '';
        const cats = [];
        snap.forEach(d => cats.push({ id: d.id, ...d.data() }));
        if(countEl) countEl.textContent = `${cats.length} Categories`;
        if (cats.length === 0) {
            listEl.innerHTML = '<div class="col-span-full text-slate-500 text-center py-6">No categories. Add one!</div>';
            return;
        }
        cats.forEach(c => {
            const el = document.createElement('div');
            el.className = 'p-4 rounded-xl border border-slate-200 bg-white shadow-sm flex items-center justify-between';
            el.innerHTML = `
                <div class="flex items-center gap-3">
                    <div class="text-2xl">${c.emoji || '✨'}</div>
                    <div>
                        <p class="font-bold text-slate-800">${c.value}</p>
                        <p class="text-xs text-slate-500">${c.labelFr || ''} &bull; ${c.labelAr || ''}</p>
                    </div>
                </div>
                <button class="delete-cat-btn text-slate-400 hover:text-rose-600 p-2 transition" data-id="${c.id}"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            `;
            listEl.appendChild(el);
        });
        lucide.createIcons();
        attachCategoryListeners();
    });
}

const addCategoryForm = document.getElementById('addCategoryForm');
if(addCategoryForm) {
    addCategoryForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const value = document.getElementById('catValue').value.trim();
        const emoji = document.getElementById('catEmoji').value.trim();
        const fr = document.getElementById('catFr').value.trim();
        const ar = document.getElementById('catAr').value.trim();
        try {
            await setDoc(doc(db, 'categories', value), {
                value: value,
                emoji: emoji,
                labelFr: fr,
                labelAr: ar,
                active: true,
                createdAt: new Date().toISOString()
            });
            addCategoryForm.reset();
        } catch(err) {
            alert('Error adding category: ' + err.message);
        }
    });
}

function attachCategoryListeners() {
    document.querySelectorAll('.delete-cat-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            if(confirm('Delete this category?')) {
                await deleteDoc(doc(db, 'categories', id));
            }
        });
    });
}

// ── Signals & Reports ─────────────────────────────────────────
let unsubSignals = null;
function loadSignals() {
    const listEl = document.getElementById('signalsList');
    const totalEl = document.getElementById('statTotalReports');
    const unresolvedEl = document.getElementById('statUnresolvedReports');
    if(!listEl) return;
    unsubSignals = onSnapshot(collection(db, 'reports'), (snap) => {
        listEl.innerHTML = '';
        let total = 0;
        let unresolved = 0;
        const reports = [];
        snap.forEach(d => {
            const data = d.data();
            reports.push({ id: d.id, ...data });
            total++;
            if(!data.resolved) unresolved++;
        });
        
        if(totalEl) totalEl.textContent = total;
        if(unresolvedEl) unresolvedEl.textContent = unresolved;

        reports.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

        if (reports.length === 0) {
            listEl.innerHTML = '<div class="text-center py-12 border-2 border-dashed border-slate-200 rounded-2xl"><i data-lucide="shield-check" class="w-10 h-10 text-emerald-300 mx-auto mb-3"></i><p class="text-slate-500 font-medium">No signals to review. All good!</p></div>';
            return;
        }

        reports.forEach(r => {
            const el = document.createElement('div');
            el.className = `p-5 rounded-xl border transition ${r.resolved ? 'bg-slate-50/50 border-slate-100 opacity-70' : 'bg-white border-rose-200 shadow-sm'}`;
            el.innerHTML = `
                <div class="flex flex-col lg:flex-row justify-between gap-4">
                    <div class="flex-1">
                        <div class="flex items-center gap-2 mb-2">
                            <span class="px-2 py-0.5 bg-slate-100 text-slate-600 text-[10px] font-bold rounded uppercase">Report</span>
                            ${r.resolved ? '<span class="px-2 py-0.5 bg-emerald-100 text-emerald-700 text-[10px] font-bold rounded uppercase">Resolved</span>' : '<span class="px-2 py-0.5 bg-rose-100 text-rose-700 text-[10px] font-bold rounded uppercase animate-pulse">Needs Action</span>'}
                        </div>
                        <p class="font-bold text-slate-800 text-sm mb-1">Reporter: <span class="text-slate-500 font-normal">${r.reporterName || r.reporterId}</span></p>
                        <p class="font-bold text-rose-600 text-sm mb-2">Reported User: <span class="font-bold">${r.reportedName || r.reportedId}</span></p>
                        <div class="bg-rose-50 p-3 rounded-lg border border-rose-100 mb-2 text-sm text-slate-800">
                            <span class="font-bold text-rose-800">Reason:</span> ${r.reason || 'No reason provided'}
                        </div>
                        <p class="text-xs text-slate-400">${new Date(r.createdAt).toLocaleString()}</p>
                    </div>
                    
                    <div class="flex items-center gap-2 lg:flex-col lg:justify-center">
                        ${!r.resolved ? (
                            usersCache[r.reportedId]?.isBanned ? `
                            <button class="bg-slate-100 border border-slate-200 text-slate-500 px-4 py-2 rounded-lg text-sm font-bold w-full text-center cursor-not-allowed" disabled>
                                Is Banned
                            </button>
                            <button class="resolve-signal-btn bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-4 py-2 rounded-lg text-sm font-bold transition w-full text-center" data-id="${r.id}">
                                Dismiss
                            </button>
                            ` : `
                            <button class="ban-user-btn bg-rose-50 border border-rose-200 text-rose-600 hover:bg-rose-600 hover:text-white px-4 py-2 rounded-lg text-sm font-bold transition w-full text-center" 
                                data-uid="${r.reportedId}" data-email="" data-name="${r.reportedName || r.reportedId}">
                                Ban User
                            </button>
                            <button class="resolve-signal-btn bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-4 py-2 rounded-lg text-sm font-bold transition w-full text-center" data-id="${r.id}">
                                Dismiss
                            </button>
                            `
                        ) : ''}
                    </div>
                </div>
            `;
            listEl.appendChild(el);
        });
        lucide.createIcons();
        attachUserListeners(); // Reuses ban logic
        
        document.querySelectorAll('.resolve-signal-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.currentTarget.getAttribute('data-id');
                await updateDoc(doc(db, 'reports', id), { resolved: true });
            });
        });
    });
}

// ── Listeners (Recharge, Refund, Users) ───────────────────────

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
            showModal(imageModal);
        });
    });

    // AI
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
            e.currentTarget.innerHTML = '<div class="loader" style="width:14px;height:14px;border-width:2px;"></div>';

            try {
                const resp = await fetch('/api/aiAgent', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'analyze_recharge', data: { requestId: id, userId: uid, amount, coinsRequested: coins, userName: name, receiptImageUrl: img } })
                });
                const result = await resp.json();
                
                if (verdictEl) {
                    verdictEl.classList.remove('hidden');
                    const isApprove = result.recommendation === 'approve';
                    const isReject  = result.recommendation === 'reject';
                    const cls = isApprove ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : isReject ? 'bg-rose-50 text-rose-800 border-rose-200' : 'bg-amber-50 text-amber-800 border-amber-200';
                    verdictEl.className = `ai-verdict-${id} text-xs rounded-xl p-3 mt-4 border ${cls}`;
                    verdictEl.innerHTML = `<div class="font-bold uppercase tracking-wide mb-1 flex items-center gap-1"><i data-lucide="bot" class="w-3 h-3"></i> AI VERDICT: ${result.recommendation}</div>`
                        + `<p class="mb-1 opacity-90">${result.reason || ''}</p>`
                        + (result.imageVerdict ? `<p class="text-[10px] opacity-75 font-mono bg-white/50 p-1.5 rounded mt-2">OCR: ${result.imageVerdict}</p>` : '');
                    lucide.createIcons();
                }
                showToast(result.autoActioned ? 'AI Auto-Processed' : 'Sent to Alerts', isApprove ? 'green' : 'orange');
            } catch (err) {
                showToast('AI error: ' + err.message, 'red');
            } finally {
                e.currentTarget.disabled = false;
                e.currentTarget.innerHTML = '<i data-lucide="bot" class="w-4 h-4"></i>';
            }
        });
    });
}

function attachRefundListeners() {
    document.querySelectorAll('.approve-refund').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const uid = e.currentTarget.getAttribute('data-uid');
            if (confirm('Approve refund? Provider will receive 1 Coin back.')) {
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
            showModal(imageModal);
        });
    });
}

function attachUserListeners() {
    document.querySelectorAll('.ban-user-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            openBanModal({
                uid: e.currentTarget.getAttribute('data-uid'),
                email: e.currentTarget.getAttribute('data-email'),
                name: e.currentTarget.getAttribute('data-name')
            });
        });
    });
    document.querySelectorAll('.unban-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const uid = e.currentTarget.getAttribute('data-uid');
            if (confirm(`Remove ban?`)) await unbanUser(uid);
        });
    });
}

function attachBlacklistListeners() {
    document.querySelectorAll('.unban-blacklist-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const uid = e.currentTarget.getAttribute('data-uid');
            if (confirm(`Remove from blacklist?`)) await unbanUser(uid);
        });
    });
}

// ── Modals & Toast ────────────────────────────────────────────

function showModal(modal) {
    modal.classList.remove('hidden');
    // small delay to allow transition to trigger
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        const content = modal.children[0];
        if (content) content.classList.remove('scale-95');
    }, 10);
}

function hideModal(modal) {
    modal.classList.add('opacity-0');
    const content = modal.children[0];
    if (content) content.classList.add('scale-95');
    setTimeout(() => {
        modal.classList.add('hidden');
    }, 300); // match transition duration
}

closeModal.addEventListener('click', () => { hideModal(imageModal); setTimeout(()=>modalImage.src='', 300); });
imageModal.addEventListener('click', (e) => { if (e.target === imageModal) { hideModal(imageModal); setTimeout(()=>modalImage.src='', 300); }});

function openBanModal(user) {
    pendingBanUser = user;
    banUserName.textContent = user.name;
    banUserEmail.textContent = user.email;
    showModal(banModal);
}

cancelBanBtn.addEventListener('click', () => { hideModal(banModal); pendingBanUser = null; });
banModal.addEventListener('click', (e) => { if (e.target === banModal) { hideModal(banModal); pendingBanUser = null; }});

confirmBanBtn.addEventListener('click', async () => {
    if (!pendingBanUser) return;
    const { uid, email, name } = pendingBanUser;
    const reason = banReason.value;

    confirmBanBtn.disabled = true;
    confirmBanBtn.innerHTML = '<div class="loader" style="width:16px;height:16px;border-width:2px;border-top-color:#fff;"></div>';

    try {
        await updateDoc(doc(db, 'users', uid), { isBanned: true, bannedAt: new Date().toISOString(), banReason: reason });
        await setDoc(doc(db, 'blacklist', uid), { uid, email, name, reason, bannedAt: new Date().toISOString() });
        hideModal(banModal);
        pendingBanUser = null;
        showToast(`Account banned`, 'red');
    } catch (err) {
        alert('Error: ' + err.message);
    } finally {
        confirmBanBtn.disabled = false;
        confirmBanBtn.innerHTML = '<i data-lucide="shield-alert" class="w-4 h-4"></i> Enforce Ban';
        lucide.createIcons();
    }
});

async function unbanUser(uid) {
    try {
        await updateDoc(doc(db, 'users', uid), { isBanned: false, bannedAt: null, banReason: null });
        const blRef = doc(db, 'blacklist', uid);
        const blSnap = await getDoc(blRef);
        if (blSnap.exists()) await deleteDoc(blRef);
        showToast('Ban revoked', 'green');
    } catch (err) { alert('Error: ' + err.message); }
}

function showToast(message, color = 'green') {
    const toast = document.createElement('div');
    const bg = color === 'red' ? 'bg-red-600' : color === 'orange' ? 'bg-primary' : 'bg-slate-800';
    toast.className = `fixed bottom-6 right-6 z-[100] ${bg} text-white px-6 py-3.5 rounded-xl shadow-2xl font-bold text-sm transition-all transform translate-y-10 opacity-0 flex items-center gap-2`;
    toast.innerHTML = `<i data-lucide="info" class="w-4 h-4"></i> ${message}`;
    document.body.appendChild(toast);
    lucide.createIcons();
    
    // Animate in
    setTimeout(() => { toast.classList.remove('translate-y-10', 'opacity-0'); }, 10);
    // Animate out
    setTimeout(() => { 
        toast.classList.add('translate-y-10', 'opacity-0'); 
        setTimeout(() => toast.remove(), 300);
    }, 3000);
}

// ══════════════════════════════════════════════════════════════
// AI AGENT TAB LOGIC
// ══════════════════════════════════════════════════════════════

const runAiBtn = document.getElementById('runAiScanBtn');
if (runAiBtn) runAiBtn.addEventListener('click', runFraudScan);

async function runFraudScan() {
    const statusEl = document.getElementById('aiScanStatus');
    const resultsList = document.getElementById('aiResultsList');
    const statsRow = document.getElementById('aiStatsRow');

    runAiBtn.disabled = true;
    runAiBtn.innerHTML = '<div class="loader" style="width:16px;height:16px;border-width:2px;border-top-color:currentColor;"></div> Scanning...';
    statusEl.textContent = 'AI is analyzing all user activity patterns...';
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

        statusEl.innerHTML = `<span class="font-bold text-emerald-300">Scan Complete</span> — ${flagged.length} flagged users identified.`;

        if (flagged.length === 0) {
            resultsList.innerHTML = '<div class="text-center py-12 text-slate-400 bg-slate-50 rounded-xl border border-slate-100 border-dashed"><i data-lucide="shield-check" class="w-10 h-10 text-emerald-400 mx-auto mb-3"></i><p class="font-medium">No suspicious users detected</p></div>';
            lucide.createIcons();
        } else {
            renderFlaggedUsers(flagged);
        }
    } catch (err) {
        statusEl.textContent = 'Error: ' + err.message;
    } finally {
        runAiBtn.disabled = false;
        runAiBtn.innerHTML = '<i data-lucide="scan-search" class="w-5 h-5"></i> Run Global Scan';
        lucide.createIcons();
    }
}

function renderFlaggedUsers(flagged) {
    const resultsList = document.getElementById('aiResultsList');
    resultsList.innerHTML = '';

    flagged.forEach(user => {
        const isHigh = user.risk === 'HIGH';
        const isMed = user.risk === 'MEDIUM';
        
        const borderCls = isHigh ? 'border-red-200 shadow-red-100/50' : isMed ? 'border-amber-200' : 'border-emerald-200';
        const barColor = user.fraudScore >= 70 ? '#ef4444' : user.fraudScore >= 50 ? '#f59e0b' : '#10b981';
        const icon = isHigh ? 'alert-triangle' : isMed ? 'alert-circle' : 'shield-alert';
        const iconColor = isHigh ? 'text-red-500' : isMed ? 'text-amber-500' : 'text-emerald-500';
        
        const reasonsHtml = (user.reasons || []).map(r => `<li class="text-xs text-slate-600 flex gap-2"><span class="text-slate-300">&bull;</span> ${r}</li>`).join('');

        const el = document.createElement('div');
        el.className = `p-5 rounded-2xl border bg-white shadow-sm mb-4 ${borderCls}`;
        el.innerHTML = `
            <div class="flex flex-col md:flex-row justify-between gap-6">
                <div class="flex-1">
                    <div class="flex items-center gap-3 mb-4">
                        <div class="p-2 bg-slate-50 rounded-lg border border-slate-100"><i data-lucide="${icon}" class="${iconColor} w-5 h-5"></i></div>
                        <div>
                            <p class="font-bold text-slate-800 text-lg">${user.name}</p>
                            <p class="text-xs text-slate-500 font-mono">${user.userId}</p>
                        </div>
                        <span class="ml-auto text-[10px] font-black tracking-wider uppercase px-3 py-1 rounded-full ${isHigh?'bg-red-100 text-red-700':isMed?'bg-amber-100 text-amber-700':'bg-emerald-100 text-emerald-700'}">${user.risk} RISK</span>
                    </div>

                    <div class="flex items-center gap-4 mb-4">
                        <span class="text-xs font-bold text-slate-500 uppercase tracking-wider w-24">Fraud Score</span>
                        <div class="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                            <div class="h-full rounded-full transition-all" style="width:${user.fraudScore}%;background:${barColor}"></div>
                        </div>
                        <span class="text-sm font-black text-slate-800 w-10 text-right">${user.fraudScore}</span>
                    </div>

                    <div class="bg-slate-50 p-4 rounded-xl border border-slate-100">
                        <p class="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">AI Findings</p>
                        <ul class="space-y-1.5">${reasonsHtml}</ul>
                    </div>
                </div>

                <div class="flex flex-col gap-3 justify-center border-t md:border-t-0 md:border-l border-slate-100 pt-4 md:pt-0 md:pl-6 w-full md:w-48 flex-shrink-0">
                    <p class="text-xs text-center text-slate-500 mb-2">Wallet: <span class="font-bold text-slate-800">${user.coins} Coins</span></p>
                    <button class="ai-ban-btn w-full flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 text-white py-3 rounded-xl text-sm font-bold shadow-sm transition" data-uid="${user.userId}" data-name="${user.name}">
                        <i data-lucide="ban" class="w-4 h-4"></i> Ban Account
                    </button>
                    <button class="w-full flex items-center justify-center gap-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 py-3 rounded-xl text-sm font-bold transition">
                        View Profile
                    </button>
                </div>
            </div>`;
        resultsList.appendChild(el);
    });
    lucide.createIcons();

    // Attach Ban buttons within AI list
    document.querySelectorAll('.ai-ban-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            openBanModal({
                uid: e.currentTarget.getAttribute('data-uid'),
                email: 'Unknown (From Scan)',
                name: e.currentTarget.getAttribute('data-name')
            });
        });
    });
}
