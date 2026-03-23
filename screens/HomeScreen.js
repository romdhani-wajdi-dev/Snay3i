import React, { useRef, useState, useEffect } from 'react';
import { View, Text, ScrollView, TextInput, TouchableOpacity, Image, StyleSheet, Animated, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, MapPin, Bell, Wrench, Cpu, Leaf, Sparkles, CheckCircle2, Star, X, Home, User } from 'lucide-react-native';
import { db } from '../src/config/firebase';
import { collection, onSnapshot } from 'firebase/firestore';

const AnimatedTouchable = ({ children, style, onPress }) => {
  const animatedValue = useRef(new Animated.Value(1)).current;
  const onPressIn = () => Animated.spring(animatedValue, { toValue: 0.95, useNativeDriver: true }).start();
  const onPressOut = () => Animated.spring(animatedValue, { toValue: 1, friction: 3, useNativeDriver: true }).start();
  return (
    <Animated.View style={[{ transform: [{ scale: animatedValue }] }, style]}>
      <TouchableOpacity activeOpacity={1} onPressIn={onPressIn} onPressOut={onPressOut} onPress={onPress}>{children}</TouchableOpacity>
    </Animated.View>
  );
};

const HomeScreen = ({ navigation }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [pros, setPros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    // Real-time listener for all professionals
    const unsubscribe = onSnapshot(collection(db, 'professionals'), (querySnapshot) => {
      const fetchedPros = [];
      querySnapshot.forEach((doc) => {
        fetchedPros.push({ id: doc.id, ...doc.data() });
      });
      setPros(fetchedPros);
      setLoading(false);
      setRefreshing(false); // Also stop refreshing spinner if it was active
    }, (error) => {
      console.error("Firestore Realtime Error: ", error);
      setPros([]); // If there's an error, empty the list rather than fake data
      setLoading(false);
      setRefreshing(false);
    });

    return unsubscribe;
  }, []);

  const onRefresh = () => {
    // We don't strictly need a heavy manual fetch since onSnapshot does it automatically,
    // but we can simulate a manual refresh spin for UI feedback
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1000);
  };

  const filteredPros = pros.filter(pro => 
    (pro.category && pro.category.toLowerCase().includes(searchQuery.toLowerCase())) || 
    (pro.job && pro.job.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  return (
    <View style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <View style={styles.circleDecorator1} />
      <View style={styles.circleDecorator2} />
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.iconButton}><MapPin size={22} color="#2563eb" /></TouchableOpacity>
          <Text style={styles.headerTitle}>LocalServices</Text>
          <TouchableOpacity style={styles.iconButton}><Bell size={22} color="#2563eb" /><View style={styles.notifBadge} /></TouchableOpacity>
        </View>

        <ScrollView 
          showsVerticalScrollIndicator={false} 
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >
          <View style={styles.searchBar}>
            <Search size={20} color="#94a3b8" />
            <TextInput placeholder="Search for a service..." style={styles.searchInput} value={searchQuery} onChangeText={setSearchQuery} />
            {searchQuery !== '' && <TouchableOpacity onPress={() => setSearchQuery('')}><X size={18} color="#94a3b8" /></TouchableOpacity>}
          </View>

          <Text style={styles.sectionTitle}>Categories</Text>
          <View style={styles.categoriesGrid}>
            <CategoryItem title="Handyman" icon={<Wrench size={26} color="#2563eb"/>} color="#dbeafe" onPress={() => setSearchQuery('Handyman')} />
            <CategoryItem title="IT Support" icon={<Cpu size={26} color="#0d9488"/>} color="#ccfbf1" onPress={() => setSearchQuery('IT Support')} />
            <CategoryItem title="Gardening" icon={<Leaf size={26} color="#16a34a"/>} color="#dcfce7" onPress={() => setSearchQuery('Gardening')} />
            <CategoryItem title="Cleaning" icon={<Sparkles size={26} color="#ca8a04"/>} color="#fef9c3" onPress={() => setSearchQuery('Cleaning')} />
          </View>

          <Text style={styles.sectionTitle}>{searchQuery ? `Results for "${searchQuery}"` : "Nearby Pros"}</Text>
          
          {loading ? (
            <ActivityIndicator size="large" color="#3b82f6" style={{ marginTop: 20 }} />
          ) : (
            filteredPros.map((pro, index) => (
              <AnimatedTouchable key={pro.id || index} style={styles.proCardWrapper} onPress={() => navigation.navigate('ProfileDetail', { pro })}>
                <View style={styles.proCard}>
                  <Image source={{ uri: pro.image || "https://randomuser.me/api/portraits/lego/1.jpg" }} style={styles.proImage} />
                  <View style={styles.proInfo}>
                    <View style={styles.proNameRow}><Text style={styles.proName}>{pro.name}</Text><CheckCircle2 size={16} color="#3b82f6" /></View>
                    <Text style={styles.proJob}>{pro.job}</Text>
                  </View>
                  <View style={styles.proRatingColumn}>
                    <View style={styles.ratingRow}><Star size={14} color="#D97706" fill="#D97706" /><Text style={styles.ratingText}>{pro.rating || "New"}</Text></View>
                    <Text style={styles.priceText}>{pro.price ? `${pro.price}€/h` : "Quote"}</Text>
                  </View>
                </View>
              </AnimatedTouchable>
            ))
          )}
          <View style={{ height: 100 }} />
        </ScrollView>
      </SafeAreaView>

      <View style={styles.bottomTabContainer}>
        <View style={styles.bottomTabContent}>
          <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('Home')}><Home size={24} color="#2563eb" /><Text style={[styles.tabLabel, {color: '#2563eb'}]}>Home</Text></TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('UserProfile')}><User size={24} color="#94a3b8" /><Text style={styles.tabLabel}>Profile</Text></TouchableOpacity>
        </View>
      </View>
    </View>
  );
};

