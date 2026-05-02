import React, { useState, useEffect, useMemo, useContext, useCallback } from 'react';
import { InteractionManager } from 'react-native';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Modal,
  TextInput,
  FlatList,
  Image,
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
  Star,
  Coins,
} from 'lucide-react-native';
import { collection, query, where, onSnapshot, doc, updateDoc, addDoc, getDoc, getDocs, setDoc, serverTimestamp, increment } from 'firebase/firestore';
import { db, auth } from '../src/config/firebase';
import { useCustomAlert } from '../src/components/CustomAlert';
import { AppContext } from '../src/context/AppContext';
import notificationService from '../src/services/notificationService';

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

// ─── Subcomponents ────────────────────────────────────────────
const ClientBookingCard = React.memo(({ booking, colors, t, confirmCancel, openReschedule, onViewDetails }) => {
  const statusInfo = getStatus(booking.status);
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{booking.proName || 'Professional'}</Text>
          <Text style={styles.cardSubtitle}>{booking.serviceTitle || t('Service', 'Service', 'خدمة')}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
          <Text style={[styles.statusText, { color: statusInfo.text }]}>{statusInfo.label}</Text>
        </View>
      </View>
      <View style={styles.detailRow}>
        <Calendar size={14} color="#64748b" />
        <Text style={styles.detailText}>{booking.date || 'TBD'} • {booking.slot || 'TBD'}</Text>
      </View>
      <View style={styles.detailRow}>
        <DollarSign size={14} color="#64748b" />
        <Text style={styles.detailText}>{booking.price ? `${booking.price} DT` : t('Consultation', 'Consultation', 'استشارة')}</Text>
      </View>
      <TouchableOpacity 
        style={styles.viewBtn} 
        onPress={() => onViewDetails(booking)}
      >
        <Text style={styles.viewBtnText}>{t('View Details', 'Voir les détails', 'عرض التفاصيل')}</Text>
      </TouchableOpacity>
      {booking.status === 'pending' && (
        <View style={styles.actionsRow}>
          <TouchableOpacity style={[styles.actionBtn, styles.cancelBtn]} onPress={() => confirmCancel(booking)}>
            <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>{t('Cancel', 'Annuler', 'إلغاء')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, styles.rescheduleBtn]} onPress={() => openReschedule(booking)}>
            <RefreshCw size={14} color="#3b82f6" />
            <Text style={[styles.actionBtnText, { color: '#3b82f6' }]}>{t('Reschedule', 'Reporter', 'إعادة جدولة')}</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
});

const ProBookingCard = React.memo(({ booking, colors, t, handleProAction, showAlert, setRatingBooking, setClientRating, setRatingModalVisible, onViewDetails }) => {
  const statusInfo = getStatus(booking.status);
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>{booking.userName || 'Client'}</Text>
          <Text style={styles.cardSubtitle}>{booking.serviceTitle || t('Service request', 'Demande de service', 'طلب خدمة')}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusInfo.bg }]}>
          <Text style={[styles.statusText, { color: statusInfo.text }]}>{statusInfo.label}</Text>
        </View>
      </View>
      <View style={styles.detailRow}>
        <Calendar size={14} color="#64748b" />
        <Text style={styles.detailText}>{booking.date || 'TBD'} • {booking.slot || 'TBD'}</Text>
      </View>
      <View style={styles.detailRow}>
        <DollarSign size={14} color="#64748b" />
        <Text style={styles.detailText}>{booking.price ? `${booking.price} DT` : t('Price not set', 'Prix non défini', 'السعر غير محدد')}</Text>
      </View>
      <TouchableOpacity 
        style={styles.viewBtn} 
        onPress={() => onViewDetails(booking)}
      >
        <Text style={styles.viewBtnText}>{t('View Details', 'Voir les détails', 'عرض التفاصيل')}</Text>
      </TouchableOpacity>
      
      {/* Action Buttons for Pros */}
      {booking.status === 'pending' && (
        <View style={styles.actionsRow}>
          <TouchableOpacity style={[styles.actionBtn, styles.cancelBtn]} onPress={() => handleProAction(booking, 'rejected')}>
            <XCircle size={14} color="#ef4444" />
            <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>{t('Reject', 'Refuser', 'رفض')}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.actionBtn, { backgroundColor: '#dcfce7', borderColor: '#bbf7d0' }]} onPress={() => handleProAction(booking, 'accepted')}>
            <CheckCircle2 size={14} color="#15803d" />
            <Text style={[styles.actionBtnText, { color: '#15803d' }]}>{t('Accept', 'Accepter', 'قبول')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {booking.status === 'accepted' && (
        <View style={styles.actionsRow}>
          <TouchableOpacity 
            style={[styles.actionBtn, { backgroundColor: '#eff6ff', borderColor: '#bfdbfe' }]} 
            onPress={() => handleProAction(booking, 'completed')}
          >
            <CheckCircle2 size={14} color="#1d4ed8" />
            <Text style={[styles.actionBtnText, { color: '#1d4ed8' }]}>{t('Mark Completed', 'Marquer terminé', 'تحديد كمكتمل')}</Text>
          </TouchableOpacity>
        </View>
      )}
      {booking.status === 'completed' && !booking.clientRated && (
         <View style={styles.actionsRow}>
          <TouchableOpacity 
            style={[styles.actionBtn, { backgroundColor: '#fef3c7', borderColor: '#fde68a' }]} 
            onPress={() => {
              setRatingBooking(booking);
              setClientRating(5);
              setRatingModalVisible(true);
            }}
          >
            <Star size={14} color="#d97706" />
            <Text style={[styles.actionBtnText, { color: '#d97706' }]}>{t('Rate Client', 'Évaluer Client', 'تقييم العميل')}</Text>
          </TouchableOpacity>
         </View>
      )}
    </View>
  );
});

