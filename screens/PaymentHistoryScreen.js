import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, TrendingUp, TrendingDown, DollarSign, Calendar, CreditCard, ArrowUpRight, ArrowDownLeft } from 'lucide-react-native';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../src/config/firebase';
import { AppContext } from '../src/context/AppContext';
import { useContext } from 'react';

const PaymentHistoryScreen = ({ navigation }) => {
  const [activeTab, setActiveTab] = useState('income'); // income | expenses
  const [income, setIncome] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const { t } = useContext(AppContext);

  useEffect(() => {
    const user = auth.currentUser;
    if (!user) return;

    // Fetch Income (as provider)
    const incomeQuery = query(
      collection(db, 'bookings'),
      where('proUserId', '==', user.uid),
      where('status', '==', 'completed')
    );

    const unsubIncome = onSnapshot(incomeQuery, (snapshot) => {
      const items = [];
      snapshot.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
      setIncome(items.sort((a, b) => new Date(b.date) - new Date(a.date)));
    });

    // Fetch Expenses (as client)
    const expenseQuery = query(
      collection(db, 'bookings'),
      where('userId', '==', user.uid),
      where('status', '==', 'completed')
    );

    const unsubExpenses = onSnapshot(expenseQuery, (snapshot) => {
      const items = [];
      snapshot.forEach(doc => items.push({ id: doc.id, ...doc.data() }));
      setExpenses(items.sort((a, b) => new Date(b.date) - new Date(a.date)));
      setLoading(false);
    });

    return () => {
      unsubIncome();
      unsubExpenses();
    };
  }, []);

  const totalIncome = income.reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0);
  const totalExpenses = expenses.reduce((sum, b) => sum + (parseFloat(b.price) || 0), 0);

  const renderTransaction = (item, type) => {
    const isIncome = type === 'income';
    return (
      <View key={item.id} style={styles.transactionCard}>
        <View style={[styles.iconContainer, { backgroundColor: isIncome ? '#f0fdf4' : '#fef2f2' }]}>
          {isIncome ? <ArrowDownLeft size={20} color="#16a34a" /> : <ArrowUpRight size={20} color="#ef4444" />}
        </View>
        <View style={styles.transactionInfo}>
          <Text style={styles.transactionTitle}>{isIncome ? item.userName : item.proName}</Text>
          <View style={styles.transactionMeta}>
            <Calendar size={12} color="#94a3b8" />
            <Text style={styles.transactionDate}>{item.date}</Text>
          </View>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[styles.transactionAmount, { color: isIncome ? '#16a34a' : '#ef4444' }]}>
            {isIncome ? '+' : '-'}{item.price} DT
          </Text>
          <Text style={styles.transactionStatus}>{t('Completed', 'Terminé', 'مكتمل')}</Text>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={28} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('Financial History', 'Historique Financier', 'التاريخ المالي')}</Text>
        <TouchableOpacity style={styles.backBtn}>
          <CreditCard size={20} color="#1e293b" />
        </TouchableOpacity>
      </View>

      {/* Summary Section */}
      <View style={styles.summaryContainer}>
        <View style={styles.summaryBox}>
          <Text style={styles.summaryLabel}>{t('Total Income', 'Revenu Total', 'إجمالي الدخل')}</Text>
          <Text style={[styles.summaryValue, { color: '#16a34a' }]}>{totalIncome.toFixed(2)} DT</Text>
          <View style={styles.summaryBadge}>
            <TrendingUp size={12} color="#16a34a" />
            <Text style={styles.summaryBadgeText}>{t('Received', 'Reçu', 'مستلم')}</Text>
          </View>
        </View>
        <View style={styles.summaryBox}>
          <Text style={styles.summaryLabel}>{t('Total Spent', 'Total Dépensé', 'إجمالي الإنفاق')}</Text>
          <Text style={[styles.summaryValue, { color: '#ef4444' }]}>{totalExpenses.toFixed(2)} DT</Text>
          <View style={[styles.summaryBadge, { backgroundColor: '#fef2f2' }]}>
            <TrendingDown size={12} color="#ef4444" />
            <Text style={[styles.summaryBadgeText, { color: '#ef4444' }]}>{t('Sent', 'Envoyé', 'مُرسل')}</Text>
          </View>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabContainer}>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'income' && styles.tabActive]}
          onPress={() => setActiveTab('income')}
        >
          <Text style={[styles.tabText, activeTab === 'income' && styles.tabTextActive]}>{t('Money Received', 'Argent Reçu', 'الأموال المستلمة')}</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={[styles.tab, activeTab === 'expenses' && styles.tabActive]}
          onPress={() => setActiveTab('expenses')}
        >
          <Text style={[styles.tabText, activeTab === 'expenses' && styles.tabTextActive]}>{t('Money Sent', 'Argent Envoyé', 'الأموال المرسلة')}</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#2563eb" style={{ marginTop: 40 }} />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          {activeTab === 'income' ? (
            income.length > 0 ? income.map(item => renderTransaction(item, 'income')) : (
              <View style={styles.emptyState}>
                <DollarSign size={40} color="#cbd5e1" />
                <Text style={styles.emptyText}>{t('No income history found.', 'Aucun historique de revenus trouvé.', 'لم يتم العثور على سجل دخل.')}</Text>
              </View>
            )
          ) : (
            expenses.length > 0 ? expenses.map(item => renderTransaction(item, 'expenses')) : (
              <View style={styles.emptyState}>
                <DollarSign size={40} color="#cbd5e1" />
                <Text style={styles.emptyText}>{t('No payment history found.', 'Aucun historique de paiement trouvé.', 'لم يتم العثور على سجل دفع.')}</Text>
              </View>
            )
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, backgroundColor: '#fff' },
  backBtn: { padding: 8, backgroundColor: '#f1f5f9', borderRadius: 12 },
  headerTitle: { fontSize: 18, fontWeight: '800', color: '#1e293b' },
  
  summaryContainer: { flexDirection: 'row', padding: 20, gap: 15 },
  summaryBox: { flex: 1, backgroundColor: '#fff', padding: 20, borderRadius: 24, elevation: 4, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  summaryLabel: { fontSize: 12, color: '#64748b', fontWeight: '600' },
  summaryValue: { fontSize: 20, fontWeight: '900', marginVertical: 8 },
  summaryBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f0fdf4', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, gap: 4 },
  summaryBadgeText: { fontSize: 10, fontWeight: 'bold', color: '#16a34a' },

  tabContainer: { flexDirection: 'row', marginHorizontal: 20, padding: 5, backgroundColor: '#e2e8f0', borderRadius: 16, marginBottom: 15 },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderRadius: 12 },
  tabActive: { backgroundColor: '#fff', elevation: 2 },
  tabText: { fontSize: 13, fontWeight: '700', color: '#64748b' },
  tabTextActive: { color: '#1e293b' },

  scrollContent: { paddingHorizontal: 20, paddingBottom: 40 },
  transactionCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 15, borderRadius: 20, marginBottom: 12, elevation: 2, shadowColor: '#000', shadowOpacity: 0.02, shadowRadius: 5 },
  iconContainer: { width: 45, height: 45, borderRadius: 15, alignItems: 'center', justifyContent: 'center', marginRight: 15 },
  transactionInfo: { flex: 1 },
  transactionTitle: { fontSize: 15, fontWeight: 'bold', color: '#1e293b' },
  transactionMeta: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  transactionDate: { fontSize: 12, color: '#94a3b8' },
  transactionAmount: { fontSize: 16, fontWeight: '900' },
  transactionStatus: { fontSize: 10, color: '#22c55e', fontWeight: '700', marginTop: 2 },

  emptyState: { alignItems: 'center', marginTop: 60 },
  emptyText: { color: '#94a3b8', fontSize: 14, marginTop: 10 }
});

export default PaymentHistoryScreen;
