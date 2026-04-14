import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
  Animated,
  RefreshControl,
  Dimensions,
  Modal,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ChevronLeft,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle2,
  XCircle,
  Briefcase,
  Users,
  BarChart3,
  Star,
  AlertCircle,
  Home,
  User,
  MapPin,
  MessageSquare,
  ChevronRight,
  Bell,
  X,
} from 'lucide-react-native';
import { auth, db } from '../src/config/firebase';
import {
  collection,
  query,
  where,
  onSnapshot,
  updateDoc,
  addDoc,
  doc,
  setDoc,
  getDocs,
} from 'firebase/firestore';
import NotificationModal from '../src/components/NotificationModal';
import BottomTabs from '../src/components/BottomTabs';
import { useCustomAlert } from '../src/components/CustomAlert';
import { AppContext } from '../src/context/AppContext';
import { useContext } from 'react';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const ManageServiceScreen = ({ navigation }) => {
  const { t, colors } = useContext(AppContext);
  const { showAlert, AlertComponent } = useCustomAlert();
  const [user, setUser] = useState(auth.currentUser);
  const [bookings, setBookings] = useState([]);
  const [myServices, setMyServices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [earningsPeriod, setEarningsPeriod] = useState('daily'); // daily | weekly | monthly
  const [fadeAnim] = useState(new Animated.Value(0));
  const [notifications, setNotifications] = useState([]);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [fullDates, setFullDates] = useState([]);
  const [detailsModalVisible, setDetailsModalVisible] = useState(false);
  const [selectedBookingDetails, setSelectedBookingDetails] = useState(null);
  const [totalUnread, setTotalUnread] = useState(0);

  const userName = user?.displayName || 'Provider';

  // Auth listener
  useEffect(() => {
    console.log("ManageService: Auth listener initialized.");
    const unsubAuth = auth.onAuthStateChanged((u) => {
      console.log("ManageService: Auth state changed:", u ? "User Logged In (" + u.uid + ")" : "No User");
      setUser(u);
      if (!u) {
        setLoading(false);
      }
    });
    return unsubAuth;
  }, []);

  // Safety Timeout to prevent infinite loading
  useEffect(() => {
    if (loading) {
      const timer = setTimeout(() => {
        if (loading) {
           console.warn("ManageService: Data fetch timed out after 10s. Forcing loading to false.");
           setLoading(false);
        }
      }, 10000);
      return () => clearTimeout(timer);
    }
  }, [loading]);

  // Generate calendar dates (7 days back + today + 14 days forward)
  const calendarDates = useMemo(() => {
    const dates = [];
    const now = new Date();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    for (let i = -7; i <= 14; i++) {
      const d = new Date();
      d.setDate(now.getDate() + i);
      dates.push({
        id: d.toISOString().split('T')[0],
        dayName: dayNames[d.getDay()],
        dayNumber: d.getDate().toString(),
        month: monthNames[d.getMonth()],
        isToday: i === 0,
      });
    }
    return dates;
  }, []);

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  // Fetch bookings + services from Firestore
  useEffect(() => {
    if (!user) {
      console.log("ManageService: Skipping data fetch because user is null.");
      return;
    }

    const timeoutId = setTimeout(() => {
      setLoading(false);
      console.warn("ManageService: Data fetch timed out.");
    }, 10000);

    const bookingsQuery = query(
      collection(db, 'bookings'),
      where('proUserId', '==', user.uid)
    );

    const servicesQuery = query(
      collection(db, 'professionals'),
      where('userId', '==', user.uid)
    );

    const unsubscribeBookings = onSnapshot(bookingsQuery, (snapshot) => {
      console.log(`ManageService: Received ${snapshot.size} bookings.`);
      const items = [];
      snapshot.forEach((d) => items.push({ id: d.id, ...d.data() }));
      setBookings(items);
      setLoading(false);
      setRefreshing(false);
    }, (error) => {
      console.error("ManageService: Bookings snapshot error:", error);
      if (error.code === 'permission-denied') {
        showAlert({ type: 'error', title: t("Permission Error", "Erreur de permission", "خطأ في الإذن"), message: t("Could not load bookings. Check your Firestore Rules.", "Impossible de charger les réservations. Vérifiez vos règles Firestore.", "تعذر تحميل الحجوزات. تحقق من قواعد Firestore الخاصة بك."), buttons: [{ text: 'OK' }] });
      }
      setLoading(false);
      setRefreshing(false);
    });

    const unsubscribeServices = onSnapshot(servicesQuery, (snapshot) => {
      console.log(`ManageService: Received ${snapshot.size} services.`);
      const items = [];
      snapshot.forEach((d) => items.push({ id: d.id, ...d.data() }));
      setMyServices(items);
      setLoading(false);
    }, (error) => {
      console.error("ManageService: Services snapshot error:", error);
      if (error.code === 'permission-denied') {
        showAlert({ type: 'error', title: t("Permission Error", "Erreur de permission", "خطأ في الإذن"), message: t("Could not load your services. Check your Firestore Rules.", "Impossible de charger vos services. Vérifiez vos règles Firestore.", "تعذر تحميل خدماتك. تحقق من قواعد Firestore الخاصة بك."), buttons: [{ text: 'OK' }] });
      }
      setLoading(false);
    });

    // Fade in animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
    }).start();

    // Unread notification listener
    const notifQuery = query(
      collection(db, 'notifications'),
      where('targetUserId', '==', user.uid),
      where('read', '==', false)
    );
    const unsubscribeNotifs = onSnapshot(notifQuery, (snapshot) => {
      const notifs = [];
      snapshot.forEach((doc) => {
        notifs.push({ id: doc.id, ...doc.data() });
      });
      setNotifications(notifs);
    });

    // Current user listener for unavailable dates
    const userDocRef = doc(db, 'users', user.uid);
    const unsubscribeUser = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setUnavailableDates(data.unavailableDates || []);
        setFullDates(data.fullDates || []);
      }
    });

    return () => {
      clearTimeout(timeoutId);
      unsubscribeBookings();
      unsubscribeServices();
      unsubscribeNotifs();
      unsubscribeUser();
    };
  }, [user]);

  // Real-time unread message count for badge
  useEffect(() => {
    if (!user) return;
    const chatsQ = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.uid)
    );
    const unsubChats = onSnapshot(chatsQ, (snapshot) => {
      let sum = 0;
      snapshot.forEach((doc) => { sum += doc.data().unreadCounts?.[user.uid] || 0; });
      setTotalUnread(sum);
    });
    return unsubChats;
  }, [user]);

  // Derived data

  const todayBookings = useMemo(
    () => bookings.filter((b) => b.date === todayStr),
    [bookings, todayStr]
  );

  const selectedDateBookings = useMemo(
    () => bookings.filter((b) => b.date === selectedDate),
    [bookings, selectedDate]
  );

  const acceptedBookings = useMemo(
    () => bookings.filter((b) => b.status === 'accepted'),
    [bookings]
  );

  const totalEarned = useMemo(
    () => acceptedBookings.reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0),
    [acceptedBookings]
  );

  const acceptanceRate = useMemo(() => {
    const decided = bookings.filter((b) => b.status === 'accepted' || b.status === 'rejected');
    if (decided.length === 0) return 100;
    const accepted = decided.filter((b) => b.status === 'accepted').length;
    return Math.round((accepted / decided.length) * 100);
  }, [bookings]);

  // Earnings by period
  const earningsData = useMemo(() => {
    const now = new Date();
    const getDateObj = (dateStr) => new Date(dateStr + 'T00:00:00');

    const filterByRange = (daysBack) => {
      const cutoff = new Date();
      cutoff.setDate(now.getDate() - daysBack);
      return acceptedBookings
        .filter((b) => getDateObj(b.date) >= cutoff && getDateObj(b.date) <= now)
        .reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0);
    };

    const daily = acceptedBookings
      .filter((b) => b.date === todayStr)
      .reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0);

    const weekly = filterByRange(7);
    const monthly = filterByRange(30);

    // Previous period for comparison
    const prevDaily = acceptedBookings
      .filter((b) => {
        const yesterday = new Date();
        yesterday.setDate(now.getDate() - 1);
        return b.date === yesterday.toISOString().split('T')[0];
      })
      .reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0);

    const prevWeekly = (() => {
      const start = new Date();
      start.setDate(now.getDate() - 14);
      const end = new Date();
      end.setDate(now.getDate() - 7);
      return acceptedBookings
        .filter((b) => getDateObj(b.date) >= start && getDateObj(b.date) < end)
        .reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0);
    })();

    const prevMonthly = (() => {
      const start = new Date();
      start.setDate(now.getDate() - 60);
      const end = new Date();
      end.setDate(now.getDate() - 30);
      return acceptedBookings
        .filter((b) => getDateObj(b.date) >= start && getDateObj(b.date) < end)
        .reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0);
    })();

    return {
      daily: { amount: daily, prev: prevDaily },
      weekly: { amount: weekly, prev: prevWeekly },
      monthly: { amount: monthly, prev: prevMonthly },
    };
  }, [acceptedBookings, todayStr]);

  const currentEarnings = earningsData[earningsPeriod];
  const earningsChange = currentEarnings.prev > 0
    ? Math.round(((currentEarnings.amount - currentEarnings.prev) / currentEarnings.prev) * 100)
    : currentEarnings.amount > 0 ? 100 : 0;

  // Booking actions
  const handleAction = async (booking, newStatus, isCancel = false) => {
    try {
      await updateDoc(doc(db, 'bookings', booking.id), { status: newStatus });

      // Notify client
      if (booking.userId) {
        const message = isCancel
           ? `Nous sommes désolés, mais le prestataire ${userName} a dû annuler votre réservation pour le ${booking.date} suite à un imprévu.`
           : `${userName} a ${newStatus === 'accepted' ? 'accepté' : 'refusé'} votre demande de service.`;
           
        await addDoc(collection(db, 'notifications'), {
          targetUserId: booking.userId,
          type: 'booking_response',
          message: message,
          read: false,
          createdAt: new Date().toISOString(),
          bookingId: booking.id,
        });

        // Trigger Push Notification
        await require('../src/services/notificationService').default.sendVercelPush(
          db,
          booking.userId,
          'Mise à jour de réservation',
          message,
          { type: 'booking_response' }
        );
      }

      if (newStatus === 'accepted') {
         await require('../src/services/notificationService').default.scheduleBookingReminder(
             booking,
             "Upcoming Booking",
             `Reminder: You have a booking tomorrow at ${booking.slot}.`
         );
      }

      // SYNC: Mark all related unread notifications as read
      const syncQuery = query(
        collection(db, 'notifications'),
        where('bookingId', '==', booking.id),
        where('read', '==', false)
      );
      const syncSnap = await getDocs(syncQuery);
      for (const d of syncSnap.docs) {
        await updateDoc(doc(db, 'notifications', d.id), { read: true });
      }

      showAlert({
        type: isCancel ? 'warning' : (newStatus === 'accepted' ? 'success' : 'error'),
        title: isCancel ? t('Cancelled', 'Annulé', 'تم الإلغاء') : (newStatus === 'accepted' ? t('✅ Accepted', '✅ Accepté', '✅ تم القبول') : t('❌ Rejected', '❌ Refusé', '❌ تم الرفض')),
        message: t(`Booking ${isCancel ? 'cancelled' : newStatus}. Client has been notified.`, `Réservation ${isCancel ? 'annulée' : newStatus}. Le client a été notifié.`, `تم ${isCancel ? 'إلغاء' : (newStatus === 'accepted' ? 'قبول' : 'رفض')} الحجز. تم إعلام العميل.`),
        buttons: [{ text: 'OK' }]
      });
    } catch (error) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: error.message, buttons: [{ text: 'OK' }] });
    }
  };

  const handleCompleteBooking = async (booking) => {
    try {
      setLoading(true);
      await updateDoc(doc(db, 'bookings', booking.id), { status: 'completed' });
      showAlert({ type: 'success', title: t('Success', 'Succès', 'نجاح'), message: t('Booking marked as completed!', 'Réservation marquée comme terminée!', 'تم تمييز الحجز كمكتمل!'), buttons: [{ text: 'OK' }] });
    } catch (error) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: t('Could not complete booking.', 'Impossible de terminer la réservation.', 'تعذر إكمال الحجز.'), buttons: [{ text: 'OK' }] });
    } finally {
      setLoading(false);
    }
  };

  const handleNotificationAction = async (notif, action) => {
    if (action === 'read') {
      try {
        await updateDoc(doc(db, 'notifications', notif.id), { read: true });
      } catch (err) {
        console.error("Error marking read:", err);
      }
    } else {
      // It's a booking action from notification
      const bookingData = { 
        id: notif.bookingId, 
        userId: notif.bookingData?.userId, 
        date: notif.bookingData?.date || 'unknown' 
      };
      handleAction(bookingData, action);
      // Mark notification as read
      try {
        await updateDoc(doc(db, 'notifications', notif.id), { read: true });
      } catch (err) {
        console.error("Error marking read:", err);
      }
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    // onSnapshot will handle the refresh
    setTimeout(() => setRefreshing(false), 1500);
  }, []);

  const getStatusStyle = (status) => {
    switch (status) {
      case 'accepted': return { label: t('Accepted', 'Accepté', 'تم القبول'), bg: '#dcfce7', text: '#166534' };
      case 'rejected': return { label: t('Rejected', 'Refusé', 'مرفوض'), bg: '#fee2e2', text: '#991b1b' };
      case 'cancelled_by_pro': return { label: t('Cancelled', 'Annulé', 'ملغى'), bg: '#fef2f2', text: '#ef4444' };
      case 'completed': return { label: t('Done', 'Terminé', 'مكتمل'), bg: '#dcfce7', text: '#15803d' };
      default: return { label: t('Pending', 'En attente', 'قيد الانتظار'), bg: '#fef3c7', text: '#92400e' };
    }
  };

  const toggleDayOffState = async (markAsFull = false) => {
    try {
      const isOff = unavailableDates.includes(selectedDate);
      let newDates = [...unavailableDates];
      let newFulls = [...fullDates];
      
      if (isOff) {
        newDates = newDates.filter(d => d !== selectedDate);
        if (newFulls.includes(selectedDate)) {
             newFulls = newFulls.filter(d => d !== selectedDate);
        }
        await setDoc(doc(db, 'users', user.uid), { unavailableDates: newDates, fullDates: newFulls }, { merge: true });
        showAlert({ type: 'success', title: t("Success", "Succès", "نجاح"), message: t(`Marked ${selectedDate} as Available.`, `Marqué ${selectedDate} comme disponible.`, `تم تحديد ${selectedDate} كمتاح.`), buttons: [{ text: 'OK' }] });
      } else {
        const labelText = markAsFull ? t('Full', 'Complet', 'ممتلئ') : t('Day Off', 'Jour de congé', 'يوم عطلة');
        showAlert({
          type: 'warning',
          title: t(`Mark as ${labelText}?`, `Marquer comme ${labelText}?`, `تحديد كـ ${labelText}؟`),
          message: t(`Do you want to cancel all existing bookings for ${selectedDate} and send an apology to those clients?`, `Voulez-vous annuler toutes les réservations existantes pour le ${selectedDate} et envoyer des excuses à ces clients?`, `هل تريد إلغاء جميع الحجوزات الحالية لـ ${selectedDate} وإرسال اعتذار لهؤلاء العملاء؟`),
          buttons: [
            {
               text: t('No, just mark unavailable', 'Non, juste marquer indisponible', 'لا، فقط حدده كغير متاح'),
               style: 'cancel',
               onPress: async () => {
                  newDates.push(selectedDate);
                  if (markAsFull) newFulls.push(selectedDate);
                  await setDoc(doc(db, 'users', user.uid), { unavailableDates: newDates, fullDates: newFulls }, { merge: true });
               }
            },
            {
               text: t('Yes, Cancel All', 'Oui, tout annuler', 'نعم، إلغاء الكل'),
               style: 'destructive',
               onPress: async () => {
                  newDates.push(selectedDate);
                  if (markAsFull) newFulls.push(selectedDate);
                  await setDoc(doc(db, 'users', user.uid), { unavailableDates: newDates, fullDates: newFulls }, { merge: true });
                  
                  for (let b of selectedDateBookings) {
                      if (b.status !== 'rejected' && b.status !== 'cancelled_by_pro') {
                          await handleAction(b, 'cancelled_by_pro', true);
                      }
                  }
               }
            }
          ]
        });
      }
    } catch (e) {
      console.error(e);
      showAlert({ type: 'error', title: t("Error", "Erreur", "خطأ"), message: t("Could not update availability.", "Impossible de mettre à jour la disponibilité.", "تعذر تحديث التوفر."), buttons: [{ text: 'OK' }] });
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {AlertComponent}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
          <Text style={styles.loadingText}>{t('Loading your dashboard...', 'Chargement de votre tableau de bord...', 'جاري تحميل لوحة التحكم الخاصة بك...')}</Text>
        </View>
      ) : (
        <>
          {/* Header */}
          <View style={[styles.header, { backgroundColor: colors.card }]}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <ChevronLeft size={28} color="#1e293b" />
            </TouchableOpacity>
            <View style={{ flex: 1 }}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Dashboard', 'Tableau de bord', 'لوحة القيادة')}</Text>
              <Text style={[styles.headerGreeting, { color: colors.textSecondary }]}>{t('Welcome back', 'Bon retour', 'أهلاً بعودتك')}, {userName.split(' ')[0]}! 👋</Text>
            </View>
            <TouchableOpacity style={styles.headerNotifBtn} onPress={() => setNotifModalVisible(true)}>
              <Bell size={24} color="#2563eb" />
              {notifications.length > 0 && <View style={styles.headerNotifBadge} />}
            </TouchableOpacity>
          </View>

          <Animated.ScrollView
        style={{ opacity: fadeAnim }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#3b82f6']} />
        }
      >

        {/* ═══════ QUICK STATS ═══════ */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statsRow}
        >
          <View style={[styles.statCard, { backgroundColor: '#eff6ff' }]}>
            <View style={[styles.statIcon, { backgroundColor: '#3b82f6' }]}>
              <Calendar size={20} color="#fff" />
            </View>
            <Text style={styles.statValue}>{todayBookings.length}</Text>
            <Text style={styles.statLabel}>{t('Today', "Aujourd'hui", 'اليوم')}</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#f0fdf4' }]}>
            <View style={[styles.statIcon, { backgroundColor: '#22c55e' }]}>
              <DollarSign size={20} color="#fff" />
            </View>
            <Text style={styles.statValue}>{totalEarned} DT</Text>
            <Text style={styles.statLabel}>{t('Total Earned', 'Total gagné', 'إجمالي الأرباح')}</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#fef3c7' }]}>
            <View style={[styles.statIcon, { backgroundColor: '#f59e0b' }]}>
              <Star size={20} color="#fff" />
            </View>
            <Text style={styles.statValue}>{acceptanceRate}%</Text>
            <Text style={styles.statLabel}>{t('Accept Rate', "Taux d'acceptation", 'معدل القبول')}</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#fdf2f8' }]}>
            <View style={[styles.statIcon, { backgroundColor: '#ec4899' }]}>
              <Briefcase size={20} color="#fff" />
            </View>
            <Text style={styles.statValue}>{myServices.length}</Text>
            <Text style={styles.statLabel}>{t('Services', 'Services', 'الخدمات')}</Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: '#f5f3ff' }]}>
            <View style={[styles.statIcon, { backgroundColor: '#8b5cf6' }]}>
              <Users size={20} color="#fff" />
            </View>
            <Text style={styles.statValue}>{bookings.length}</Text>
            <Text style={styles.statLabel}>{t('All Bookings', 'Toutes les réserv.', 'كل الحجوزات')}</Text>
          </View>
        </ScrollView>

        {/* ═══════ EARNINGS OVERVIEW ═══════ */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>💰 {t('Earnings Overview', 'Aperçu des gains', 'نظرة عامة على الأرباح')}</Text>
          <View style={styles.earningsCard}>
            {/* Period Tabs */}
            <View style={styles.periodTabs}>
              {['daily', 'weekly', 'monthly'].map((p) => (
                <TouchableOpacity
                  key={p}
                  style={[styles.periodTab, earningsPeriod === p && styles.periodTabActive]}
                  onPress={() => setEarningsPeriod(p)}
                >
                  <Text style={[styles.periodTabText, earningsPeriod === p && styles.periodTabTextActive]}>
                    {p === 'daily' ? t('Daily', 'Quotidien', 'يومي') : p === 'weekly' ? t('Weekly', 'Hebdomadaire', 'أسبوعي') : t('Monthly', 'Mensuel', 'شهري')}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Amount */}
            <View style={styles.earningsAmountRow}>
              <Text style={styles.earningsAmount}>{currentEarnings.amount} DT</Text>
              <View style={[
                styles.changeBadge,
                { backgroundColor: earningsChange >= 0 ? '#dcfce7' : '#fef2f2' }
              ]}>
                {earningsChange >= 0 ? (
                  <TrendingUp size={14} color="#16a34a" />
                ) : (
                  <TrendingDown size={14} color="#dc2626" />
                )}
                <Text style={[
                  styles.changeText,
                  { color: earningsChange >= 0 ? '#16a34a' : '#dc2626' }
                ]}>
                  {earningsChange >= 0 ? '+' : ''}{earningsChange}%
                </Text>
              </View>
            </View>
            <Text style={styles.earningsSubtext}>
              {t('vs previous ', 'vs ', 'مقارنة بـ ')}{earningsPeriod === 'daily' ? t('day', 'jour', 'اليوم السابق') : earningsPeriod === 'weekly' ? t('week', 'semaine', 'الأسبوع السابق') : t('month', 'mois', 'الشهر السابق')}
            </Text>

            {/* Progress Bar */}
            <View style={styles.progressBarBg}>
              <View style={[
                styles.progressBarFill,
                {
                  width: `${Math.min(100, currentEarnings.prev > 0
                    ? (currentEarnings.amount / currentEarnings.prev) * 100
                    : currentEarnings.amount > 0 ? 100 : 0
                  )}%`,
                  backgroundColor: earningsChange >= 0 ? '#22c55e' : '#f59e0b',
                }
              ]} />
            </View>
          </View>
        </View>

        {/* ═══════ TODAY'S BOOKINGS ═══════ */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>📋 {t("Today's Reservations", "Réservations du jour", "حجوزات اليوم")}</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{todayBookings.length}</Text>
            </View>
          </View>

          {todayBookings.length === 0 ? (
            <View style={styles.emptyState}>
              <AlertCircle size={48} color="#cbd5e1" />
              <Text style={styles.emptyTitle}>{t('No bookings today', "Aucune réservation aujourd'hui", 'لا توجد حجوزات اليوم')}</Text>
              <Text style={styles.emptySubtext}>{t('Enjoy your free time! Check back later for new requests.', 'Profitez de votre temps libre! Revenez plus tard pour de nouvelles demandes.', 'استمتع بوقتك! عد لاحقًا للطلبات الجديدة.')}</Text>
            </View>
          ) : (
            todayBookings.map((booking) => {
              const status = getStatusStyle(booking.status);
              return (
                <View key={booking.id} style={styles.bookingCard}>
                  <View style={styles.bookingHeader}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.bookingClient}>{booking.userName || t('Client', 'Client', 'العميل')}</Text>
                      <Text style={styles.bookingService}>{booking.proName || t('Service', 'Service', 'الخدمة')}</Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
                      <Text style={[styles.statusText, { color: status.text }]}>{status.label}</Text>
                    </View>
                  </View>

                  <View style={styles.bookingDetails}>
                    <View style={styles.bookingDetail}>
                      <Clock size={14} color="#64748b" />
                      <Text style={styles.bookingDetailText}>{booking.slot || t('TBD', 'À déterminer', 'يُحدد لاحقًا')}</Text>
                    </View>
                    <View style={styles.bookingDetail}>
                      <DollarSign size={14} color="#64748b" />
                      <Text style={styles.bookingDetailText}>{booking.price} DT</Text>
                    </View>
                  </View>

                  {booking.description ? (
                    <Text style={styles.bookingDesc} numberOfLines={2}>{booking.description}</Text>
                  ) : null}

                  {booking.lat ? (
                    <TouchableOpacity 
                      style={styles.mapBtn} 
                      onPress={() => navigation.navigate('Map', { booking })}
                    >
                      <MapPin size={18} color="#3b82f6" />
                      <Text style={styles.mapBtnText}>{t('View on Map', 'Voir sur la carte', 'عرض على الخريطة')}</Text>
                    </TouchableOpacity>
                  ) : null}

                  {booking.status === 'pending' && (
                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.acceptBtn]}
                        onPress={() => handleAction(booking, 'accepted')}
                      >
                        <CheckCircle2 size={18} color="#fff" />
                        <Text style={styles.actionBtnText}>{t('Accept', 'Accepter', 'قبول')}</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.actionBtn, styles.rejectBtn]}
                        onPress={() => handleAction(booking, 'rejected')}
                      >
                        <XCircle size={18} color="#fff" />
                        <Text style={styles.actionBtnText}>{t('Reject', 'Refuser', 'رفض')}</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {booking.status === 'accepted' && (
                    <View style={[styles.actionRow, { marginTop: 10 }]}>
                      <TouchableOpacity
                        style={[styles.actionBtn, { backgroundColor: '#fee2e2', borderColor: '#ef4444', borderWidth: 1 }]}
                        onPress={() => showAlert({
                           type: 'warning',
                           title: t('Cancel Booking', 'Annuler la réservation', 'إلغاء الحجز'),
                           message: t('Are you sure you want to cancel this booking and notify the client?', 'Êtes-vous sûr de vouloir annuler cette réservation et de prévenir le client?', 'هل أنت متأكد أنك تريد إلغاء هذا الحجز وإبلاغ العميل؟'),
                           buttons: [
                              { text: t('No', 'Non', 'لا'), style: 'cancel' },
                              { text: t('Yes, Cancel', 'Oui, annuler', 'نعم، إلغاء'), style: 'destructive', onPress: () => handleAction(booking, 'cancelled_by_pro', true) }
                           ]
                        })}
                      >
                        <AlertCircle size={18} color="#ef4444" />
                        <Text style={[styles.actionBtnText, { color: '#ef4444' }]}>{t('Cancel Accepted Booking', 'Annuler la réservation', 'إلغاء الحجز المقبول')}</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  
                  <TouchableOpacity style={styles.viewBtn} onPress={() => {
                        setSelectedBookingDetails(booking);
                        setDetailsModalVisible(true);
                  }}>
                      <Text style={styles.viewBtnText}>{t('View Details / Picture', 'Voir les détails / image', 'عرض التفاصيل / الصورة')}</Text>
                  </TouchableOpacity>
                </View>
              );
            })
          )}
        </View>

        {/* ═══════ CALENDAR DATE PICKER ═══════ */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📅 {t('Browse by Date', 'Parcourir par Date', 'تصفح حسب التاريخ')}</Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.calendarRow}
          >
            {calendarDates.map((item) => (
              <TouchableOpacity
                key={item.id}
                onPress={() => setSelectedDate(item.id)}
                style={[
                  styles.calendarDay,
                  selectedDate === item.id && styles.calendarDaySelected,
                  item.isToday && selectedDate !== item.id && styles.calendarDayToday,
                ]}
              >
                <Text style={[
                  styles.calendarDayName,
                  selectedDate === item.id && styles.calendarDayTextActive
                ]}>{item.dayName}</Text>
                <Text style={[
                  styles.calendarDayNumber,
                  selectedDate === item.id && styles.calendarDayTextActive
                ]}>{item.dayNumber}</Text>
                <Text style={[
                  styles.calendarMonth,
                  selectedDate === item.id && styles.calendarDayTextActive
                ]}>{item.month}</Text>
                {item.isToday && (
                  <View style={[
                    styles.todayDot,
                    selectedDate === item.id && { backgroundColor: '#fff' }
                  ]} />
                )}
                {unavailableDates.includes(item.id) && (
                  <View style={{marginTop: 4, backgroundColor: selectedDate === item.id ? '#fff' : '#ef4444', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6}}>
                    <Text style={{fontSize: 9, color: selectedDate === item.id ? '#ef4444' : '#fff', fontWeight: 'bold'}}>OFF</Text>
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Selected Date Bookings */}
          <View style={styles.selectedDateHeader}>
            <View>
              <Text style={styles.selectedDateTitle}>
                {selectedDate === todayStr ? t("Today's", "Aujourd'hui", "اليوم") : selectedDate} {t("Bookings", "Réservations", "الحجوزات")}
              </Text>
              <Text style={styles.selectedDateCount}>
                {selectedDateBookings.length} {t("booking", "réservation", "حجز")}{selectedDateBookings.length !== 1 ? 's' : ''}
              </Text>
            </View>
            <View style={{flexDirection: 'row'}}>
                <TouchableOpacity 
                  style={{
                    backgroundColor: unavailableDates.includes(selectedDate) ? '#ef4444' : '#f1f5f9',
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 10,
                    borderWidth: 1,
                    borderColor: unavailableDates.includes(selectedDate) ? '#dc2626' : '#cbd5e1',
                    marginRight: 5
                  }}
                  onPress={() => toggleDayOffState(false)}
                >
                  <Text style={{ color: unavailableDates.includes(selectedDate) ? '#fff' : '#475569', fontSize: 11, fontWeight: '600' }}>
                    {unavailableDates.includes(selectedDate) ? t('Available', 'Disponible', 'متاح') : t('Day Off', 'Jour de congé', 'يوم عطلة')}
                  </Text>
                </TouchableOpacity>

                {!unavailableDates.includes(selectedDate) && (
                  <TouchableOpacity 
                    style={{
                      backgroundColor: '#fef3c7', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: '#f59e0b'
                    }}
                    onPress={() => toggleDayOffState(true)}
                  >
                    <Text style={{ color: '#d97706', fontSize: 11, fontWeight: '600' }}>{t('Full', 'Complet', 'ممتلئ')}</Text>
                  </TouchableOpacity>
                )}
            </View>
          </View>

          {selectedDateBookings.length === 0 ? (
            <View style={styles.emptyStateSmall}>
              <Calendar size={32} color="#cbd5e1" />
              <Text style={styles.emptySmallText}>{t('No bookings for this date', 'Aucune réservation pour cette date', 'لا توجد حجوزات في هذا التاريخ')}</Text>
            </View>
          ) : (
            selectedDateBookings.map((booking) => {
              const status = getStatusStyle(booking.status);
              return (
                <View key={booking.id} style={styles.bookingCardCompact}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bookingClient}>{booking.userName || t('Client', 'Client', 'العميل')}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 4 }}>
                      <Clock size={12} color="#94a3b8" />
                      <Text style={[styles.bookingDetailText, { marginLeft: 4 }]}>{booking.slot}</Text>
                      <Text style={[styles.bookingDetailText, { marginLeft: 12 }]}>{booking.price} DT</Text>
                    </View>
                  </View>
                  <View style={[styles.statusBadge, { backgroundColor: status.bg }]}>
                    <Text style={[styles.statusText, { color: status.text }]}>{status.label}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        {/* ═══════ SERVICES SUMMARY ═══════ */}
        <View style={[styles.section, { marginBottom: 40 }]}>
          <Text style={styles.sectionTitle}>🛠️ {t('Your Services', 'Vos services', 'خدماتك')}</Text>
          {myServices.length === 0 ? (
            <View style={styles.emptyStateSmall}>
              <Briefcase size={32} color="#cbd5e1" />
              <Text style={styles.emptySmallText}>{t('No services yet. Add one from your Profile!', 'Aucun service pour le moment. Ajoutez-en un depuis votre profil !', 'لا توجد خدمات بعد. أضف واحدة من ملفك الشخصي!')}</Text>
            </View>
          ) : (
            myServices.map((svc) => {
              const svcBookings = bookings.filter(b => b.proId === svc.id);
              const svcEarned = svcBookings
                .filter(b => b.status === 'accepted')
                .reduce((s, b) => s + (parseFloat(b.price) || 0), 0);
              return (
                <View key={svc.id} style={styles.serviceRow}>
                  <View style={[styles.serviceDot, {
                    backgroundColor:
                      svc.category === 'Plumbing' ? '#3b82f6' :
                      svc.category === 'Electrical' ? '#f59e0b' :
                      svc.category === 'Cleaning' ? '#22c55e' :
                      svc.category === 'Gardening' ? '#10b981' :
                      svc.category === 'IT Support' ? '#8b5cf6' :
                      '#64748b'
                  }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.serviceName}>{svc.job || svc.name}</Text>
                    <Text style={styles.serviceCategory}>{svc.category} · {svc.price} DT/h</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.serviceBookingCount}>{svcBookings.length} {t('bookings', 'réservations', 'حجوزات')}</Text>
                    <Text style={styles.serviceEarned}>{svcEarned} {t('DT earned', 'DT gagnés', 'دينار مكتسب')}</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        <View style={{ height: 110 }} />

      </Animated.ScrollView>

      <BottomTabs navigation={navigation} activeTab="Manage" unreadCount={totalUnread} />

      <NotificationModal 
        visible={notifModalVisible} 
        onClose={() => setNotifModalVisible(false)} 
        notifications={notifications} 
        onAction={handleNotificationAction}
      />

      <Modal visible={detailsModalVisible} animationType="slide">
         <SafeAreaView style={{flex: 1, backgroundColor: '#f8fafc'}}>
            <View style={styles.header}>
               <TouchableOpacity onPress={() => setDetailsModalVisible(false)}>
                  <ChevronLeft size={28} color="#1e293b" />
               </TouchableOpacity>
               <Text style={styles.headerTitle}>{t('Booking Details', 'Détails de la réservation', 'تفاصيل الحجز')}</Text>
               <View style={{width: 28}} />
            </View>
            <ScrollView contentContainerStyle={{padding: 20}}>
                {selectedBookingDetails?.imageUri && (
                   <Image source={{uri: selectedBookingDetails.imageUri}} style={{width: '100%', height: 250, borderRadius: 15, marginBottom: 20}} />
                )}
                <View style={styles.inputCard}>
                    <Text style={{fontWeight: 'bold', fontSize: 16, marginBottom: 10, color: '#1e293b'}}>{t('Mission Description', 'Description de la mission', 'وصف المهمة')}</Text>
                    <Text style={{color: '#475569', fontSize: 15, lineHeight: 22}}>
                        {selectedBookingDetails?.description || t('No description provided.', 'Aucune description fournie.', 'لم يتم تقديم وصف.')}
                    </Text>
                </View>
                <View style={styles.inputCard}>
                    <Text style={{fontWeight: 'bold', fontSize: 16, marginBottom: 10, color: '#1e293b'}}>{t('Location Details', "Détails de l'emplacement", 'تفاصيل الموقع')}</Text>
                    {selectedBookingDetails?.lat ? (
                       <Text style={{color: '#475569', fontSize: 15}}>{t('Provided', 'Fourni', 'مُقدم')} (Lat: {selectedBookingDetails.lat}, Lng: {selectedBookingDetails.lng})</Text>
                    ) : (
                       <Text style={{color: '#475569', fontSize: 15}}>{t('No coordinate location provided (Skipped).', 'Aucune coordonnée fournie (Ignoré).', 'لم يتم توفير موقع الإحداثيات (تم التخطي).')}</Text>
                    )}
                </View>
            </ScrollView>
         </SafeAreaView>
      </Modal>
        </>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#64748b', fontSize: 15 },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    elevation: 2,
  },
  headerNotifBtn: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: '#eff6ff',
    position: 'relative',
  },
  headerNotifBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#ef4444',
    borderWidth: 2,
    borderColor: '#fff',
  },
  backBtn: { padding: 4, marginRight: 8 },
  headerTitle: { fontSize: 22, fontWeight: '900', color: '#1e293b' },
  headerGreeting: { fontSize: 13, color: '#64748b', marginTop: 2 },

  // Quick Stats
  statsRow: { paddingHorizontal: 16, paddingVertical: 20, gap: 12 },
  statCard: {
    width: 130,
    padding: 16,
    borderRadius: 20,
    alignItems: 'center',
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  statValue: { fontSize: 22, fontWeight: '900', color: '#1e293b' },
  statLabel: { fontSize: 12, color: '#64748b', marginTop: 4, fontWeight: '600' },

  // Section
  section: { paddingHorizontal: 20, marginTop: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: '#1e293b', marginBottom: 14 },
  countBadge: {
    backgroundColor: '#3b82f6',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
    marginLeft: 10,
    marginBottom: 14,
  },
  countBadgeText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  // Earnings Card
  earningsCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    marginBottom: 20,
  },
  periodTabs: {
    flexDirection: 'row',
    backgroundColor: '#f1f5f9',
    borderRadius: 12,
    padding: 4,
    marginBottom: 18,
  },
  periodTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: 10,
  },
  periodTabActive: { backgroundColor: '#3b82f6' },
  periodTabText: { fontSize: 13, fontWeight: '700', color: '#64748b' },
  periodTabTextActive: { color: '#fff' },
  earningsAmountRow: { flexDirection: 'row', alignItems: 'center' },
  earningsAmount: { fontSize: 36, fontWeight: '900', color: '#1e293b' },
  changeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    marginLeft: 12,
  },
  changeText: { fontSize: 13, fontWeight: '700', marginLeft: 4 },
  earningsSubtext: { fontSize: 13, color: '#94a3b8', marginTop: 4 },
  progressBarBg: {
    height: 8,
    backgroundColor: '#f1f5f9',
    borderRadius: 4,
    marginTop: 16,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: 8,
    borderRadius: 4,
  },

  // Booking Cards
  bookingCard: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  bookingHeader: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  bookingClient: { fontSize: 16, fontWeight: '700', color: '#1e293b' },
  bookingService: { fontSize: 13, color: '#64748b', marginTop: 2 },
  bookingDetails: { flexDirection: 'row', gap: 16, marginBottom: 6 },
  bookingDetail: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  bookingDetailText: { fontSize: 13, color: '#64748b', fontWeight: '600' },
  bookingDesc: { fontSize: 13, color: '#94a3b8', marginTop: 6, lineHeight: 18 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  statusText: { fontSize: 12, fontWeight: '700' },
  mapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#dbeafe',
    gap: 8,
  },
  mapBtnText: {
    color: '#3b82f6',
    fontSize: 14,
    fontWeight: '700',
  },

  // Action Buttons
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
  },
  acceptBtn: { backgroundColor: '#22c55e' },
  rejectBtn: { backgroundColor: '#ef4444' },
  actionBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },

  // Calendar
  calendarRow: { paddingVertical: 10, gap: 8 },
  calendarDay: {
    width: 64,
    height: 90,
    backgroundColor: '#fff',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 1,
    borderWidth: 1.5,
    borderColor: '#f1f5f9',
  },
  calendarDaySelected: {
    backgroundColor: '#3b82f6',
    borderColor: '#3b82f6',
    elevation: 4,
  },
  calendarDayToday: {
    borderColor: '#3b82f6',
    borderWidth: 2,
  },
  calendarDayName: { fontSize: 11, color: '#94a3b8', fontWeight: '600' },
  calendarDayNumber: { fontSize: 20, fontWeight: '800', color: '#1e293b', marginVertical: 2 },
  calendarMonth: { fontSize: 10, color: '#94a3b8', fontWeight: '600' },
  calendarDayTextActive: { color: '#fff' },
  todayDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#3b82f6',
    marginTop: 3,
  },

  selectedDateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 18,
    marginBottom: 12,
  },
  selectedDateTitle: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  selectedDateCount: { fontSize: 13, color: '#64748b', fontWeight: '600' },

  bookingCardCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 14,
    borderRadius: 14,
    marginBottom: 8,
    elevation: 1,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  inputCard: { backgroundColor: '#fff', borderRadius: 18, padding: 18, minHeight: 120, marginBottom: 15, borderWidth: 1, borderColor: '#e2e8f0', elevation: 1 },

  // Empty States
  emptyState: {
    alignItems: 'center',
    paddingVertical: 35,
    backgroundColor: '#fff',
    borderRadius: 20,
    marginBottom: 10,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#64748b', marginTop: 12 },
  emptySubtext: { fontSize: 13, color: '#94a3b8', marginTop: 4, textAlign: 'center', paddingHorizontal: 30 },
  emptyStateSmall: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: '#fff',
    borderRadius: 16,
    marginBottom: 10,
  },
  emptySmallText: { fontSize: 13, color: '#94a3b8', marginTop: 8 },

  // Services Summary
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 16,
    marginBottom: 10,
    elevation: 1,
    borderWidth: 1,
    borderColor: '#f1f5f9',
  },
  serviceDot: { width: 10, height: 10, borderRadius: 5, marginRight: 14 },
  serviceName: { fontSize: 15, fontWeight: '700', color: '#1e293b' },
  serviceCategory: { fontSize: 12, color: '#64748b', marginTop: 2 },
  serviceBookingCount: { fontSize: 13, fontWeight: '700', color: '#3b82f6' },
  serviceEarned: { fontSize: 12, color: '#22c55e', fontWeight: '600', marginTop: 2 },
  bottomTabContainer: { position: 'absolute', bottom: 0, width: '100%', paddingBottom: 25, paddingHorizontal: 20 },
  bottomTabContent: { flexDirection: 'row', backgroundColor: '#ffffff', height: 75, borderRadius: 30, alignItems: 'center', justifyContent: 'space-around', elevation: 20, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  tabItem: { alignItems: 'center', justifyContent: 'center', width: '33%' },
  tabLabel: { fontSize: 11, fontWeight: '700', marginTop: 4, color: '#94a3b8' },
  doneBtn: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    backgroundColor: '#10b981', 
    paddingVertical: 10, 
    paddingHorizontal: 15, 
    borderRadius: 12, 
    marginTop: 15,
    justifyContent: 'center'
  },
  doneBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  completedTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdf4',
    padding: 10,
    borderRadius: 12,
    marginTop: 15,
    justifyContent: 'center'
  },
  completedTagText: { color: '#15803d', fontWeight: 'bold', fontSize: 14, marginLeft: 6 }
});

export default ManageServiceScreen;