// ─── Main Screen ────────────────────────────────────────────
const ClientBookingsScreen = ({ navigation }) => {
  const { t, colors } = useContext(AppContext);
  const { showAlert, AlertComponent } = useCustomAlert();
  const [activeTab, setActiveTab] = useState('client');
  const [clientBookings, setClientBookings] = useState([]);   // bookings I made (userId == me)
  const [proBookings, setProBookings] = useState([]);          // bookings clients made with me (proUserId == me)
  const [loading, setLoading] = useState(true);

  // Reschedule modal state
  const [rescheduleModalVisible, setRescheduleModalVisible] = useState(false);
  const [bookingToReschedule, setBookingToReschedule] = useState(null);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [fullDates, setFullDates] = useState([]);
  const [coinBalance, setCoinBalance] = useState(0);

  // Client rating state
  const [ratingModalVisible, setRatingModalVisible] = useState(false);
  const [ratingBooking, setRatingBooking] = useState(null);
  const [clientRating, setClientRating] = useState(5);
  const [clientComment, setClientComment] = useState('');
  const [ratingSubmitting, setRatingSubmitting] = useState(false);

  // Details Modal state
  const [detailsModalVisible, setDetailsModalVisible] = useState(false);
  const [selectedBookingDetails, setSelectedBookingDetails] = useState(null);

  const dates = useMemo(() => {
    const days = [];
    const now = new Date();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(now.getDate() + i);
      const localDateStr = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
      days.push({ id: localDateStr, dayName: dayNames[d.getDay()], dayNumber: d.getDate().toString() });
    }
    return days;
  }, []);

  const [selectedDate, setSelectedDate] = useState(dates[0].id);

  const availableHours = useMemo(() => {
    const hours = Array.from({ length: 11 }, (_, i) => `${(i + 8).toString().padStart(2, '0')}:00`);
    if (selectedDate) {
      const today = new Date();
      const todayStr = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().split('T')[0];
      if (selectedDate === todayStr) {
        const currentHour = today.getHours();
        return hours.filter(h => parseInt(h.split(':')[0], 10) > currentHour);
      }
    }
    return hours;
  }, [selectedDate]);

  const [selectedSlot, setSelectedSlot] = useState('08:00');

  // ── Firestore listeners (deferred so they don't block nav animation) ────
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) { setLoading(false); return; }

    let unsub1, unsub2, unsubCoins;

    const interactionPromise = { cancel: () => {} }; (async () => {
      let loaded = 0;
      const maybeFinish = () => { if (++loaded >= 2) setLoading(false); };

      // Bookings where I am the CLIENT
      const q1 = query(collection(db, 'bookings'), where('userId', '==', user.uid));
      unsub1 = onSnapshot(q1, (snap) => {
        const b = [];
        snap.forEach(d => b.push({ id: d.id, ...d.data() }));
        b.sort((a, bx) => {
          const getMs = (dateVal) => {
             if (!dateVal) return 0;
             if (typeof dateVal === 'string') return new Date(dateVal).getTime();
             if (dateVal.toDate) return dateVal.toDate().getTime();
             return new Date(dateVal).getTime();
          };
          return getMs(bx.createdAt) - getMs(a.createdAt);
        });
        setClientBookings(b);
        maybeFinish();
      });

      // Bookings where I am the PROFESSIONAL
      const q2 = query(collection(db, 'bookings'), where('proUserId', '==', user.uid));
      unsub2 = onSnapshot(q2, (snap) => {
        const b = [];
        snap.forEach(d => b.push({ id: d.id, ...d.data() }));
        b.sort((a, bx) => {
          const getMs = (dateVal) => {
             if (!dateVal) return 0;
             if (typeof dateVal === 'string') return new Date(dateVal).getTime();
             if (dateVal.toDate) return dateVal.toDate().getTime();
             return new Date(dateVal).getTime();
          };
          return getMs(bx.createdAt) - getMs(a.createdAt);
        });
        setProBookings(b);
        maybeFinish();
      });

      // Listen to coin balance
      unsubCoins = onSnapshot(doc(db, 'users', user.uid), (snap) => {
        if (snap.exists()) setCoinBalance(snap.data().coins || 0);
      });
    })();

    return () => {
      interactionPromise.cancel();
      if (unsub1) unsub1();
      if (unsub2) unsub2();
      if (unsubCoins) unsubCoins();
    };
  }, []);

  // ── Actions ──────────────────────────────────────────────
  const handleClientAction = async (booking, action) => {
    let currentStep = 'init';
    try {
      let updatePayload = {};
      if (action === 'cancel') {
        updatePayload = { status: 'cancelled_by_client' };
      } else if (action === 'reschedule') {
        updatePayload = { status: 'pending', date: selectedDate, slot: selectedSlot };
      }

      currentStep = 'update_booking';
      await updateDoc(doc(db, 'bookings', booking.id), updatePayload);

      currentStep = 'query_notifications';
      // SYNC: Clear all old unread notifications for this booking
      try {
        const syncQuery = query(
          collection(db, 'notifications'),
          where('targetUserId', '==', auth.currentUser.uid),
          where('bookingId', '==', booking.id),
          where('read', '==', false)
        );
        const syncSnap = await getDocs(syncQuery);
        
        currentStep = 'update_notifications';
        for (const d of syncSnap.docs) {
          await updateDoc(doc(db, 'notifications', d.id), { read: true });
        }
      } catch (syncErr) {
        console.log('Non-critical error syncing notifications:', syncErr);
      }

      currentStep = 'add_notification';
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

        currentStep = 'send_push';
        await notificationService.sendVercelPush(db, booking.proUserId, 'Mise à jour de réservation', msg, { type: 'booking_update' });
      }

      currentStep = 'show_alert';
      showAlert({
        type: action === 'cancel' ? 'warning' : 'success',
        title: action === 'cancel' ? t('Booking Cancelled', 'Réservation annulée', 'تم إلغاء الحجز') : t('Booking Rescheduled', 'Réservation reportée', 'تم إعادة جدولة الحجز'),
        message: action === 'cancel'
          ? t('Your booking has been cancelled.', 'Votre réservation a été annulée.', 'تم إلغاء حجزك.')
          : t('Your booking has been rescheduled successfully.', 'Votre réservation a été reportée avec succès.', 'تمت إعادة جدولة حجزك بنجاح.'),
        buttons: [{ text: 'OK' }]
      });
      if (action === 'reschedule') setRescheduleModalVisible(false);
    } catch (err) {
      console.error('Client action error at step:', currentStep, err);
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: `[${currentStep}] ${err.message}`, buttons: [{ text: 'OK' }] });
    }
  };

  const handleProAction = async (booking, newStatus) => {
    try {
      const currentUser = auth.currentUser;

      const executeProAction = async () => {
        let currentStep = 'init';
        try {
          if (newStatus === 'accepted') {
            currentStep = 'deduct_coins';
            await updateDoc(doc(db, 'users', currentUser.uid), { coins: increment(-1) });
          }

          currentStep = 'update_booking';
          const updatePayload = { status: newStatus };
          if (newStatus === 'accepted') {
            updatePayload.chatUnlocked = true;
            updatePayload.coinDeducted = true;
          }
          await updateDoc(doc(db, 'bookings', booking.id), updatePayload);

          // Create chat document when accepting
          if (newStatus === 'accepted' && booking.userId) {
            currentStep = 'create_chat';
            const chatDocId = [currentUser.uid, booking.userId].sort().join('_');
            const chatDocRef = doc(db, 'chats', chatDocId);
            await setDoc(chatDocRef, {
              participants: [currentUser.uid, booking.userId],
              participantNames: {
                [currentUser.uid]: currentUser.displayName || 'Provider',
                [booking.userId]: booking.userName || 'Client'
              },
              participantAvatars: {
                [currentUser.uid]: 'https://randomuser.me/api/portraits/men/1.jpg',
                [booking.userId]: 'https://randomuser.me/api/portraits/lego/1.jpg'
              },
              lastMessage: '',
              updatedAt: serverTimestamp()
            }, { merge: true });
          }

          currentStep = 'query_notifications';
          // SYNC: Clear all old unread notifications for this booking
          try {
            const syncQuery = query(
              collection(db, 'notifications'),
              where('targetUserId', '==', currentUser.uid),
              where('bookingId', '==', booking.id),
              where('read', '==', false)
            );
            const syncSnap = await getDocs(syncQuery);
            
            currentStep = 'update_notifications';
            for (const d of syncSnap.docs) {
              await updateDoc(doc(db, 'notifications', d.id), { read: true });
            }
          } catch (syncErr) {
            console.log('Non-critical error syncing notifications:', syncErr);
          }

          if (booking.userId) {
            currentStep = 'add_notification';
            const proName = currentUser?.displayName || 'Le prestataire';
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

            currentStep = 'send_push';
            await notificationService.sendVercelPush(db, booking.userId, 'Mise à jour de réservation', msg, { type: 'booking_response' });
          }

          currentStep = 'show_alert';
          // Show rating modal after marking completed
          if (newStatus === 'completed' && !booking.clientRated) {
            setRatingBooking(booking);
            setClientRating(5);
            setClientComment('');
            setRatingModalVisible(true);
            return;
          }

          showAlert({
            type: newStatus === 'accepted' ? 'success' : (newStatus === 'completed' ? 'info' : 'error'),
            title: newStatus === 'accepted'
              ? t('Booking Accepted ✅ (-1 🪙)', 'Réservation acceptée ✅ (-1 🪙)', 'تم قبول الحجز ✅ (-1 🪙)')
              : newStatus === 'completed'
              ? t('Marked as Completed', 'Marqué comme terminé', 'تم التمييز كمكتمل')
              : t('Booking Cancelled', 'Réservation annulée', 'تم إلغاء الحجز'),
            message: newStatus === 'accepted'
              ? t('1 coin has been deducted. Chat is now unlocked!', '1 coin a été déduit. Le chat est maintenant déverrouillé!', 'تم خصم عملة واحدة. تم فتح المحادثة!')
              : t('The client has been notified.', 'Le client a été notifié.', 'تم إعلام العميل.'),
            buttons: [{ text: 'OK' }]
          });
        } catch (err) {
          console.error('Pro action error at step:', currentStep, err);
          showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: `[${currentStep}] ${err.message}`, buttons: [{ text: 'OK' }] });
        }
      };

      if (newStatus === 'accepted') {
        const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
        const currentCoins = userSnap.exists() ? (userSnap.data().coins || 0) : 0;
        
        if (currentCoins < 1) {
          showAlert({
            type: 'warning',
            title: t('Insufficient Coins 🪙', 'Coins insuffisants 🪙', 'عملات غير كافية 🪙'),
            message: t(
              'You need at least 1 coin to accept a booking. Please recharge your balance.',
              'Vous avez besoin d\'au moins 1 coin pour accepter une réservation. Veuillez recharger votre solde.',
              'تحتاج إلى عملة واحدة على الأقل لقبول حجز. يرجى شحن رصيدك.'
            ),
            buttons: [
              { text: t('Recharge', 'Recharger', 'شحن'), onPress: () => navigation.navigate('Recharge') },
              { text: t('Cancel', 'Annuler', 'إلغاء'), style: 'cancel' },
            ]
          });
          return;
        }

        showAlert({
          type: 'info',
          title: t('Deduct 1 Coin?', 'Déduire 1 Coin?', 'خصم 1 عملة؟'),
          message: t(
            '1 coin will be deducted from your balance to accept this booking. Proceed?',
            '1 coin sera déduit de votre solde pour accepter cette réservation. Continuer?',
            'سيتم خصم 1 عملة من رصيدك لقبول هذا الحجز. هل تريد المتابعة؟'
          ),
          buttons: [
            { text: t('Cancel', 'Annuler', 'إلغاء'), style: 'cancel' },
            { text: t('Yes, Accept', 'Oui, Accepter', 'نعم، أوافق'), onPress: executeProAction }
          ]
        });
        return;
      } else {
        await executeProAction();
      }
    } catch (err) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: err.message, buttons: [{ text: 'OK' }] });
    }
  };

  const handleSubmitClientRating = async () => {
    if (!ratingBooking) return;
    setRatingSubmitting(true);
    try {
      const currentUser = auth.currentUser;
      // 1. Update client's rolling rating in users collection
      const clientRef = doc(db, 'users', ratingBooking.userId);
      await updateDoc(clientRef, {
        clientRatingTotal: increment(clientRating),
        clientRatingCount: increment(1),
      });

      // 2. Calculate and update the average
      const clientSnap = await getDoc(clientRef);
      if (clientSnap.exists()) {
        const data = clientSnap.data();
        const newAvg = (data.clientRatingTotal || clientRating) / (data.clientRatingCount || 1);
        await updateDoc(clientRef, { clientRating: parseFloat(newAvg.toFixed(1)) });

        // Auto-ban if rating is too low
        if (newAvg < 2.0 && (data.clientRatingCount || 0) >= 3) {
          await updateDoc(clientRef, { isBanned: true });
        }
      }

      // 3. Mark booking as rated and store the comment
      await updateDoc(doc(db, 'bookings', ratingBooking.id), {
        clientRated: true,
        clientRating: clientRating,
        clientComment: clientComment
      });

      // 4. ✅ Write a PUBLIC review to clientReviews collection
      //    so it shows on the client's profile for everyone to see
      await addDoc(collection(db, 'clientReviews'), {
        clientUserId: ratingBooking.userId,
        clientName: ratingBooking.userName || 'Client',
        providerUserId: currentUser.uid,
        providerName: currentUser.displayName || 'Provider',
        rating: clientRating,
        comment: clientComment || '',
        bookingId: ratingBooking.id,
        createdAt: new Date().toISOString(),
      });

      setRatingModalVisible(false);
      showAlert({
        type: 'success',
        title: t('Rating Submitted ⭐', 'Évaluation soumise ⭐', 'تم إرسال التقييم ⭐'),
        message: t('Thank you for rating this client.', 'Merci d\'avoir évalué ce client.', 'شكراً لتقييم هذا العميل.'),
        buttons: [{ text: 'OK' }]
      });
    } catch (err) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: err.message, buttons: [{ text: 'OK' }] });
    } finally {
      setRatingSubmitting(false);
    }
  };

  const openReschedule = async (booking) => {
    setBookingToReschedule(booking);
    const newSelectedDate = dates.find(d => d.id >= booking.date)?.id || dates[0].id;
    setSelectedDate(newSelectedDate);
    
    // Dynamically compute available hours for the new selected date to prevent closure issues
    const hours = Array.from({ length: 11 }, (_, i) => `${(i + 8).toString().padStart(2, '0')}:00`);
    let computedHours = hours;
    const today = new Date();
    const todayStr = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().split('T')[0];
    if (newSelectedDate === todayStr) {
      const currentHour = today.getHours();
      computedHours = hours.filter(h => parseInt(h.split(':')[0], 10) > currentHour);
    }
    
    setSelectedSlot(computedHours.includes(booking.slot) ? booking.slot : (computedHours[0] || '08:00'));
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
    showAlert({
      type: 'warning',
      title: t('Cancel Booking', 'Annuler la réservation', 'إلغاء الحجز'),
      message: t('Are you sure you want to cancel this booking?', 'Êtes-vous sûr de vouloir annuler cette réservation?', 'هل أنت متأكد من إلغاء هذا الحجز؟'),
      buttons: [
        { text: t('No', 'Non', 'لا'), style: 'cancel' },
        { text: t('Yes, Cancel', 'Oui, Annuler', 'نعم، إلغاء'), style: 'destructive', onPress: () => handleClientAction(booking, 'cancel') },
      ]
    });
  };

