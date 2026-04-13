import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, CreditCard, ShieldCheck, CheckCircle2 } from 'lucide-react-native';

const PaymentScreen = ({ route, navigation }) => {
  const { pro } = route.params;
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const handlePay = () => {
    setLoading(true);
    // Simulate API call
    setTimeout(() => {
      setLoading(false);
      setSuccess(true);
    }, 2500);
  };

  if (success) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.successContent}>
          <View style={styles.successIconCircle}>
            <CheckCircle2 size={80} color="#22c55e" />
          </View>
          <Text style={styles.successTitle}>Payment Successful!</Text>
          <Text style={styles.successText}>
            Your payment for {pro.name}'s service has been processed successfully.
          </Text>
          <TouchableOpacity 
            style={styles.homeButton} 
            onPress={() => navigation.navigate('Home')}
          >
            <Text style={styles.homeButtonText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <ChevronLeft size={24} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Checkout</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.summaryCard}>
          <Text style={styles.cardTitle}>Service Summary</Text>
          <View style={styles.proRow}>
            <Image source={{ uri: pro.image }} style={styles.proImage} />
            <View>
              <Text style={styles.proName}>{pro.name}</Text>
              <Text style={styles.proJob}>{pro.job}</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Service Price</Text>
            <Text style={styles.priceValue}>{pro.price} DT</Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Platform Fee</Text>
            <Text style={styles.priceValue}>2.50 DT</Text>
          </View>
          <View style={styles.priceDivider} />
          <View style={styles.priceRow}>
            <Text style={styles.totalLabel}>Total Payable</Text>
            <Text style={styles.totalValue}>{(parseFloat(pro.price) + 2.5).toFixed(2)} DT</Text>
          </View>
        </View>

        <View style={styles.paymentMethod}>
          <Text style={styles.cardTitle}>Payment Method</Text>
          <View style={styles.cardRow}>
            <CreditCard size={24} color="#2563eb" />
            <Text style={styles.cardNumber}>•••• •••• •••• 4242</Text>
            <TouchableOpacity><Text style={styles.changeBtn}>Change</Text></TouchableOpacity>
          </View>
        </View>

        <View style={styles.securityNote}>
          <ShieldCheck size={18} color="#22c55e" />
          <Text style={styles.securityText}>Secure SSL encrypted payment</Text>
        </View>

        <TouchableOpacity 
          style={styles.payButton} 
          onPress={handlePay}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.payButtonText}>Pay Now</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 20, backgroundColor: '#fff' },
  backButton: { padding: 5, marginRight: 15 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  content: { padding: 20 },
  summaryCard: { backgroundColor: '#fff', padding: 20, borderRadius: 25, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginBottom: 15 },
  proRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  proImage: { width: 50, height: 50, borderRadius: 25, marginRight: 15 },
  proName: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  proJob: { fontSize: 14, color: '#94a3b8' },
  divider: { height: 1, backgroundColor: '#f1f5f9', marginVertical: 15 },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  priceLabel: { fontSize: 14, color: '#64748b' },
  priceValue: { fontSize: 14, fontWeight: '600', color: '#1e293b' },
  totalLabel: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  totalValue: { fontSize: 18, fontWeight: 'bold', color: '#2563eb' },
  paymentMethod: { backgroundColor: '#fff', padding: 20, borderRadius: 25, elevation: 2, marginTop: 20 },
  cardRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f8fafc', padding: 15, borderRadius: 15 },
  cardNumber: { flex: 1, marginLeft: 15, fontSize: 15, color: '#1e293b', fontWeight: '500' },
  changeBtn: { color: '#2563eb', fontWeight: 'bold', fontSize: 14 },
  securityNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginTop: 30 },
  securityText: { marginLeft: 8, color: '#22c55e', fontSize: 13, fontWeight: '600' },
  payButton: { backgroundColor: '#2563eb', padding: 18, borderRadius: 20, alignItems: 'center', marginTop: 20, elevation: 4 },
  payButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  successContent: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  successIconCircle: { width: 150, height: 150, borderRadius: 75, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center', marginBottom: 30 },
  successTitle: { fontSize: 26, fontWeight: 'bold', color: '#1e293b', marginBottom: 15 },
  successText: { fontSize: 16, color: '#64748b', textAlign: 'center', lineHeight: 24, marginBottom: 40 },
  homeButton: { backgroundColor: '#1e293b', paddingHorizontal: 40, paddingVertical: 18, borderRadius: 20 },
  homeButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});

export default PaymentScreen;