const CategoryItem = ({ title, icon, color, onPress }) => (
  <AnimatedTouchable style={styles.categoryCardWrapper} onPress={onPress}>
    <View style={[styles.categoryCard, { backgroundColor: color }]}><View style={styles.iconCircle}>{icon}</View><Text style={styles.categoryText}>{title}</Text></View>
  </AnimatedTouchable>
);

const styles = StyleSheet.create({
  container: { flex: 1 },
  circleDecorator1: { position: 'absolute', top: -40, right: -40, width: 200, height: 200, borderRadius: 100, backgroundColor: '#DBEAFE', opacity: 0.4 },
  circleDecorator2: { position: 'absolute', bottom: 100, left: -60, width: 250, height: 250, borderRadius: 125, backgroundColor: '#D1FAE5', opacity: 0.3 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 24, paddingVertical: 15 },
  headerTitle: { fontSize: 20, fontWeight: '900', color: '#1e293b' },
  iconButton: { padding: 10, backgroundColor: '#fff', borderRadius: 15, elevation: 3 },
  notifBadge: { position: 'absolute', top: 12, right: 12, width: 8, height: 8, borderRadius: 4, backgroundColor: '#ef4444' },
  scrollContent: { paddingHorizontal: 24 },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 15, paddingVertical: 12, elevation: 5 },
  searchInput: { marginLeft: 10, flex: 1, color: '#334155' },
  sectionTitle: { fontWeight: '800', color: '#64748b', marginTop: 30, marginBottom: 15, textTransform: 'uppercase', fontSize: 11 },
  categoriesGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  categoryCardWrapper: { width: '48%', marginBottom: 16 },
  categoryCard: { width: '100%', padding: 20, borderRadius: 25, alignItems: 'center', elevation: 4 },
  iconCircle: { backgroundColor: 'rgba(255, 255, 255, 0.6)', padding: 10, borderRadius: 15, marginBottom: 10 },
  categoryText: { fontWeight: 'bold', color: '#1e293b', fontSize: 14 },
  proCardWrapper: { marginBottom: 15 },
  proCard: { backgroundColor: '#fff', borderRadius: 22, padding: 15, flexDirection: 'row', alignItems: 'center', elevation: 4 },
  proImage: { width: 60, height: 60, borderRadius: 18 },
  proInfo: { marginLeft: 15, flex: 1 },
  proName: { fontWeight: 'bold', fontSize: 17, color: '#1e293b', marginRight: 5 },
  proNameRow: { flexDirection: 'row', alignItems: 'center' },
  proJob: { color: '#94a3b8', fontSize: 14 },
  proRatingColumn: { alignItems: 'flex-end' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFFBEB', paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8 },
  ratingText: { marginLeft: 4, fontWeight: 'bold', color: '#D97706', fontSize: 12 },
  priceText: { color: '#2563eb', fontWeight: '900', marginTop: 5, fontSize: 15 },
  bottomTabContainer: { position: 'absolute', bottom: 0, width: '100%', paddingBottom: 25, paddingHorizontal: 20 },
  bottomTabContent: { flexDirection: 'row', backgroundColor: '#ffffff', height: 75, borderRadius: 30, alignItems: 'center', justifyContent: 'space-around', elevation: 20 },
  tabItem: { alignItems: 'center', justifyContent: 'center', flex: 1 },
  tabLabel: { fontSize: 12, fontWeight: '600', marginTop: 4, color: '#94a3b8' }
});

export default HomeScreen;