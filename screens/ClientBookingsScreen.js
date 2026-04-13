import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChevronLeft,
  Calendar,
  Clock,
  DollarSign,
  XCircle,
  RefreshCw,
  User,
  Briefcase,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react-native';
import { collection, query, where, onSnapshot, doc, updateDoc, addDoc, getDoc } from 'firebase/firestore';
import { db, auth } from '../src/config/firebase';

// ─── Shared helpers ─────────────────────────────────────────
const STATUS_MAP = {
  accepted:           { label: 'Accepted',        bg: '#dcfce7', text: '#15803d' },
  rejected:           { label: 'Rejected',         bg: '#fee2e2', text: '#991b1b' },
  pending:            { label: 'Pending',           bg: '#fef3c7', text: '#92400e' },
  completed:          { label: 'Completed',         bg: '#eff6ff', text: '#1d4ed8' },
  cancelled_by_pro:   { label: 'Cancelled by Pro',  bg: '#fef2f2', text: '#ef4444' },
  cancelled_by_client:{ label: 'Cancelled by You',  bg: '#f1f5f9', text: '#64748b' },
  rescheduled:        { label: 'Rescheduled',       bg: '#fdf4ff', text: '#9333ea' },
};

const getStatus = (status) =>
  STATUS_MAP[status] || { label: status?.replace(/_/g, ' ') || 'Unknown', bg: '#f1f5f9', text: '#64748b' };

