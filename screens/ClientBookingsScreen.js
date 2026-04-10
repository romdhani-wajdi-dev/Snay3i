import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Alert, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Calendar, Clock, DollarSign, XCircle, RefreshCw, HandPlatter } from 'lucide-react-native';
import { collection, query, where, onSnapshot, doc, updateDoc, addDoc, getDoc } from 'firebase/firestore';
import { db, auth } from '../src/config/firebase';

const ClientBookingsScreen = ({ navigation }) => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rescheduleModalVisible, setRescheduleModalVisible] = useState(false);
  const [bookingToReschedule, setBookingToReschedule] = useState(null);

  // Re-use logic from BookingScreen for rescheduling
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

  const availableHours = useMemo(() => {
    return Array.from({ length: 11 }, (_, i) => `${(i + 8).toString().padStart(2, '0')}:00`);
  }, []);

  const [selectedDate, setSelectedDate] = useState(dates[0].id);
  const [selectedSlot, setSelectedSlot] = useState(availableHours[0]);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [fullDates, setFullDates] = useState([]);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) {
      setLoading(false);
      return;
    }

    const q = query(collection(db, 'bookings'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const b = [];
      snapshot.forEach(doc => b.push({ id: doc.id, ...doc.data() }));
      
      // Sort newest first
      b.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setBookings(b);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const handleAction = async (booking, action) => {
    try {
      const newStatus = action === 'cancel' ? 'cancelled_by_client' : 'rescheduled';
      
      let updatePayload = { status: newStatus };
      if (action === 'reschedule') {
        updatePayload.date = selectedDate;
        updatePayload.slot = selectedSlot;
        updatePayload.status = booking.status === 'accepted' ? 'accepted' : 'pending'; // Keep status or drop to pending? Let's drop to pending so pro can re-accept. Actually, user asked for reschedule, let's keep status and just notify. Wait, safer to go back to pending so pro confirms new time.
        updatePayload.status = 'pending';
      }

      await updateDoc(doc(db, 'bookings', booking.id), updatePayload);

      // Notify Pro
      if (booking.proUserId) {
        const clientName = auth.currentUser?.displayName || 'Client';
        let msg = `${clientName} a annulé sa réservation avec vous.`;
        if (action === 'reschedule') {
          msg = `${clientName} a reporté sa réservation au ${selectedDate} à ${selectedSlot}. Veuillez confirmer.`;
        }

        await addDoc(collection(db, 'notifications'), {
          targetUserId: booking.proUserId,
          type: 'booking_update',
          message: msg,
          read: false,
          bookingId: booking.id,
          createdAt: new Date().toISOString()
        });

        // Trigger Push
        const notificationService = require('../src/services/notificationService').default;
        await notificationService.sendVercelPush(
          db,
          booking.proUserId,
          'Mise à jour de votre réservation',
          msg,
          { type: 'booking_update' }
        );
      }

      Alert.alert('Succès', action === 'cancel' ? 'Booking cancelled successfully.' : 'Booking rescheduled successfully.');
      if (action === 'reschedule') setRescheduleModalVisible(false);

    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const confirmCancel = (booking) => {
    Alert.alert(
      'Cancel Booking',
      'Are you sure you want to cancel this booking?',
      [
        { text: 'No' },
        { text: 'Yes, Cancel', style: 'destructive', onPress: () => handleAction(booking, 'cancel') }
      ]
    );
  };

  const openReschedule = async (booking) => {
    setBookingToReschedule(booking);
    setSelectedDate(dates.find(d => d.id >= booking.date)?.id || dates[0].id);
    setSelectedSlot(availableHours.includes(booking.slot) ? booking.slot : availableHours[0]);
    setUnavailableDates([]);
    setFullDates([]);

    // Fetch pro's unavailable dates
    if (booking.proUserId) {
      try {
        const proUserDoc = await getDoc(doc(db, 'users', booking.proUserId));
        if (proUserDoc.exists()) {
          const data = proUserDoc.data();
          setUnavailableDates(data.unavailableDates || []);
          setFullDates(data.fullDates || []);
        }
      } catch (e) {
        console.log('Could not fetch pro availability', e);
      }
    }

    setRescheduleModalVisible(true);
  };

  const getStatusColor = (status) => {
    if (status === 'accepted') return '#10b981';
    if (status === 'rejected' || status === 'cancelled_by_pro' || status === 'cancelled_by_client') return '#ef4444';
    if (status === 'completed') return '#3b82f6';
    return '#f59e0b';
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={28} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Bookings</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {bookings.length === 0 ? (
            <View style={styles.emptyContainer}>
              <HandPlatter size={48} color="#cbd5e1" />
              <Text style={styles.emptyText}>You don't have any bookings yet.</Text>
            </View>
          ) : (
            bookings.map(booking => {
              const statusColor = getStatusColor(booking.status);
              const isPast = ['completed', 'cancelled_by_pro', 'cancelled_by_client', 'rejected'].includes(booking.status);

              return (
                <View key={booking.id} style={styles.bookingCard}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.proName}>{booking.proName}</Text>
                    <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
                      <Text style={[styles.statusText, { color: statusColor }]}>
                        {booking.status.replace('_', ' ').toUpperCase()}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.detailRow}>
                    <Calendar size={16} color="#64748b" />
                    <Text style={styles.detailText}>{booking.date}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Clock size={16} color="#64748b" />
                    <Text style={styles.detailText}>{booking.slot}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <DollarSign size={16} color="#64748b" />
                    <Text style={styles.detailText}>{booking.price}€ / h</Text>
                  </View>
                  {booking.description && (
                    <Text style={styles.descriptionText} numberOfLines={2}>"{booking.description}"</Text>
                  )}

                  {!isPast && (
                    <View style={styles.actionsRow}>
                      <TouchableOpacity 
                        style={[styles.actionBtn, { backgroundColor: '#fef2f2', borderColor: '#fee2e2' }]}
                        onPress={() => confirmCancel(booking)}
                      >
                        <XCircle size={18} color="#ef4444" />
                        <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>Cancel</Text>
                      </TouchableOpacity>

                      <TouchableOpacity 
                        style={[styles.actionBtn, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]}
                        onPress={() => openReschedule(booking)}
                      >
                        <RefreshCw size={18} color="#3b82f6" />
                        <Text style={[styles.actionBtnText, { color: '#3b82f6' }]}>Reschedule</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      )}

      {/* Reschedule Modal */}
      <Modal visible={rescheduleModalVisible} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.dragHandle} />
            <Text style={styles.modalTitle}>Reschedule Booking</Text>
            
            <Text style={styles.sectionLabel}>Select New Date</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dateList}>
              {dates.map((item) => {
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
                    <Text style={[styles.dateDay, selectedDate === item.id && styles.textWhite, isDisabled && { color: isFull ? '#d97706' : '#ef4444' }]}>
                      {item.dayName}
                    </Text>
                    <Text style={[styles.dateNumber, selectedDate === item.id && styles.textWhite, isDisabled && { color: isFull ? '#d97706' : '#ef4444' }]}>
                      {item.dayNumber}
                    </Text>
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
              {availableHours.map((time) => (
                <TouchableOpacity 
                  key={time} 
                  style={[styles.timeChip, selectedSlot === time && styles.timeChipActive]} 
                  onPress={() => setSelectedSlot(time)}
                >
                  <Text style={[styles.timeChipText, selectedSlot === time && styles.timeChipTextActive]}>{time}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalBtnCancel} onPress={() => setRescheduleModalVisible(false)}>
                <Text style={styles.modalBtnCancelText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnConfirm} onPress={() => handleAction(bookingToReschedule, 'reschedule')}>
                <Text style={styles.modalBtnConfirmText}>Confirm Reschedule</Text>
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
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, backgroundColor: '#fff' },
  backBtn: { padding: 8, backgroundColor: '#f8fafc', borderRadius: 12 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1e293b' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 20 },
  emptyContainer: { alignItems: 'center', marginTop: 50 },
  emptyText: { color: '#64748b', fontSize: 16, marginTop: 15 },
  
  bookingCard: { backgroundColor: '#fff', padding: 20, borderRadius: 20, marginBottom: 15, elevation: 2 },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  proName: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  statusText: { fontSize: 12, fontWeight: 'bold' },
  detailRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  detailText: { marginLeft: 10, color: '#475569', fontSize: 15, fontWeight: '500' },
  descriptionText: { marginTop: 10, fontStyle: 'italic', color: '#94a3b8', fontSize: 14 },

  actionsRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 20, gap: 10 },
  actionBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 12, borderWidth: 1 },
  actionBtnText: { marginLeft: 8, fontWeight: '600', fontSize: 14 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25 },
  dragHandle: { width: 40, height: 5, backgroundColor: '#cbd5e1', borderRadius: 3, alignSelf: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginBottom: 20 },
  sectionLabel: { fontSize: 15, fontWeight: '700', color: '#475569', marginBottom: 15 },
  
  dateList: { flexDirection: 'row', marginBottom: 25 },
  dateCard: { backgroundColor: '#f1f5f9', width: 65, height: 85, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  dateCardSelected: { backgroundColor: '#3b82f6' },
  dateDay: { fontSize: 13, color: '#64748b', fontWeight: 'bold' },
  dateNumber: { fontSize: 20, fontWeight: '900', marginTop: 4, color: '#1e293b' },
  textWhite: { color: '#fff' },

  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 30 },
  timeChip: { paddingVertical: 10, paddingHorizontal: 15, backgroundColor: '#f1f5f9', borderRadius: 10, minWidth: '30%', alignItems: 'center' },
  timeChipActive: { backgroundColor: '#3b82f6' },
  timeChipText: { fontSize: 15, fontWeight: '600', color: '#475569' },
  timeChipTextActive: { color: '#fff' },

  modalActions: { flexDirection: 'row', gap: 15 },
  modalBtnCancel: { paddingVertical: 15, flex: 1, alignItems: 'center', backgroundColor: '#f1f5f9', borderRadius: 14 },
  modalBtnCancelText: { fontWeight: 'bold', color: '#64748b' },
  modalBtnConfirm: { paddingVertical: 15, flex: 2, alignItems: 'center', backgroundColor: '#3b82f6', borderRadius: 14 },
  modalBtnConfirmText: { fontWeight: 'bold', color: '#fff' }
});

export default ClientBookingsScreen;
