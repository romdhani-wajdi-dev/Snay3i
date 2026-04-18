import React, { useState, useEffect, useContext } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, StatusBar, Modal, Image,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronDown, CheckCircle2, XCircle, Clock, AlertTriangle, PhoneOff, Ban, HelpCircle, Upload } from 'lucide-react-native';
import { auth, db } from '../src/config/firebase';
import { collection, addDoc, query, where, onSnapshot, doc } from 'firebase/firestore';
import { useCustomAlert } from '../src/components/CustomAlert';
import { AppContext } from '../src/context/AppContext';

const REFUND_REASONS = [
  {
    id: 'no_response',
    icon: PhoneOff,
    label_en: 'Client doesn\'t respond to calls/messages',
    label_fr: 'Le client ne répond pas aux appels/messages',
    label_ar: 'الزبون لا يجيب على الهاتف/الرسائل',
  },
  {
    id: 'cancelled_after_chat',
    icon: Ban,
    label_en: 'Client cancelled after opening chat',
    label_fr: 'Le client a annulé après l\'ouverture du chat',
    label_ar: 'الزبون ألغى الطلب بعد فتح المحادثة',
  },
  {
    id: 'fake_request',
    icon: HelpCircle,
    label_en: 'Fake or unclear request',
    label_fr: 'Demande fausse ou peu claire',
    label_ar: 'الطلب وهمي أو غير واضح',
  },
];

