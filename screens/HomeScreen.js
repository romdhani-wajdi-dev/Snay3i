import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet, ActivityIndicator, RefreshControl, Alert } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withRepeat,
  withSequence,
  withSpring,
  Easing,
} from 'react-native-reanimated';
import { ScrollView, FlatList } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, MapPin, Bell, Wrench, Zap, Hammer, Wind, Leaf, Cpu, Scissors, Paintbrush2, Package, BookOpen, Sparkles, Check, Star, X, Home, User, Briefcase } from 'lucide-react-native';
import { auth, db } from '../src/config/firebase';
import { collection, onSnapshot, query, where, doc, updateDoc, addDoc, limit } from 'firebase/firestore';
import NotificationModal from '../src/components/NotificationModal';
import NetInfo from '@react-native-community/netinfo';
import BottomTabs from '../src/components/BottomTabs';
import { AppContext } from '../src/context/AppContext';
import { useContext } from 'react';
import notificationService from '../src/services/notificationService';


const DEFAULT_CATEGORIES = [
  { label: 'All', value: 'All' },
  { label: 'Plumbing', value: 'Plumbing' },
  { label: 'Electrical', value: 'Electrical' },
  { label: 'Handyman', value: 'Handyman' },
  { label: 'Cleaning', value: 'Cleaning' },
  { label: 'Gardening', value: 'Gardening' },
  { label: 'IT Support', value: 'IT Support' },
  { label: 'Carpentry', value: 'Carpentry' },
  { label: 'Painting', value: 'Painting' },
  { label: 'Moving', value: 'Moving' },
  { label: 'Tutoring', value: 'Tutoring' },
];

const getCategoryIcon = (value, active) => {
  const color = active ? '#fff' : '#475569';
  const size = 16;
  switch (value) {
    case 'All':        return <Sparkles size={size} color={color} />;
    case 'Plumbing':   return <Wrench size={size} color={color} />;
    case 'Electrical': return <Zap size={size} color={color} />;
    case 'Handyman':   return <Hammer size={size} color={color} />;
    case 'Cleaning':   return <Wind size={size} color={color} />;
    case 'Gardening':  return <Leaf size={size} color={color} />;
    case 'IT Support': return <Cpu size={size} color={color} />;
    case 'Carpentry':  return <Scissors size={size} color={color} />;
    case 'Painting':   return <Paintbrush2 size={size} color={color} />;
    case 'Moving':     return <Package size={size} color={color} />;
    case 'Tutoring':   return <BookOpen size={size} color={color} />;
    default:           return <Sparkles size={size} color={color} />;
  }
};

// AnimatedTouchable — fully UI-thread press animation via Reanimated
const AnimatedTouchable = ({ children, style, onPress }) => {
  const scale = useSharedValue(1);
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return (
    <Animated.View style={[animStyle, style]}>
      <TouchableOpacity
        activeOpacity={1}
        onPressIn={() => { scale.value = withSpring(0.95, { damping: 15, stiffness: 300 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 10, stiffness: 200 }); }}
        onPress={onPress}
      >
        {children}
      </TouchableOpacity>
    </Animated.View>
  );
};

