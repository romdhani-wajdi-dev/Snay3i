import { initializeApp } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-auth.js";
import { getFirestore, collection, query, where, onSnapshot, doc, updateDoc, increment } from "https://www.gstatic.com/firebasejs/10.9.0/firebase-firestore.js";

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

// Keep track of active listeners
let unsubRecharges = null;
let unsubRefunds = null;

// Only allow this specific admin email (as an extra layer beyond standard auth)
const ADMIN_EMAIL = "admin@sna3i.com";

// DOM Elements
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

// 1. Authentication
onAuthStateChanged(auth, (user) => {
    if (user && user.email === ADMIN_EMAIL) {
        // Logged in as admin
        loginContainer.classList.add('hidden');
        dashboardContainer.classList.remove('hidden');
        loadDashboardData();
    } else {
        // Not logged in or not admin
        if (user) signOut(auth); // force signout if wrong user
        loginContainer.classList.remove('hidden');
        dashboardContainer.classList.add('hidden');
        if (unsubRecharges) unsubRecharges();
        if (unsubRefunds) unsubRefunds();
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

logoutBtn.addEventListener('click', () => {
    signOut(auth);
});

// 2. Tabs
tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
        // Switch active tab styling
        tabBtns.forEach(b => {
            b.classList.remove('tab-active');
            b.classList.add('tab-inactive');
        });
        btn.classList.add('tab-active');
        btn.classList.remove('tab-inactive');

        // Switch content
        const targetId = btn.getAttribute('data-target');
        tabContents.forEach(content => content.classList.add('hidden'));
        document.getElementById(targetId).classList.remove('hidden');
    });
});

// 3. Loading Dashboard Data
function loadDashboardData() {
    // Listen to Recharge Requests (Pending first)
    const rechargeQ = query(collection(db, 'rechargeRequests'));
    unsubRecharges = onSnapshot(rechargeQ, (snap) => {
        rechargeList.innerHTML = '';
        const requests = [];
        snap.forEach(d => requests.push({ id: d.id, ...d.data() }));
        requests.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt)); // Newest first

        if(requests.length === 0) {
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
                        Amount: <span class="font-bold text-slate-800">${req.amount} Coins (${req.amount} DT)</span> • Ref: ${req.id.substring(0,8)}
                    </div>
                    <div class="text-xs text-slate-400">
                        Method: ${req.paymentMethod} • Date: ${new Date(req.createdAt).toLocaleString()}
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

    // Listen to Refund Requests
    const refundQ = query(collection(db, 'refundRequests'));
    unsubRefunds = onSnapshot(refundQ, (snap) => {
        refundList.innerHTML = '';
        const requests = [];
        snap.forEach(d => requests.push({ id: d.id, ...d.data() }));
        requests.sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt));

        if(requests.length === 0) {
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
                        <span class="text-sm text-slate-500">requests refund for Client</span>
                        <span class="font-bold text-slate-800">${req.clientName || 'Unknown'}</span>
                        ${statusBadge}
                    </div>
                    <div class="text-sm text-slate-700 bg-slate-50 p-2 rounded truncate mt-2 border">
                        <span class="font-bold text-slate-900">Reason:</span> ${req.reason}
                    </div>
                    <div class="text-xs text-slate-400 mt-2">
                        Booking ID: ${req.bookingId} • Date: ${new Date(req.createdAt).toLocaleString()}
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

function attachRechargeListeners() {
    // Actions
    document.querySelectorAll('.approve-recharge').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const uid = e.currentTarget.getAttribute('data-uid');
            const amount = parseInt(e.currentTarget.getAttribute('data-amount'));
            if(confirm(`Approve this recharge of ${amount} coins?`)) {
                await updateDoc(doc(db, 'rechargeRequests', id), { 
                    status: 'approved', 
                    processedAt: new Date().toISOString() 
                });
                await updateDoc(doc(db, 'users', uid), { 
                    coins: increment(amount) 
                });
            }
        });
    });

    document.querySelectorAll('.reject-recharge').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            if(confirm(`Are you sure you want to REJECT this recharge?`)) {
                await updateDoc(doc(db, 'rechargeRequests', id), { 
                    status: 'rejected', 
                    processedAt: new Date().toISOString() 
                });
            }
        });
    });

    // Receipt Image Modals
    document.querySelectorAll('.view-receipt').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const url = e.currentTarget.getAttribute('data-url');
            modalImage.src = url;
            imageModal.classList.remove('hidden');
        });
    });
}

function attachRefundListeners() {
    document.querySelectorAll('.approve-refund').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            const uid = e.currentTarget.getAttribute('data-uid');
            if(confirm(`Approve refund? The provider will receive 1 Coin back.`)) {
                await updateDoc(doc(db, 'refundRequests', id), { 
                    status: 'approved', 
                    processedAt: new Date().toISOString() 
                });
                await updateDoc(doc(db, 'users', uid), { 
                    coins: increment(1) 
                });
            }
        });
    });

    document.querySelectorAll('.reject-refund').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const id = e.currentTarget.getAttribute('data-id');
            if(confirm(`Reject this refund request?`)) {
                await updateDoc(doc(db, 'refundRequests', id), { 
                    status: 'rejected', 
                    processedAt: new Date().toISOString() 
                });
            }
        });
    });

    // Receipt Image Modals (for proof)
    document.querySelectorAll('.view-receipt').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const url = e.currentTarget.getAttribute('data-url');
            modalImage.src = url;
            imageModal.classList.remove('hidden');
        });
    });
}

// Modal handling
closeModal.addEventListener('click', () => {
    imageModal.classList.add('hidden');
    modalImage.src = '';
});

imageModal.addEventListener('click', (e) => {
    if(e.target === imageModal) {
        imageModal.classList.add('hidden');
        modalImage.src = '';
    }
});