// ─── Main Screen ────────────────────────────────────────────
const ClientBookingsScreen = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState('client'); // 'client' | 'pro'
  const [clientBookings, setClientBookings] = useState([]);   // bookings I made (userId == me)
  const [proBookings, setProBookings] = useState([]);          // bookings clients made with me (proUserId == me)
  const [loading, setLoading] = useState(true);

  // Reschedule modal state
  const [rescheduleModalVisible, setRescheduleModalVisible] = useState(false);
  const [bookingToReschedule, setBookingToReschedule] = useState(null);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [fullDates, setFullDates] = useState([]);

  const dates = useMemo(() => {
    const days = [];
    const now = new Date();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(now.getDate() + i);
      days.push({ id: d.toISOString().split('T')[0], dayName: dayNames[d.getDay()], dayNumber: d.getDate().toString() });
    }
    return days;
  }, []);

  const availableHours = useMemo(() =>
    Array.from({ length: 11 }, (_, i) => `${(i + 8).toString().padStart(2, '0')}:00`), []);

  const [selectedDate, setSelectedDate] = useState(dates[0].id);
  const [selectedSlot, setSelectedSlot] = useState(availableHours[0]);

  // ── Firestore listeners ──────────────────────────────────
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) { setLoading(false); return; }

    let loaded = 0;
    const maybeFinish = () => { if (++loaded >= 2) setLoading(false); };

    // Bookings where I am the CLIENT
    const q1 = query(collection(db, 'bookings'), where('userId', '==', user.uid));
    const unsub1 = onSnapshot(q1, (snap) => {
      const b = [];
      snap.forEach(d => b.push({ id: d.id, ...d.data() }));
      b.sort((a, bx) => new Date(bx.createdAt || 0) - new Date(a.createdAt || 0));
      setClientBookings(b);
      maybeFinish();
    });

    // Bookings where I am the PROFESSIONAL
    const q2 = query(collection(db, 'bookings'), where('proUserId', '==', user.uid));
    const unsub2 = onSnapshot(q2, (snap) => {
      const b = [];
      snap.forEach(d => b.push({ id: d.id, ...d.data() }));
      b.sort((a, bx) => new Date(bx.createdAt || 0) - new Date(a.createdAt || 0));
      setProBookings(b);
      maybeFinish();
    });

    return () => { unsub1(); unsub2(); };
  }, []);

  // ── Actions ──────────────────────────────────────────────
  const handleClientAction = async (booking, action) => {
    try {
      let updatePayload = {};
      if (action === 'cancel') {
        updatePayload = { status: 'cancelled_by_client' };
      } else if (action === 'reschedule') {
        updatePayload = { status: 'pending', date: selectedDate, slot: selectedSlot };
      }

      await updateDoc(doc(db, 'bookings', booking.id), updatePayload);

      if (booking.proUserId) {
        const clientName = auth.currentUser?.displayName || 'Client';
        const msg = action === 'cancel'
          ? `${clientName} a annulé sa réservation avec vous.`
          : `${clientName} a reporté sa réservation au ${selectedDate} à ${selectedSlot}. Veuillez confirmer.`;

        await addDoc(collection(db, 'notifications'), {
          targetUserId: booking.proUserId,
          type: 'booking_update',
          message: msg,
          read: false,
          bookingId: booking.id,
          createdAt: new Date().toISOString(),
        });

        const notificationService = require('../src/services/notificationService').default;
        await notificationService.sendVercelPush(db, booking.proUserId, 'Mise à jour de réservation', msg, { type: 'booking_update' });
      }

      Alert.alert('Success', action === 'cancel' ? 'Booking cancelled.' : 'Booking rescheduled.');
      if (action === 'reschedule') setRescheduleModalVisible(false);
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const handleProAction = async (booking, newStatus) => {
    try {
      await updateDoc(doc(db, 'bookings', booking.id), { status: newStatus });

      if (booking.userId) {
        const proName = auth.currentUser?.displayName || 'Le prestataire';
        const msg = newStatus === 'accepted'
          ? `${proName} a accepté votre demande de service.`
          : newStatus === 'completed'
          ? `Votre réservation avec ${proName} est terminée.`
          : `${proName} a refusé votre demande de service.`;

        await addDoc(collection(db, 'notifications'), {
          targetUserId: booking.userId,
          type: 'booking_response',
          message: msg,
          read: false,
          bookingId: booking.id,
          createdAt: new Date().toISOString(),
        });

        const notificationService = require('../src/services/notificationService').default;
        await notificationService.sendVercelPush(db, booking.userId, 'Mise à jour de réservation', msg, { type: 'booking_response' });
      }

      Alert.alert('Done', `Booking marked as ${newStatus}.`);
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const openReschedule = async (booking) => {
    setBookingToReschedule(booking);
    setSelectedDate(dates.find(d => d.id >= booking.date)?.id || dates[0].id);
    setSelectedSlot(availableHours.includes(booking.slot) ? booking.slot : availableHours[0]);
    setUnavailableDates([]);
    setFullDates([]);
    if (booking.proUserId) {
      try {
        const snap = await getDoc(doc(db, 'users', booking.proUserId));
        if (snap.exists()) {
          const data = snap.data();
          setUnavailableDates(data.unavailableDates || []);
          setFullDates(data.fullDates || []);
        }
      } catch (e) { /* ignore */ }
    }
    setRescheduleModalVisible(true);
  };

  const confirmCancel = (booking) => {
    Alert.alert('Cancel Booking', 'Are you sure?', [
      { text: 'No' },
      { text: 'Yes, Cancel', style: 'destructive', onPress: () => handleClientAction(booking, 'cancel') },
    ]);
  };

  // ─── Sub-components ──────────────────────────────────────

  const ClientBookingCard = ({ booking }) => {
    const s = getStatus(booking.status);
    const isPast = ['completed', 'cancelled_by_pro', 'cancelled_by_client', 'rejected'].includes(booking.status);
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{booking.proName || 'Service Provider'}</Text>
            <Text style={styles.cardSubtitle}>{booking.job || booking.proJob || ''}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: s.bg }]}>
            <Text style={[styles.statusText, { color: s.text }]}>{s.label}</Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Calendar size={15} color="#64748b" />
          <Text style={styles.detailText}>{booking.date}</Text>
          <Clock size={15} color="#64748b" style={{ marginLeft: 16 }} />
          <Text style={styles.detailText}>{booking.slot}</Text>
        </View>
        <View style={styles.detailRow}>
          <DollarSign size={15} color="#64748b" />
          <Text style={styles.detailText}>{booking.price} DT/h</Text>
        </View>
        {booking.description ? (
          <Text style={styles.description} numberOfLines={2}>"{booking.description}"</Text>
        ) : null}

        {!isPast && (
          <View style={styles.actionsRow}>
            <TouchableOpacity style={[styles.actionBtn, styles.cancelBtn]} onPress={() => confirmCancel(booking)}>
              <XCircle size={16} color="#ef4444" />
              <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.actionBtn, styles.rescheduleBtn]} onPress={() => openReschedule(booking)}>
              <RefreshCw size={16} color="#3b82f6" />
              <Text style={[styles.actionBtnText, { color: '#3b82f6' }]}>Reschedule</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  const ProBookingCard = ({ booking }) => {
    const s = getStatus(booking.status);
    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>{booking.userName || 'Client'}</Text>
            <Text style={styles.cardSubtitle}>Booked: {booking.proName || 'Your Service'}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: s.bg }]}>
            <Text style={[styles.statusText, { color: s.text }]}>{s.label}</Text>
          </View>
        </View>

        <View style={styles.detailRow}>
          <Calendar size={15} color="#64748b" />
          <Text style={styles.detailText}>{booking.date}</Text>
          <Clock size={15} color="#64748b" style={{ marginLeft: 16 }} />
          <Text style={styles.detailText}>{booking.slot}</Text>
        </View>
        <View style={styles.detailRow}>
          <DollarSign size={15} color="#64748b" />
          <Text style={styles.detailText}>{booking.price} DT/h</Text>
        </View>
        {booking.description ? (
          <Text style={styles.description} numberOfLines={2}>"{booking.description}"</Text>
        ) : null}

        {/* Pro can Accept / Reject / Complete */}
        {booking.status === 'pending' && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#dcfce7', borderColor: '#bbf7d0' }]}
              onPress={() => handleProAction(booking, 'accepted')}
            >
              <CheckCircle2 size={16} color="#15803d" />
              <Text style={[styles.actionBtnText, { color: '#15803d' }]}>Accept</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#fee2e2', borderColor: '#fecaca' }]}
              onPress={() =>
                Alert.alert('Reject?', 'Are you sure you want to reject this booking?', [
                  { text: 'No' },
                  { text: 'Yes', style: 'destructive', onPress: () => handleProAction(booking, 'rejected') },
                ])
              }
            >
              <XCircle size={16} color="#ef4444" />
              <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>Reject</Text>
            </TouchableOpacity>
          </View>
        )}
        {booking.status === 'accepted' && (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={[styles.actionBtn, { flex: 1, backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}
              onPress={() => handleProAction(booking, 'completed')}
            >
              <CheckCircle2 size={16} color="#2563eb" />
              <Text style={[styles.actionBtnText, { color: '#2563eb' }]}>Mark Completed</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: '#fef2f2', borderColor: '#fee2e2' }]}
              onPress={() =>
                Alert.alert('Cancel Booking', 'Cancel and notify client?', [
                  { text: 'No' },
                  { text: 'Yes', style: 'destructive', onPress: () => handleProAction(booking, 'cancelled_by_pro') },
                ])
              }
            >
              <AlertCircle size={16} color="#ef4444" />
              <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  // ─── Render ──────────────────────────────────────────────
  const activeBookings = activeTab === 'client' ? clientBookings : proBookings;

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={28} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Bookings</Text>
        <View style={{ width: 44 }} />
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'client' && styles.tabActive]}
          onPress={() => setActiveTab('client')}
        >
          <User size={16} color={activeTab === 'client' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.tabLabel, activeTab === 'client' && styles.tabLabelActive]}>
            My Bookings
          </Text>
          {clientBookings.filter(b => b.status === 'pending').length > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>
                {clientBookings.filter(b => b.status === 'pending').length}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === 'pro' && styles.tabActive]}
          onPress={() => setActiveTab('pro')}
        >
          <Briefcase size={16} color={activeTab === 'pro' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.tabLabel, activeTab === 'pro' && styles.tabLabelActive]}>
            My Clients
          </Text>
          {proBookings.filter(b => b.status === 'pending').length > 0 && (
            <View style={styles.tabBadge}>
              <Text style={styles.tabBadgeText}>
                {proBookings.filter(b => b.status === 'pending').length}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Summary strip */}
      <View style={styles.summaryStrip}>
        <Text style={styles.summaryText}>
          {activeTab === 'client'
            ? `${clientBookings.length} booking${clientBookings.length !== 1 ? 's' : ''} you made`
            : `${proBookings.length} client booking${proBookings.length !== 1 ? 's' : ''}`}
        </Text>
        {activeTab === 'pro' && proBookings.filter(b => b.status === 'pending').length > 0 && (
          <Text style={styles.pendingAlert}>
            ⚡ {proBookings.filter(b => b.status === 'pending').length} pending action
          </Text>
        )}
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {activeBookings.length === 0 ? (
            <View style={styles.emptyContainer}>
              {activeTab === 'client' ? (
                <User size={48} color="#cbd5e1" />
              ) : (
                <Briefcase size={48} color="#cbd5e1" />
              )}
              <Text style={styles.emptyTitle}>
                {activeTab === 'client' ? 'No bookings yet' : 'No client bookings yet'}
              </Text>
              <Text style={styles.emptySubtext}>
                {activeTab === 'client'
                  ? 'Book a professional from the Home screen to get started.'
                  : 'When clients book your service, their requests will appear here.'}
              </Text>
            </View>
          ) : (
            activeBookings.map(booking =>
              activeTab === 'client'
                ? <ClientBookingCard key={booking.id} booking={booking} />
                : <ProBookingCard key={booking.id} booking={booking} />
            )
          )}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}

      {/* Reschedule Modal */}
      <Modal visible={rescheduleModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.dragHandle} />
            <Text style={styles.modalTitle}>Reschedule Booking</Text>

            <Text style={styles.sectionLabel}>Select New Date</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
              {dates.map(item => {
                const isUnavailable = unavailableDates.includes(item.id);
                const isFull = fullDates.includes(item.id);
                const isDisabled = isUnavailable || isFull;
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => !isDisabled && setSelectedDate(item.id)}
                    disabled={isDisabled}
                    style={[
                      styles.dateCard,
                      selectedDate === item.id && styles.dateCardSelected,
                      isFull && { backgroundColor: '#fef3c7', borderColor: '#f59e0b', borderWidth: 1 },
                      isUnavailable && !isFull && { backgroundColor: '#fee2e2', borderColor: '#ef4444', borderWidth: 1 },
                    ]}
                  >
                    <Text style={[styles.dateDay, selectedDate === item.id && { color: '#fff' }]}>{item.dayName}</Text>
                    <Text style={[styles.dateNumber, selectedDate === item.id && { color: '#fff' }]}>{item.dayNumber}</Text>
                    {isDisabled && (
                      <Text style={{ fontSize: 9, color: isFull ? '#d97706' : '#ef4444', fontWeight: 'bold', marginTop: 2 }}>
                        {isFull ? 'FULL' : 'OFF'}
                      </Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={styles.sectionLabel}>Select New Time</Text>
            <View style={styles.timeGrid}>
              {availableHours.map(time => (
                <TouchableOpacity
                  key={time}
                  style={[styles.timeChip, selectedSlot === time && styles.timeChipActive]}
                  onPress={() => setSelectedSlot(time)}
                >
                  <Text style={[styles.timeChipText, selectedSlot === time && { color: '#fff' }]}>{time}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnCancel} onPress={() => setRescheduleModalVisible(false)}>
                <Text style={styles.modalBtnCancelText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalBtnConfirm}
                onPress={() => handleClientAction(bookingToReschedule, 'reschedule')}
              >
                <Text style={styles.modalBtnConfirmText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16, backgroundColor: '#fff',
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  backBtn: { padding: 8, backgroundColor: '#f8fafc', borderRadius: 12 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#1e293b' },

  // Tabs
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingBottom: 0,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 6,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: '#2563eb' },
  tabLabel: { fontSize: 14, fontWeight: '600', color: '#94a3b8' },
  tabLabelActive: { color: '#2563eb' },
  tabBadge: {
    backgroundColor: '#ef4444',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  tabBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },

  // Summary strip
  summaryStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#f8fafc',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  summaryText: { fontSize: 13, color: '#64748b', fontWeight: '500' },
  pendingAlert: { fontSize: 12, color: '#f59e0b', fontWeight: '700' },

  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 16 },

  emptyContainer: { alignItems: 'center', marginTop: 60, paddingHorizontal: 30 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#334155', marginTop: 16 },
  emptySubtext: { fontSize: 14, color: '#94a3b8', textAlign: 'center', marginTop: 8, lineHeight: 22 },

  // Cards
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#1e293b' },
  cardSubtitle: { fontSize: 13, color: '#64748b', marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 11, fontWeight: '700' },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  detailText: { marginLeft: 8, color: '#475569', fontSize: 14, fontWeight: '500' },
  description: { marginTop: 8, fontStyle: 'italic', color: '#94a3b8', fontSize: 13, lineHeight: 20 },

  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 11, borderRadius: 12, borderWidth: 1, gap: 6,
  },
  cancelBtn: { backgroundColor: '#fef2f2', borderColor: '#fecaca' },
  rescheduleBtn: { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
  actionBtnText: { fontWeight: '600', fontSize: 14 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25 },
  dragHandle: { width: 40, height: 5, backgroundColor: '#cbd5e1', borderRadius: 3, alignSelf: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginBottom: 20 },
  sectionLabel: { fontSize: 15, fontWeight: '700', color: '#475569', marginBottom: 12 },

  dateCard: {
    backgroundColor: '#f1f5f9', width: 65, height: 85, borderRadius: 16,
    justifyContent: 'center', alignItems: 'center', marginRight: 10,
  },
  dateCardSelected: { backgroundColor: '#3b82f6' },
  dateDay: { fontSize: 13, color: '#64748b', fontWeight: 'bold' },
  dateNumber: { fontSize: 20, fontWeight: '900', marginTop: 4, color: '#1e293b' },

  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 25 },
  timeChip: {
    paddingVertical: 10, paddingHorizontal: 14, backgroundColor: '#f1f5f9',
    borderRadius: 10, minWidth: '30%', alignItems: 'center',
  },
  timeChipActive: { backgroundColor: '#3b82f6' },
  timeChipText: { fontSize: 14, fontWeight: '600', color: '#475569' },

  modalActions: { flexDirection: 'row', gap: 12 },
  modalBtnCancel: { flex: 1, paddingVertical: 15, alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 14 },
  modalBtnCancelText: { fontWeight: 'bold', color: '#64748b' },
  modalBtnConfirm: { flex: 2, paddingVertical: 15, alignItems: 'center', backgroundColor: '#3b82f6', borderRadius: 14 },
  modalBtnConfirmText: { fontWeight: 'bold', color: '#fff' },
});

export default ClientBookingsScreen;