const HomeScreen = ({ navigation }) => {
  const { t, colors } = useContext(AppContext);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [pros, setPros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [isConnected, setIsConnected] = useState(true);
  const [totalUnread, setTotalUnread] = useState(0);
  const [userRegion, setUserRegion] = useState('');
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);

  // Reanimated shared values — run entirely on UI thread
  const floatAnim = useSharedValue(0);
  const pulseAnim = useSharedValue(1);

  // Start background animations once on mount
  const floatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatAnim.value }],
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulseAnim.value }],
  }));

  useEffect(() => {
    floatAnim.value = withRepeat(
      withSequence(
        withTiming(20, { duration: 3000, easing: Easing.inOut(Easing.ease) }),
        withTiming(0,  { duration: 3000, easing: Easing.inOut(Easing.ease) })
      ),
      -1, // infinite
      false
    );
    pulseAnim.value = withRepeat(
      withSequence(
        withTiming(1.1, { duration: 4000, easing: Easing.inOut(Easing.ease) }),
        withTiming(1,   { duration: 4000, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, []);

  useEffect(() => {
    const unsubscribeNet = NetInfo.addEventListener(state => {
      setIsConnected(state.isInternetReachable !== false && state.isConnected);
    });
    return () => unsubscribeNet();
  }, []);



  useEffect(() => {
    // Real-time listener for professionals (limited to 30 to prevent overloading)
    const prosQuery = query(collection(db, 'professionals'), limit(30));
    const unsubscribe = onSnapshot(prosQuery, (querySnapshot) => {
      const fetchedPros = [];
      querySnapshot.forEach((doc) => {
        fetchedPros.push({ id: doc.id, ...doc.data() });
      });
      setPros(fetchedPros);
      setLoading(false);
      setRefreshing(false);
    }, (error) => {
      console.error("Firestore Realtime Error: ", error);
      setLoading(false);
      setRefreshing(false);

      if (error.code === 'permission-denied') {
        Alert.alert(
          "Access Denied",
          "You don't have permission to view all services. This usually means your Firestore Security Rules only allow you to read your own documents.\n\nPlease check your Firebase Console Rules for the 'professionals' collection."
        );
      } else {
        Alert.alert("Database Error", "Failed to load services: " + error.message);
      }
      setPros([]);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    // Real-time listener for categories
    const unsubscribeCats = onSnapshot(collection(db, 'categories'), (snapshot) => {
      const fetchedCats = [{ label: 'All', value: 'All', emoji: '✨' }];
      snapshot.forEach((doc) => {
        const data = doc.data();
        if (data.active !== false) {
          fetchedCats.push({ label: data.value, value: data.value, emoji: data.emoji, labelFr: data.labelFr, labelAr: data.labelAr });
        }
      });
      if (fetchedCats.length > 1) {
        setCategories(fetchedCats);
      } else {
        setCategories(DEFAULT_CATEGORIES);
      }
    }, (error) => {
      console.error("Error fetching categories:", error);
    });

    return unsubscribeCats;
  }, []);

  // Fetch current user's region for filtering
  useEffect(() => {
    if (!auth.currentUser) return;
    const userDocRef = doc(db, 'users', auth.currentUser.uid);
    const unsubUser = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setUserRegion(data.region || '');
      }
    });
    return unsubUser;
  }, [auth.currentUser]);

  useEffect(() => {
    if (!auth.currentUser) return;
    const notifQuery = query(
      collection(db, 'notifications'),
      where('targetUserId', '==', auth.currentUser.uid),
      where('read', '==', false)
    );
    const unsubscribeNotifs = onSnapshot(notifQuery, (snapshot) => {
      const notifs = [];
      snapshot.forEach((doc) => {
        notifs.push({ id: doc.id, ...doc.data() });
      });
      setNotifications(notifs);
    });

    return unsubscribeNotifs;
  }, [auth.currentUser]);

  // Real-time unread message count for bottom tab badge
  useEffect(() => {
    if (!auth.currentUser) return;
    const chatsQuery = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', auth.currentUser.uid)
    );
    const unsubChats = onSnapshot(chatsQuery, (snapshot) => {
      let sum = 0;
      snapshot.forEach((doc) => {
        sum += doc.data().unreadCounts?.[auth.currentUser.uid] || 0;
      });
      setTotalUnread(sum);
    });
    return unsubChats;
  }, [auth.currentUser]);

  const handleBookingAction = async (notif, newStatus) => {
    try {
      setLoading(true);
      if (notif.bookingId) {
        await updateDoc(doc(db, 'bookings', notif.bookingId), { status: newStatus });
      }

      if (notif.bookingData?.userId) {
        const bodyMsg = `${auth.currentUser?.displayName || 'Le prestataire'} a ${newStatus === 'accepted' ? 'accepté' : 'refusé'} votre demande de service.`;
        await addDoc(collection(db, 'notifications'), {
          targetUserId: notif.bookingData.userId,
          type: 'booking_response',
          message: bodyMsg,
          read: false,
          createdAt: new Date().toISOString()
        });
        
        // Trigger Push Notification
        await notificationService.sendVercelPush(
          db,
          notif.bookingData.userId,
          'Mise à jour de réservation',
          bodyMsg,
          { type: 'booking' }
        );
      }

      // 3. Mark all related notifications as read (Global Sync)
      const syncQuery = query(
        collection(db, 'notifications'),
        where('targetUserId', '==', auth.currentUser.uid),
        where('bookingId', '==', notif.bookingId),
        where('read', '==', false)
      );
      const { getDocs } = await import('firebase/firestore');
      const syncSnap = await getDocs(syncQuery);
      for (const d of syncSnap.docs) {
        await updateDoc(doc(db, 'notifications', d.id), { read: true });
      }

      Alert.alert(
        newStatus === 'accepted' ? "Accepted" : "Rejected",
        `Booking status updated to ${newStatus}. Client notified.`
      );
    } catch (error) {
      console.error("Action error:", error);
      Alert.alert("Error", "Could not complete action: " + error.message);
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = () => {
    // We don't strictly need a heavy manual fetch since onSnapshot does it automatically,
    // but we can simulate a manual refresh spin for UI feedback
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 1000);
  };

  const filteredPros = pros.filter(pro => {
    const trimmedQuery = searchQuery.trim().toLowerCase();
    const matchesSearch = trimmedQuery === '' ||
      (pro.category && pro.category.toLowerCase().includes(trimmedQuery)) ||
      (pro.job && pro.job.toLowerCase().includes(trimmedQuery)) ||
      (pro.name && pro.name.toLowerCase().includes(trimmedQuery));

    const matchesCategory = selectedCategory === 'All' ||
      (pro.category && typeof pro.category === 'string' &&
        pro.category.toLowerCase() === selectedCategory.toLowerCase());

    // Regional filter: only show pros from same region (skip if user has no region set)
    const matchesRegion = !userRegion || (pro.region && pro.region === userRegion);

    return matchesSearch && matchesCategory && matchesRegion;
  }).sort((a, b) => {
    // 1. Boosted providers always first (only if active)
    const isABoosted = a.boostedUntil && new Date(a.boostedUntil) > new Date();
    const isBBoosted = b.boostedUntil && new Date(b.boostedUntil) > new Date();
    if (isABoosted && !isBBoosted) return -1;
    if (!isABoosted && isBBoosted) return 1;
    // 2. Sort by rating descending
    const ratingA = parseFloat(a.rating) || 0;
    const ratingB = parseFloat(b.rating) || 0;
    if (ratingB !== ratingA) return ratingB - ratingA;
    // 3. Sort by number of completed jobs (ratingCount) descending
    const countA = a.ratingCount || 0;
    const countB = b.ratingCount || 0;
    return countB - countA;
  });

  const getTranslatedCategory = (val) => {
    // Dynamic categories translations fallback
    const dynamicCat = categories.find(c => c.value === val);
    if (dynamicCat && dynamicCat.labelFr && dynamicCat.labelAr) {
      return t(dynamicCat.value, dynamicCat.labelFr, dynamicCat.labelAr);
    }

    switch (val) {
      case 'All': return t('All', 'Tout', 'الكل');
      case 'Plumbing': return t('Plumbing', 'Plomberie', 'سباكة');
      case 'Electrical': return t('Electrical', 'Électricité', 'كهرباء');
      case 'Handyman': return t('Handyman', 'Bricoleur', 'عامل يدوي');
      case 'Cleaning': return t('Cleaning', 'Nettoyage', 'تنظيف');
      case 'Gardening': return t('Gardening', 'Jardinage', 'بستنة');
      case 'IT Support': return t('IT Support', 'Informatique', 'دعم تقني');
      case 'Carpentry': return t('Carpentry', 'Menuiserie', 'نجارة');
      case 'Painting': return t('Painting', 'Peinture', 'صباغة');
      case 'Moving': return t('Moving', 'Déménagement', 'نقل');
      case 'Tutoring': return t('Tutoring', 'Soutien', 'تدريس');
      default: return val;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.View style={[styles.circleDecorator1, floatStyle]} />
      <Animated.View style={[styles.circleDecorator2, pulseStyle]} />
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity 
            style={styles.iconButton} 
            onPress={() => navigation.navigate('Map', { allPros: filteredPros, mode: 'discovery', selectedCategory, searchQuery })}
          >
            <MapPin size={22} color="#2563eb" />
          </TouchableOpacity>
          <View style={{ alignItems: 'center' }}>
            <Image 
              source={require('../assets/logo.png')} 
              style={{ height: 45, width: 80, resizeMode: 'contain' }} 
            />
            {/* Connectivity Diagnostic Label */}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: isConnected ? '#22c55e' : '#94a3b8', marginRight: 5 }} />
              <Text style={{ fontSize: 10, color: '#94a3b8', fontWeight: 'bold' }}>
                {isConnected ? 'ONLINE' : 'OFFLINE'}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.iconButton} onPress={() => setNotifModalVisible(true)}>
            <Bell size={22} color="#2563eb" />
            {notifications.length > 0 && <View style={styles.notifBadge} />}
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          removeClippedSubviews={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        >

          <View style={[styles.searchBar, { backgroundColor: colors.card }]}>
            <Search size={20} color={colors.textMuted} />
            <TextInput placeholder={t('Search for a service...', 'Rechercher un service...', 'البحث عن خدمة...')} placeholderTextColor={colors.textMuted} style={[styles.searchInput, { color: colors.text }]} value={searchQuery} onChangeText={setSearchQuery} />
            {searchQuery !== '' && <TouchableOpacity onPress={() => setSearchQuery('')}><X size={18} color={colors.textMuted} /></TouchableOpacity>}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('Explore Categories', 'Explorer les catégories', 'استكشاف الفئات')}</Text>
          <FlatList
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.categoriesScroll}
            contentContainerStyle={styles.categoriesContent}
            nestedScrollEnabled={true}
            keyboardShouldPersistTaps="handled"
            data={categories}
            keyExtractor={(item) => item.value}
            renderItem={({ item: cat }) => (
              <TouchableOpacity
                style={[
                  styles.categoryPill,
                  selectedCategory === cat.value && styles.categoryPillActive
                ]}
                onPress={() => setSelectedCategory(cat.value)}
              >
                {cat.emoji ? <Text style={{ fontSize: 16 }}>{cat.emoji}</Text> : getCategoryIcon(cat.value, selectedCategory === cat.value)}
                <Text style={[
                  styles.categoryLabel,
                  selectedCategory === cat.value && styles.categoryLabelActive
                ]}>
                  {getTranslatedCategory(cat.value)}
                </Text>
              </TouchableOpacity>
            )}
          />

          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{searchQuery ? (t('Results for', 'Résultats pour', 'نتائج البحت') + ` "${searchQuery}"`) : t('Nearby Pros', 'Professionnels à proximité', 'المحترفون القريبون')}</Text>

          {loading ? (
            <ActivityIndicator size="large" color="#3b82f6" style={{ marginTop: 20 }} />
          ) : filteredPros.length > 0 ? (
            <FlatList
              data={filteredPros}
              keyExtractor={(item, index) => item.id || String(index)}
              scrollEnabled={false}
              removeClippedSubviews={true}
              initialNumToRender={8}
              maxToRenderPerBatch={6}
              windowSize={5}
              renderItem={({ item: pro }) => (
                <AnimatedTouchable style={styles.proCardWrapper} onPress={() => navigation.navigate('ProfileDetail', { pro })}>
                  <View style={[styles.proCard, { backgroundColor: colors.card }]}>
                    <Image source={{ uri: pro.image || "https://randomuser.me/api/portraits/lego/1.jpg" }} style={styles.proImage} />
                    <View style={styles.proInfo}>
                      <View style={styles.proNameRow}>
                        <Text style={[styles.proName, { color: colors.text }]}>{pro.name}</Text>
                        {pro.ratingCount >= 50 && <Check size={16} color="#3b82f6" />}
                      </View>
                      <Text style={[styles.proJob, { color: colors.textMuted }]}>{pro.job}</Text>
                      {(pro.city || pro.location) ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                          <MapPin size={12} color="#94a3b8" />
                          <Text style={{ fontSize: 12, color: '#94a3b8', marginLeft: 3 }}>{pro.city || pro.location}</Text>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.proRatingColumn}>
                      <View style={styles.ratingRow}><Star size={14} color="#D97706" fill="#D97706" /><Text style={styles.ratingText}>{pro.rating || t("New", "Nouv", "جديد")}</Text></View>
                    </View>
                  </View>
                </AnimatedTouchable>
              )}
            />
          ) : (
            <View style={styles.emptyContainer}>
              <Sparkles size={48} color="#94a3b8" style={{ marginBottom: 15, opacity: 0.5 }} />
              <Text style={styles.emptyText}>{t('No services found matching your criteria.', 'Aucun service correspondant à vos critères.', 'لم يتم العثور على خدمات مطابقة.')}</Text>
              <TouchableOpacity
                style={styles.resetFilterBtn}
                onPress={() => { setSearchQuery(''); setSelectedCategory('All'); }}
              >
                <Text style={styles.resetFilterText}>{t('Clear All Filters', 'Effacer les filtres', 'مسح التصفية')}</Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={{ height: 110 }} />
        </ScrollView>
      </SafeAreaView>


      <NotificationModal 
        visible={notifModalVisible} 
        onClose={() => setNotifModalVisible(false)} 
        notifications={notifications} 
        onAction={async (notif, action) => {
          if (action === 'read') {
            try {
              await updateDoc(doc(db, 'notifications', notif.id), { read: true });
            } catch (err) {
              console.error("Error marking read:", err);
            }
          } else {
            handleBookingAction(notif, action);
          }
        }}
      />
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
  sectionTitle: { fontWeight: '800', color: '#64748b', marginTop: 25, marginBottom: 15, textTransform: 'uppercase', fontSize: 12, letterSpacing: 1 },
  categoriesScroll: { marginHorizontal: -24 },
  categoriesContent: { paddingHorizontal: 24, paddingBottom: 5 },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 100,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    gap: 6,
  },
  categoryPillActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
    elevation: 4,
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  categoryLabel: { fontSize: 14, fontWeight: '600', color: '#475569' },
  categoryLabelActive: { color: '#fff' },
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
  bottomTabContent: { flexDirection: 'row', backgroundColor: '#ffffff', height: 75, borderRadius: 30, alignItems: 'center', justifyContent: 'space-around', elevation: 20, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  tabItem: { alignItems: 'center', justifyContent: 'center', width: '33%' },
  tabLabel: { fontSize: 11, fontWeight: '700', marginTop: 4, color: '#94a3b8' },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', marginTop: 40, padding: 30, backgroundColor: '#fff', borderRadius: 25, elevation: 1 },
  emptyText: { color: '#64748b', fontSize: 16, textAlign: 'center', marginBottom: 20 },
  resetFilterBtn: { backgroundColor: '#eff6ff', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 15, borderWidth: 1, borderColor: '#3b82f6' },
  resetFilterText: { color: '#3b82f6', fontWeight: 'bold' }
});

export default HomeScreen;
