import React, { useState, useEffect, useRef, useContext } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Image,
  ActivityIndicator, StatusBar, Animated, FlatList,
} from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Coins, Upload, CheckCircle2, XCircle, Clock, CreditCard } from 'lucide-react-native';
import { auth, db } from '../src/config/firebase';
import { collection, addDoc, query, where, onSnapshot, doc, orderBy } from 'firebase/firestore';
import { useCustomAlert } from '../src/components/CustomAlert';
import { AppContext } from '../src/context/AppContext';

const COIN_AMOUNTS = [5, 10, 20, 50];

const RechargeScreen = ({ navigation }) => {
  const { t, colors } = useContext(AppContext);
  const { showAlert, AlertComponent } = useCustomAlert();

  const [coins, setCoins] = useState(0);
  const [selectedAmount, setSelectedAmount] = useState(10);
  const [paymentMethod, setPaymentMethod] = useState('D17');
  const [receiptImage, setReceiptImage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [requests, setRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);

  const coinAnim = useRef(new Animated.Value(1)).current;

  // Coin pulse animation
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(coinAnim, { toValue: 1.08, duration: 800, useNativeDriver: true }),
        Animated.timing(coinAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  // Listen to user's coin balance
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    const unsub = onSnapshot(doc(db, 'users', user.uid), (snap) => {
      if (snap.exists()) {
        setCoins(snap.data().coins || 0);
      }
    });
    return unsub;
  }, []);

  // Listen to recharge requests history
  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;
    const q = query(
      collection(db, 'rechargeRequests'),
      where('userId', '==', user.uid)
    );
    const unsub = onSnapshot(q, (snap) => {
      const list = [];
      snap.forEach(d => list.push({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setRequests(list);
      setLoadingRequests(false);
    });
    return unsub;
  }, []);

  const handlePickReceipt = async () => {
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
        setReceiptImage(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
      }
    }
  };

  const handleSubmit = async () => {
    if (!receiptImage) {
      showAlert({
        type: 'warning',
        title: t('Receipt Required', 'Reçu requis', 'الإيصال مطلوب'),
        message: t('Please upload a screenshot of your transfer receipt.', 'Veuillez télécharger une capture d\'écran de votre reçu de transfert.', 'يرجى رفع لقطة شاشة لإيصال التحويل.'),
        buttons: [{ text: 'OK' }],
      });
      return;
    }

    setSubmitting(true);
    try {
      const user = auth.currentUser;
      await addDoc(collection(db, 'rechargeRequests'), {
        userId: user.uid,
        userName: user.displayName || 'User',
        amount: selectedAmount,
        paymentMethod,
        receiptImage,
        status: 'pending',
        createdAt: new Date().toISOString(),
        processedAt: null,
      });

      showAlert({
        type: 'success',
        title: t('Request Sent! 🎉', 'Demande envoyée! 🎉', 'تم إرسال الطلب! 🎉'),
        message: t(
          `Your recharge request for ${selectedAmount} coins has been submitted. It will be processed shortly.`,
          `Votre demande de recharge de ${selectedAmount} coins a été soumise. Elle sera traitée sous peu.`,
          `تم تقديم طلب الشحن الخاص بك بقيمة ${selectedAmount} عملة. سيتم معالجته قريباً.`
        ),
        buttons: [{ text: 'OK' }],
      });
      setReceiptImage(null);
    } catch (err) {
      showAlert({
        type: 'error',
        title: t('Error', 'Erreur', 'خطأ'),
        message: err.message,
        buttons: [{ text: 'OK' }],
      });
    } finally {
      setSubmitting(false);
    }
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
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Recharge Coins', 'Recharger les Coins', 'شحن العملات')}</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent} removeClippedSubviews={false} keyboardShouldPersistTaps="handled">

        {/* Coin Balance Card */}
        <View style={styles.balanceCard}>
          <View style={styles.balanceGradient}>
            <Animated.View style={{ transform: [{ scale: coinAnim }] }}>
              <Text style={styles.coinEmoji}>🪙</Text>
            </Animated.View>
            <Text style={styles.balanceLabel}>{t('Your Balance', 'Votre solde', 'رصيدك')}</Text>
            <Text style={styles.balanceValue}>{coins}</Text>
            <Text style={styles.balanceSub}>{t('Coins available', 'Coins disponibles', 'عملات متاحة')}</Text>
          </View>
        </View>

        {/* Amount Selector */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Select Amount', 'Sélectionner le montant', 'اختر المبلغ')}</Text>
        <View style={styles.amountGrid}>
          {COIN_AMOUNTS.map(amount => (
            <TouchableOpacity
              key={amount}
              style={[
                styles.amountCard,
                { backgroundColor: colors.card, borderColor: colors.border },
                selectedAmount === amount && styles.amountCardActive
              ]}
              onPress={() => setSelectedAmount(amount)}
            >
              <Text style={[styles.amountEmoji]}>🪙</Text>
              <Text style={[styles.amountValue, { color: colors.text }, selectedAmount === amount && styles.amountValueActive]}>{amount}</Text>
              <Text style={[styles.amountSub, { color: colors.textMuted }, selectedAmount === amount && styles.amountSubActive]}>{amount} TND</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Payment Method */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Payment Method', 'Mode de paiement', 'طريقة الدفع')}</Text>
        <View style={styles.methodRow}>
          <TouchableOpacity
            style={[styles.methodCard, { backgroundColor: colors.card, borderColor: colors.border }, paymentMethod === 'D17' && styles.methodCardActive]}
            onPress={() => setPaymentMethod('D17')}
          >
            <CreditCard size={24} color={paymentMethod === 'D17' ? '#f59e0b' : colors.textMuted} />
            <Text style={[styles.methodText, { color: colors.text }, paymentMethod === 'D17' && styles.methodTextActive]}>D17</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.methodCard, { backgroundColor: colors.card, borderColor: colors.border }, paymentMethod === 'Flouci' && styles.methodCardActive]}
            onPress={() => setPaymentMethod('Flouci')}
          >
            <CreditCard size={24} color={paymentMethod === 'Flouci' ? '#8b5cf6' : colors.textMuted} />
            <Text style={[styles.methodText, { color: colors.text }, paymentMethod === 'Flouci' && styles.methodTextActive]}>Flouci</Text>
          </TouchableOpacity>
        </View>

        {/* Payment Info */}
        <View style={[styles.infoBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.infoTitle, { color: colors.text }]}>
            {t('Transfer Instructions', 'Instructions de transfert', 'تعليمات التحويل')}
          </Text>
          <Text style={[styles.infoText, { color: colors.textSecondary }]}>
            {t(
              `1. Transfer ${selectedAmount} TND to the ${paymentMethod} account below\n2. Take a screenshot of the receipt\n3. Upload it here and submit`,
              `1. Transférez ${selectedAmount} TND au compte ${paymentMethod} ci-dessous\n2. Prenez une capture d'écran du reçu\n3. Téléchargez-le ici et soumettez`,
              `1. حوّل ${selectedAmount} دينار إلى حساب ${paymentMethod} أدناه\n2. خذ لقطة شاشة للإيصال\n3. ارفعها هنا وأرسلها`
            )}
          </Text>
          <View style={styles.accountBox}>
            <Text style={styles.accountLabel}>{paymentMethod} {t('Account', 'Compte', 'حساب')}:</Text>
            <Text style={styles.accountNumber}>{paymentMethod === 'D17' ? '12 345 678' : '12 345 678'}</Text>
          </View>
        </View>

        {/* Receipt Upload */}
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Upload Receipt', 'Télécharger le reçu', 'رفع الإيصال')}</Text>
        <TouchableOpacity
          style={[styles.uploadArea, { borderColor: receiptImage ? '#22c55e' : colors.border, backgroundColor: receiptImage ? '#f0fdf4' : colors.surface }]}
          onPress={handlePickReceipt}
        >
          {receiptImage ? (
            <Image source={{ uri: receiptImage }} style={styles.receiptPreview} />
          ) : (
            <>
              <Upload size={32} color={colors.textMuted} />
              <Text style={[styles.uploadText, { color: colors.textMuted }]}>
                {t('Tap to upload receipt screenshot', 'Appuyez pour télécharger la capture du reçu', 'اضغط لرفع لقطة الإيصال')}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {/* Submit */}
        <TouchableOpacity
          style={[styles.submitBtn, submitting && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitBtnText}>
              {t(`Submit Recharge (${selectedAmount} Coins)`, `Soumettre la recharge (${selectedAmount} Coins)`, `إرسال طلب الشحن (${selectedAmount} عملة)`)}
            </Text>
          )}
        </TouchableOpacity>

        {/* History */}
        <Text style={[styles.sectionTitle, { color: colors.text, marginTop: 30 }]}>{t('Recharge History', 'Historique de recharge', 'سجل الشحن')}</Text>
        {loadingRequests ? (
          <ActivityIndicator color="#f59e0b" style={{ marginTop: 20 }} />
        ) : requests.length === 0 ? (
          <View style={[styles.emptyBox, { backgroundColor: colors.surface }]}>
            <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
              {t('No recharge requests yet.', 'Aucune demande de recharge.', 'لا توجد طلبات شحن بعد.')}
            </Text>
          </View>
        ) : (
          requests.map(req => {
            const s = getStatusStyle(req.status);
            const StatusIcon = s.icon;
            return (
              <View key={req.id} style={[styles.historyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.historyLeft}>
                  <Text style={[styles.historyAmount, { color: colors.text }]}>🪙 {req.amount} Coins</Text>
                  <Text style={[styles.historyMeta, { color: colors.textMuted }]}>{req.paymentMethod} • {new Date(req.createdAt).toLocaleDateString()}</Text>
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

  // Balance Card
  balanceCard: { borderRadius: 24, overflow: 'hidden', marginBottom: 25, elevation: 6, shadowColor: '#f59e0b', shadowOpacity: 0.3, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  balanceGradient: { backgroundColor: '#f59e0b', paddingVertical: 30, paddingHorizontal: 25, alignItems: 'center' },
  coinEmoji: { fontSize: 48, marginBottom: 8 },
  balanceLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 14, fontWeight: '600', marginBottom: 4 },
  balanceValue: { color: '#fff', fontSize: 52, fontWeight: '900' },
  balanceSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 },

  // Amount Grid
  sectionTitle: { fontSize: 17, fontWeight: '800', marginBottom: 14 },
  amountGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 25 },
  amountCard: {
    flex: 1, minWidth: '45%', padding: 18, borderRadius: 18, alignItems: 'center',
    borderWidth: 1.5, elevation: 1,
  },
  amountCardActive: { backgroundColor: '#fffbeb', borderColor: '#f59e0b', elevation: 3 },
  amountEmoji: { fontSize: 24, marginBottom: 6 },
  amountValue: { fontSize: 22, fontWeight: '900' },
  amountValueActive: { color: '#f59e0b' },
  amountSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  amountSubActive: { color: '#b45309' },

  // Payment Method
  methodRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  methodCard: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, padding: 16, borderRadius: 16, borderWidth: 1.5, elevation: 1,
  },
  methodCardActive: { borderColor: '#f59e0b', backgroundColor: '#fffbeb' },
  methodText: { fontSize: 16, fontWeight: '700' },
  methodTextActive: { color: '#f59e0b' },

  // Info Box
  infoBox: { borderRadius: 16, padding: 18, marginBottom: 25, borderWidth: 1 },
  infoTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  infoText: { fontSize: 13, lineHeight: 22 },
  accountBox: { marginTop: 12, backgroundColor: '#fffbeb', padding: 12, borderRadius: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  accountLabel: { fontSize: 13, fontWeight: '600', color: '#92400e' },
  accountNumber: { fontSize: 16, fontWeight: '900', color: '#f59e0b', letterSpacing: 1 },

  // Upload
  uploadArea: {
    borderWidth: 2, borderStyle: 'dashed', borderRadius: 18, padding: 30,
    alignItems: 'center', justifyContent: 'center', marginBottom: 20, minHeight: 140,
  },
  uploadText: { marginTop: 10, fontSize: 14, fontWeight: '500', textAlign: 'center' },
  receiptPreview: { width: '100%', height: 180, borderRadius: 12 },

  // Submit
  submitBtn: { backgroundColor: '#f59e0b', height: 58, borderRadius: 18, justifyContent: 'center', alignItems: 'center', elevation: 4 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  // History
  emptyBox: { padding: 24, borderRadius: 16, alignItems: 'center' },
  historyCard: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: 16, borderRadius: 16, marginBottom: 10, borderWidth: 1, elevation: 1,
  },
  historyLeft: { flex: 1 },
  historyAmount: { fontSize: 16, fontWeight: '700' },
  historyMeta: { fontSize: 12, marginTop: 4 },
  historyBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  historyBadgeText: { fontSize: 12, fontWeight: '700' },
});

export default RechargeScreen;
