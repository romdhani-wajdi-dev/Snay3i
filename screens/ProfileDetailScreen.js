import React from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity } from 'react-native';
import { ChevronLeft, Star, ShieldCheck } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
const ProfileDetailScreen = ({ route, navigation }) => {
  const { pro } = route.params;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 20 }}>
        <ChevronLeft size={28} color="#000" />
      </TouchableOpacity>

      <View style={{ alignItems: 'center', padding: 20 }}>
        <Image source={{ uri: pro.image }} style={styles.largeAvatar} />
        <Text style={styles.name}>{pro.name}</Text>
        <Text style={styles.job}>{pro.job}</Text>
        <View style={styles.ratingRow}>
          <Star size={18} color="#D97706" fill="#D97706" />
          <Text style={{ marginLeft: 5, fontWeight: 'bold' }}>{pro.rating}</Text>
        </View>
      </View>

      <View style={styles.footer}>
        <Text style={styles.price}>{pro.price}€/h</Text>
        <TouchableOpacity style={styles.bookBtn} onPress={() => navigation.navigate('Booking')}>
          <Text style={styles.bookText}>Book Now</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  largeAvatar: { width: 130, height: 130, borderRadius: 65 },
  name: { fontSize: 26, fontWeight: 'bold', marginTop: 15 },
  job: { fontSize: 16, color: '#94a3b8' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  footer: { position: 'absolute', bottom: 0, width: '100%', padding: 25, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderColor: '#f1f5f9' },
  price: { fontSize: 22, fontWeight: 'bold', color: '#2563eb' },
  bookBtn: { backgroundColor: '#2563eb', paddingHorizontal: 40, paddingVertical: 15, borderRadius: 20 },
  bookText: { color: '#fff', fontWeight: 'bold' }
});

export default ProfileDetailScreen;