// ─── Main Screen ──────────────────────────────────────────────
  const activeBookings = activeTab === 'client' ? clientBookings : proBookings;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {AlertComponent}
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backBtn, { backgroundColor: colors.surface }]}>
          <ChevronLeft size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Bookings', 'Réservations', 'الحجوزات')}</Text>
        <View style={{ width: 44 }} />
      </View>

      {/* Tabs */}
      <View style={[styles.tabBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'client' && styles.tabActive]}
          onPress={() => setActiveTab('client')}
        >
          <User size={16} color={activeTab === 'client' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.tabLabel, activeTab === 'client' && styles.tabLabelActive]}>
            {t('My Bookings', 'Mes Réservations', 'حجوزاتي')}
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
            {t('My Clients', 'Mes Clients', 'عملائي')}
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
      <View style={[styles.summaryStrip, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
          {activeTab === 'client'
            ? `${clientBookings.length} ${t('booking(s) you made', 'réservation(s) effectuée(s)', 'حجز(ات) قمت بها')}`
            : `${proBookings.length} ${t('client booking(s)', 'réservation(s) client', 'حجز(ات) عميل')}`}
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
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} style={{ flex: 1 }} removeClippedSubviews={false} keyboardShouldPersistTaps="handled">
          {activeBookings.length === 0 ? (
            <View style={styles.emptyContainer}>
              {activeTab === 'client' ? (
                <User size={48} color="#cbd5e1" />
              ) : (
                <Briefcase size={48} color="#cbd5e1" />
              )}
              <Text style={[styles.emptyTitle, { color: colors.text }]}>
                {activeTab === 'client' ? t('No bookings yet', 'Aucune réservation', 'لا توجد حجوزات') : t('No client bookings yet', 'Aucune réservation client', 'لا توجد حجوزات للعملاء')}
              </Text>
              <Text style={[styles.emptySubtext, { color: colors.textMuted }]}>
                {activeTab === 'client'
                  ? t('Book a professional from the Home screen.', 'Réservez un professionnel depuis l\'écran d\'accueil.', 'احجز محترفاً من الشاشة الرئيسية.')
                  : t('Client bookings will appear here.', 'Les réservations clients apparaîtront ici.', 'ستظهر حجوزات العملاء هنا.')}
              </Text>
            </View>
          ) : (
            activeBookings.map(booking =>
              activeTab === 'client'
                ? <ClientBookingCard
                    key={booking.id}
                    booking={booking}
                    colors={colors}
                    t={t}
                    confirmCancel={confirmCancel}
                    openReschedule={openReschedule}
                    onViewDetails={(b) => { setSelectedBookingDetails(b); setDetailsModalVisible(true); }}
                  />
                : <ProBookingCard
                    key={booking.id}
                    booking={booking}
                    colors={colors}
                    t={t}
                    handleProAction={handleProAction}
                    showAlert={showAlert}
                    setRatingBooking={setRatingBooking}
                    setClientRating={setClientRating}
                    setRatingModalVisible={setRatingModalVisible}
                    onViewDetails={(b) => { setSelectedBookingDetails(b); setDetailsModalVisible(true); }}
                  />
            )
          )}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}

      {/* Reschedule Modal */}
      <Modal visible={rescheduleModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.border }]} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('Reschedule Booking', 'Reporter la réservation', 'إعادة جدولة الحجز')}</Text>

            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('Select New Date', 'Sélectionner une nouvelle date', 'اختر تاريخاً جديداً')}</Text>
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginBottom: 20 }}
              data={dates}
              keyExtractor={(item) => item.id}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const isUnavailable = unavailableDates.includes(item.id);
                const isFull = fullDates.includes(item.id);
                const isDisabled = isUnavailable || isFull;
                return (
                  <TouchableOpacity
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
              }}
            />

            <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>{t('Select New Time', 'Sélectionner une nouvelle heure', 'اختر وقتاً جديداً')}</Text>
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
              <TouchableOpacity style={[styles.modalBtnCancel, { backgroundColor: colors.surface }]} onPress={() => setRescheduleModalVisible(false)}>
                <Text style={[styles.modalBtnCancelText, { color: colors.textSecondary }]}>{t('Back', 'Retour', 'رجوع')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.modalBtnConfirm}
                onPress={() => handleClientAction(bookingToReschedule, 'reschedule')}
              >
                <Text style={styles.modalBtnConfirmText}>{t('Confirm', 'Confirmer', 'تأكيد')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Client Rating Modal */}
      <Modal visible={ratingModalVisible} transparent animationType="slide" onRequestClose={() => setRatingModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.border }]} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>{t('Rate Client', 'Évaluer le client', 'تقييم العميل')}</Text>
            {ratingBooking && (
              <Text style={{ color: colors.textMuted, marginBottom: 20, fontSize: 14 }}>
                {ratingBooking.userName || 'Client'} • {ratingBooking.date}
              </Text>
            )}
            <View style={styles.ratingStars}>
              {[1,2,3,4,5].map(star => (
                <TouchableOpacity key={star} onPress={() => setClientRating(star)} style={{ padding: 5 }}>
                  <Star size={36} color={star <= clientRating ? '#f59e0b' : '#cbd5e1'} fill={star <= clientRating ? '#f59e0b' : 'transparent'} />
                </TouchableOpacity>
              ))}
            </View>
            <Text style={{ textAlign: 'center', color: colors.textMuted, fontSize: 13, marginTop: 10, marginBottom: 15 }}>
              {clientRating >= 4 ? t('Serious client ✅', 'Client sérieux ✅', 'عميل جاد ✅') :
               clientRating >= 3 ? t('Average client', 'Client moyen', 'عميل متوسط') :
               t('Unserious client ⚠️', 'Client pas sérieux ⚠️', 'عميل غير جاد ⚠️')}
            </Text>

            <TextInput
              style={[styles.input, { backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text, height: 80, textAlignVertical: 'top', marginHorizontal: 20 }]}
              placeholder={t('Write a comment about this client... (optional)', 'Laissez un commentaire sur ce client... (optionnel)', 'اكتب تعليقاً عن هذا العميل... (اختياري)')}
              placeholderTextColor={colors.textMuted}
              multiline
              value={clientComment}
              onChangeText={setClientComment}
            />

            <View style={[styles.modalActions, { marginTop: 20 }]}>
              <TouchableOpacity style={[styles.modalBtnCancel, { backgroundColor: colors.surface }]} onPress={() => setRatingModalVisible(false)}>
                <Text style={[styles.modalBtnCancelText, { color: colors.textSecondary }]}>{t('Skip', 'Passer', 'تخطي')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtnConfirm} onPress={handleSubmitClientRating} disabled={ratingSubmitting}>
                {ratingSubmitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.modalBtnConfirmText}>{t('Submit Rating', 'Soumettre', 'إرسال التقييم')}</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Booking Details Modal */}
      <Modal visible={detailsModalVisible} animationType="slide">
         <SafeAreaView style={{flex: 1, backgroundColor: colors.bg}}>
            <View style={[styles.header, { backgroundColor: colors.card }]}>
               <TouchableOpacity onPress={() => setDetailsModalVisible(false)} style={[styles.backBtn, { backgroundColor: colors.surface }]}>
                  <ChevronLeft size={28} color={colors.text} />
               </TouchableOpacity>
               <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Booking Details', 'Détails de la réservation', 'تفاصيل الحجز')}</Text>
               <View style={{width: 44}} />
            </View>
            <ScrollView contentContainerStyle={{padding: 20}}>
                {selectedBookingDetails?.imageUri ? (
                   <View style={{ width: '100%', height: 250, borderRadius: 16, marginBottom: 20, backgroundColor: colors.surface, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}>
                      <Image 
                         source={{ uri: selectedBookingDetails.imageUri }} 
                         style={{ width: '100%', height: '100%' }} 
                         resizeMode="cover" 
                      />
                   </View>
                ) : null}
                <View style={[styles.inputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.detailSectionTitle, { color: colors.text }]}>{t('Mission Description', 'Description de la mission', 'وصف المهمة')}</Text>
                    <Text style={[styles.detailTextLarge, { color: colors.textSecondary }]}>
                        {selectedBookingDetails?.description || t('No description provided.', 'Aucune description fournie.', 'لم يتم تقديم وصف.')}
                    </Text>
                </View>
                <View style={[styles.inputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Text style={[styles.detailSectionTitle, { color: colors.text }]}>{t('Location Details', "Détails de l'emplacement", 'تفاصيل الموقع')}</Text>
                    {selectedBookingDetails?.lat ? (
                       <Text style={[styles.detailTextLarge, { color: colors.textSecondary }]}>{t('Provided', 'Fourni', 'مُقدم')} (Lat: {selectedBookingDetails.lat.toFixed(4)}, Lng: {selectedBookingDetails.lng.toFixed(4)})</Text>
                    ) : (
                       <Text style={[styles.detailTextLarge, { color: colors.textSecondary }]}>{t('No coordinate location provided.', 'Aucune coordonnée fournie.', 'لم يتم توفير موقع الإحداثيات.')}</Text>
                    )}
                </View>
            </ScrollView>
         </SafeAreaView>
      </Modal>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },

  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16,
    borderBottomWidth: 1,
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
  ratingStars: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 10, backgroundColor: '#fffbeb', padding: 20, borderRadius: 16 },

  // Added Details Styles
  viewBtn: { alignSelf: 'flex-start', marginTop: 16, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: '#f1f5f9', borderRadius: 12 },
  viewBtnText: { color: '#475569', fontWeight: 'bold', fontSize: 13 },
  inputCard: { borderRadius: 16, padding: 18, marginBottom: 15, borderWidth: 1, backgroundColor: '#fff', borderColor: '#e2e8f0', elevation: 1 },
  detailImage: { width: '100%', height: 250, borderRadius: 16, marginBottom: 20 },
  detailSectionTitle: { fontWeight: '800', fontSize: 16, marginBottom: 10 },
  detailTextLarge: { fontSize: 15, lineHeight: 24 },

});

export default ClientBookingsScreen;