const RefundScreen = ({ navigation }) => {
  const { t, colors, language } = useContext(AppContext);
  const { showAlert, AlertComponent } = useCustomAlert();

  const [acceptedBookings, setAcceptedBookings] = useState([]);
  const [refundRequests, setRefundRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingRefunds, setLoadingRefunds] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [selectedReason, setSelectedReason] = useState(null);
  const [proofImage, setProofImage] = useState(null);

  // Listen to accepted bookings where I am the provider
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) { setLoading(false); return; }
    const q = query(
      collection(db, 'bookings'),
      where('proUserId', '==', user.uid),
      where('chatUnlocked', '==', true)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setAcceptedBookings(list);
      setLoading(false);
    });
    return unsub;
  }, []);

  // Listen to my refund requests
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) { setLoadingRefunds(false); return; }
    const q = query(
      collection(db, 'refundRequests'),
      where('userId', '==', user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setRefundRequests(list);
      setLoadingRefunds(false);
    });
    return unsub;
  }, []);

  // Filter out bookings that already have a refund request
  const refundedBookingIds = refundRequests.map(r => r.bookingId);
  const eligibleBookings = acceptedBookings.filter(b => !refundedBookingIds.includes(b.id));

  const openRefundModal = (booking) => {
    setSelectedBooking(booking);
    setSelectedReason(null);
    setProofImage(null);
    setModalVisible(true);
  };

  const handlePickProof = async () => {
    const { launchImageLibrary } = require('react-native-image-picker');
    const result = await launchImageLibrary({
      mediaType: 'photo',
      quality: 0.5,
      includeBase64: true,
      maxWidth: 800,
      maxHeight: 800,
    });
    if (!result.didCancel && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];
      if (asset.base64) {
        setProofImage(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
      }
    }
  };

  const handleSubmitRefund = async () => {
    if (!selectedReason) {
      showAlert({
        type: 'warning',
        title: t('Select Reason', 'Sélectionner un motif', 'اختر السبب'),
        message: t('Please select a reason for the refund.', 'Veuillez sélectionner un motif de remboursement.', 'يرجى اختيار سبب للاسترجاع.'),
        buttons: [{ text: 'OK' }],
      });
      return;
    }

    setSubmitting(true);
    try {
      const user = auth.currentUser;
      await addDoc(collection(db, 'refundRequests'), {
        userId: user.uid,
        userName: user.displayName || 'Provider',
        bookingId: selectedBooking.id,
        clientUserId: selectedBooking.userId,
        clientName: selectedBooking.userName || 'Client',
        reason: selectedReason.id,
        proofImage: proofImage || null,
        status: 'pending',
        createdAt: new Date().toISOString(),
        processedAt: null,
      });

      setModalVisible(false);
      showAlert({
        type: 'success',
        title: t('Refund Requested! ✅', 'Remboursement demandé! ✅', 'تم طلب الاسترجاع! ✅'),
        message: t(
          'Your refund request has been submitted. Our team will review it shortly.',
          'Votre demande de remboursement a été soumise. Notre équipe l\'examinera sous peu.',
          'تم تقديم طلب الاسترجاع. سيقوم فريقنا بمراجعته قريباً.'
        ),
        buttons: [{ text: 'OK' }],
      });
    } catch (err) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: err.message, buttons: [{ text: 'OK' }] });
    } finally {
      setSubmitting(false);
    }
  };

  const getReasonLabel = (reason) => {
    const r = REFUND_REASONS.find(x => x.id === reason.id || x.id === reason);
    if (!r) return reason;
    if (language === 'fr') return r.label_fr;
    if (language === 'ar') return r.label_ar;
    return r.label_en;
  };

  const getStatusStyle = (status) => {
    switch (status) {
      case 'approved': return { bg: '#dcfce7', text: '#15803d', icon: CheckCircle2, label: t('Approved', 'Approuvé', 'موافق عليه') };
      case 'rejected': return { bg: '#fee2e2', text: '#991b1b', icon: XCircle, label: t('Rejected', 'Refusé', 'مرفوض') };
      default: return { bg: '#fef3c7', text: '#92400e', icon: Clock, label: t('Pending', 'En attente', 'قيد الانتظار') };
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.headerBg} />
      {AlertComponent}

      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backBtn, { backgroundColor: colors.surface }]}>
          <ChevronLeft size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Refund Requests', 'Demandes de remboursement', 'طلبات الاسترجاع')}</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} removeClippedSubviews={false} keyboardShouldPersistTaps="handled">

        {/* Info Banner */}
        <View style={styles.infoBanner}>
          <AlertTriangle size={20} color="#f59e0b" />
          <Text style={styles.infoBannerText}>
            {t(
              'If a client was not serious, select the booking and request a coin refund. Our team will review and restore your coin.',
              'Si un client n\'était pas sérieux, sélectionnez la réservation et demandez un remboursement. Notre équipe examinera et restituera votre coin.',
              'إذا لم يكن الزبون جاداً، اختر الحجز واطلب استرجاع العملة. سيقوم فريقنا بالمراجعة وإعادة العملة.'
            )}
          </Text>
        </View>

        {/* Eligible Bookings */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          {t('Eligible Bookings', 'Réservations éligibles', 'الحجوزات المؤهلة')}
        </Text>

        {loading ? (
          <ActivityIndicator color="#3b82f6" style={{ marginTop: 20 }} />
        ) : eligibleBookings.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: colors.surface }]}>
            <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
              {t('No eligible bookings for refund.', 'Aucune réservation éligible au remboursement.', 'لا توجد حجوزات مؤهلة للاسترجاع.')}
            </Text>
          </View>
        ) : (
          eligibleBookings.map(booking => (
            <TouchableOpacity
              key={booking.id}
              style={[styles.bookingCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              onPress={() => openRefundModal(booking)}
            >
              <View style={styles.bookingInfo}>
                <Text style={[styles.bookingClient, { color: colors.text }]}>👤 {booking.userName || 'Client'}</Text>
                <Text style={[styles.bookingMeta, { color: colors.textMuted }]}>{booking.date} • {booking.slot}</Text>
                <Text style={[styles.bookingDesc, { color: colors.textSecondary }]} numberOfLines={1}>{booking.description || 'No description'}</Text>
              </View>
              <View style={styles.refundArrow}>
                <Text style={styles.refundArrowText}>{t('Request', 'Demander', 'طلب')}</Text>
                <ChevronDown size={16} color="#f59e0b" style={{ transform: [{ rotate: '-90deg' }] }} />
              </View>
            </TouchableOpacity>
          ))
        )}

        {/* Refund History */}
        <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 30 }]}>
          {t('Refund History', 'Historique des remboursements', 'سجل الاسترجاع')}
        </Text>

        {loadingRefunds ? (
          <ActivityIndicator color="#f59e0b" style={{ marginTop: 20 }} />
        ) : refundRequests.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: colors.surface }]}>
            <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
              {t('No refund requests yet.', 'Aucune demande de remboursement.', 'لا توجد طلبات استرجاع بعد.')}
            </Text>
          </View>
        ) : (
          refundRequests.map(req => {
            const s = getStatusStyle(req.status);
            const StatusIcon = s.icon;
            return (
              <View key={req.id} style={[styles.historyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.historyLeft}>
                  <Text style={[styles.historyClient, { color: colors.text }]}>👤 {req.clientName || 'Client'}</Text>
                  <Text style={[styles.historyReason, { color: colors.textMuted }]}>{getReasonLabel(req.reason)}</Text>
                  <Text style={[styles.historyDate, { color: colors.textMuted }]}>{new Date(req.createdAt).toLocaleDateString()}</Text>
                </View>
                <View style={[styles.historyBadge, { backgroundColor: s.bg }]}>
                  <StatusIcon size={14} color={s.text} />
                  <Text style={[styles.historyBadgeText, { color: s.text }]}>{s.label}</Text>
                </View>
              </View>
            );
          })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Refund Reason Modal */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.border }]} />
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {t('Select Refund Reason', 'Sélectionner le motif', 'اختر سبب الاسترجاع')}
            </Text>
            {selectedBooking && (
              <Text style={[styles.modalSub, { color: colors.textMuted }]}>
                {t('Booking with', 'Réservation avec', 'حجز مع')}: {selectedBooking.userName} • {selectedBooking.date}
              </Text>
            )}

            <View style={styles.reasonList}>
              {REFUND_REASONS.map(reason => {
                const ReasonIcon = reason.icon;
                const isSelected = selectedReason?.id === reason.id;
                const label = language === 'fr' ? reason.label_fr : language === 'ar' ? reason.label_ar : reason.label_en;
                return (
                  <TouchableOpacity
                    key={reason.id}
                    style={[
                      styles.reasonCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                      isSelected && styles.reasonCardActive
                    ]}
                    onPress={() => setSelectedReason(reason)}
                  >
                    <ReasonIcon size={22} color={isSelected ? '#f59e0b' : colors.textMuted} />
                    <Text style={[styles.reasonText, { color: colors.text }, isSelected && { color: '#f59e0b', fontWeight: '700' }]}>
                      {label}
                    </Text>
                    {isSelected && <CheckCircle2 size={20} color="#f59e0b" />}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Proof Image Upload */}
            <Text style={[styles.sectionTitle, { color: colors.text, fontSize: 15 }]}>
              {t('Upload Chat Screenshot (Optional)', 'Capture d\'écran du chat', 'رفع لقطة المحادثة (اختياري)')}
            </Text>
            <TouchableOpacity
              style={[styles.uploadArea, { borderColor: proofImage ? '#22c55e' : colors.border, backgroundColor: proofImage ? '#f0fdf4' : colors.surface }]}
              onPress={handlePickProof}
            >
              {proofImage ? (
                <Image source={{ uri: proofImage }} style={styles.receiptPreview} />
              ) : (
                <>
                  <Upload size={24} color={colors.textMuted} />
                  <Text style={[styles.uploadText, { color: colors.textMuted }]}>
                    {t('Tap to upload image', 'Appuyez pour télécharger l\'image', 'اضغط لرفع الصورة')}
                  </Text>
                </>
              )}
            </TouchableOpacity>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={[styles.modalCancelBtn, { backgroundColor: colors.surface }]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={[styles.modalCancelText, { color: colors.textSecondary }]}>{t('Cancel', 'Annuler', 'إلغاء')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalSubmitBtn, submitting && { opacity: 0.6 }]}
                onPress={handleSubmitRefund}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.modalSubmitText}>{t('Submit Refund', 'Soumettre', 'إرسال')}</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1,
  },
  backBtn: { padding: 8, borderRadius: 12 },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  scrollContent: { padding: 20 },

  // Info Banner
  infoBanner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    backgroundColor: '#fffbeb', padding: 16, borderRadius: 16,
    borderWidth: 1, borderColor: '#fde68a', marginBottom: 25,
  },
  infoBannerText: { flex: 1, fontSize: 13, color: '#92400e', lineHeight: 20 },

  sectionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 14 },

  emptyBox: { padding: 24, borderRadius: 16, alignItems: 'center' },

  // Booking Cards
  bookingCard: {
    flexDirection: 'row', alignItems: 'center', padding: 16,
    borderRadius: 16, borderWidth: 1, marginBottom: 10, elevation: 1,
  },
  bookingInfo: { flex: 1 },
  bookingClient: { fontSize: 15, fontWeight: '700' },
  bookingMeta: { fontSize: 12, marginTop: 4 },
  bookingDesc: { fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  refundArrow: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#fffbeb', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  refundArrowText: { fontSize: 12, fontWeight: '700', color: '#f59e0b' },

  // History
  historyCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 16, borderRadius: 16, marginBottom: 10, borderWidth: 1, elevation: 1,
  },
  historyLeft: { flex: 1 },
  historyClient: { fontSize: 15, fontWeight: '700' },
  historyReason: { fontSize: 12, marginTop: 4, fontStyle: 'italic' },
  historyDate: { fontSize: 11, marginTop: 4 },
  historyBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  historyBadgeText: { fontSize: 12, fontWeight: '700' },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25 },
  dragHandle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', marginBottom: 6 },
  modalSub: { fontSize: 13, marginBottom: 20 },

  reasonList: { gap: 10, marginBottom: 25 },
  reasonCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 16, borderRadius: 16, borderWidth: 1.5,
  },
  reasonCardActive: { borderColor: '#f59e0b', backgroundColor: '#fffbeb' },
  reasonText: { flex: 1, fontSize: 14 },

  modalActions: { flexDirection: 'row', gap: 12 },
  modalCancelBtn: { flex: 1, height: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  modalCancelText: { fontWeight: 'bold' },
  modalSubmitBtn: { flex: 2, height: 52, borderRadius: 16, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f59e0b' },
  modalSubmitText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },

  // Upload Area
  uploadArea: {
    borderWidth: 2, borderStyle: 'dashed', borderRadius: 18, padding: 15,
    alignItems: 'center', justifyContent: 'center', marginBottom: 25, minHeight: 100,
  },
  uploadText: { marginTop: 8, fontSize: 13, fontWeight: '500', textAlign: 'center' },
  receiptPreview: { width: '100%', height: 120, borderRadius: 10, resizeMode: 'cover' },
});

export default RefundScreen;
