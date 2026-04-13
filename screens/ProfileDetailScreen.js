import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, ScrollView, Modal, TextInput, ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Dimensions } from 'react-native';
import { ChevronLeft, Star, ShieldCheck, MapPin, Clock, MessageCircle, X, MessageSquare, Heart } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../src/config/firebase';
import { collection, addDoc, query, where, onSnapshot, doc, updateDoc, getDocs, getDoc, setDoc, serverTimestamp, arrayUnion, arrayRemove } from 'firebase/firestore';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const ProfileDetailScreen = ({ route, navigation }) => {
  const { pro } = route.params;
  const isOwner = auth.currentUser?.uid === pro.userId;

  // Reviews State
  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [averageRating, setAverageRating] = useState(0);

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [ratingInput, setRatingInput] = useState(5);
  const [commentInput, setCommentInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Favorites logic
  const [isFavorite, setIsFavorite] = useState(false);

  // Service photos & reactions
  const [imageReactions, setImageReactions] = useState({});
  const [fullscreenImage, setFullscreenImage] = useState(null);
  const serviceImages = pro.serviceImages || [];

  useEffect(() => {
    if (!auth.currentUser) return;
    const userRef = doc(db, 'users', auth.currentUser.uid);
    const unsubUser = onSnapshot(userRef, (snap) => {
      if (snap.exists()) {
        const favs = snap.data().favorites || [];
        setIsFavorite(favs.includes(pro.id));
      }
    });
    return unsubUser;
  }, [pro.id]);

  const toggleFavorite = async () => {
    if (!auth.currentUser) return;
    try {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      if (isFavorite) {
        await updateDoc(userRef, { favorites: arrayRemove(pro.id) });
      } else {
        await setDoc(userRef, { favorites: arrayUnion(pro.id) }, { merge: true });
      }
    } catch (e) {
      console.error('Toggle favorite error', e);
    }
  };

  // Listen for image reactions
  useEffect(() => {
    if (!pro.id) return;
    const proRef = doc(db, 'professionals', pro.id);
    const unsubReactions = onSnapshot(proRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setImageReactions(data.serviceImageReactions || {});
      }
    });
    return unsubReactions;
  }, [pro.id]);

  const handleToggleReaction = async (imageIndex) => {
    if (!auth.currentUser || !pro.id) return;
    const uid = auth.currentUser.uid;
    const key = `serviceImageReactions.${imageIndex}`;
    const currentReaction = imageReactions[imageIndex] || { count: 0, users: [] };
    const hasLiked = currentReaction.users?.includes(uid);

    try {
      const proRef = doc(db, 'professionals', pro.id);
      if (hasLiked) {
        await updateDoc(proRef, {
          [`${key}.count`]: Math.max(0, (currentReaction.count || 1) - 1),
          [`${key}.users`]: arrayRemove(uid),
        });
      } else {
        await updateDoc(proRef, {
          [`${key}.count`]: (currentReaction.count || 0) + 1,
          [`${key}.users`]: arrayUnion(uid),
        });
      }
    } catch (e) {
      console.error('Reaction toggle error:', e);
    }
  };

  useEffect(() => {
    // Real-time listener for reviews associated with this professional
    const proIdentifier = pro.id || pro.name || 'unknown';

    const q = query(collection(db, 'reviews'), where('professionalId', '==', proIdentifier));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const fetchedReviews = [];
      let totalRating = 0;

      snapshot.forEach((d) => {
        const data = d.data();
        fetchedReviews.push({ id: d.id, ...data });
        totalRating += (data.rating || 0);
      });

      // Sort reviews newest first visually
      fetchedReviews.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

      setReviews(fetchedReviews);

      if (fetchedReviews.length > 0) {
        const calculatedAverage = (totalRating / fetchedReviews.length).toFixed(1);
        setAverageRating(calculatedAverage);

        // Auto-sync fix: if the professional's stored rating doesn't match reality, fix it silently!
        if (pro.id && String(pro.rating) !== String(calculatedAverage)) {
          updateDoc(doc(db, 'professionals', pro.id), { rating: calculatedAverage }).catch(err => console.log('Auto-sync rating error:', err));
        }
      } else {
        setAverageRating(0); // 0 means 'New'
        if (pro.id && pro.rating !== 'New') {
          updateDoc(doc(db, 'professionals', pro.id), { rating: 'New' }).catch(err => console.log('Auto-sync rating error:', err));
        }
      }
      setLoadingReviews(false);
    }, (error) => {
      console.log("Error fetching reviews:", error);
      setLoadingReviews(false);
    });

    return unsubscribe;
  }, [pro]);

  const handleSubmitReview = async () => {
    if (!commentInput.trim()) {
      Alert.alert('Error', 'Please write a comment before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const proIdentifier = pro.id || pro.name || 'unknown';
      const currentUser = auth.currentUser;
      const authorName = currentUser?.displayName || 'Guest User';

      // 1. Add the review to the reviews collection
      await addDoc(collection(db, 'reviews'), {
        professionalId: proIdentifier,
        rating: ratingInput,
        comment: commentInput.trim(),
        authorName: authorName,
        createdAt: new Date().toISOString()
      });

      // 2. Compute new average rating
      const q = query(collection(db, 'reviews'), where('professionalId', '==', proIdentifier));
      const querySnapshot = await getDocs(q);
      let totalRating = 0;
      querySnapshot.forEach(d => { totalRating += (d.data().rating || 0); });
      const newAverage = (totalRating / querySnapshot.size).toFixed(1);

      // 3. Sync the new average rating back to the professional's document so the HomeScreen updates automatically
      if (pro.id) {
        await updateDoc(doc(db, 'professionals', pro.id), { rating: newAverage });
      }

      Alert.alert('Success', 'Thank you for your review!');
      setModalVisible(false);
      setCommentInput('');
      setRatingInput(5);
    } catch (error) {
      Alert.alert('Error', error.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartChat = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert("Authentication Required", "Please log in to chat.");
      return;
    }

    if (isOwner) {
      Alert.alert("Action Not Allowed", "You cannot chat with yourself.");
      return;
    }

    try {
      const chatDocId = [currentUser.uid, pro.userId].sort().join('_');
      const chatDocRef = doc(db, 'chats', chatDocId);
      
      let chatExists = false;
      try {
        const chatSnap = await getDoc(chatDocRef);
        chatExists = chatSnap.exists();
      } catch (permissionError) {
        // If we get Permission Denied, it's likely a new chat that doesn't exist yet,
        // and our rules deny 'get' for documents we're not a participant of.
        console.log("Chat existence check permission error (likely new chat):", permissionError.code);
        chatExists = false; 
      }

      if (!chatExists) {
        await setDoc(chatDocRef, {
          participants: [currentUser.uid, pro.userId],
          participantNames: {
            [currentUser.uid]: currentUser.displayName || 'Client',
            [pro.userId]: pro.name || 'Provider'
          },
          participantAvatars: {
            [currentUser.uid]: 'https://randomuser.me/api/portraits/men/1.jpg',
            [pro.userId]: pro.image || 'https://randomuser.me/api/portraits/lego/1.jpg'
          },
          lastMessage: '',
          updatedAt: serverTimestamp()
        }, { merge: true });
      }

      navigation.navigate('Chat', { 
        chatId: chatDocId, 
        otherUser: { 
          uid: pro.userId, 
          name: pro.name || 'Provider', 
          avatar: pro.image || 'https://randomuser.me/api/portraits/lego/1.jpg' 
        } 
      });
    } catch (error) {
      console.error("Chat init error:", error);
      Alert.alert("Error", "Could not start chat: " + error.message);
    }

  };

  // Helper component to render stars
  const renderStars = (count, size = 16, interactive = false) => {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            disabled={!interactive}
            onPress={() => interactive && setRatingInput(star)}
            style={{ padding: interactive ? 5 : 0 }}
          >
            <Star
              size={size}
              color={star <= count ? '#D97706' : '#cbd5e1'}
              fill={star <= count ? '#D97706' : 'transparent'}
            />
          </TouchableOpacity>
        ))}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <ChevronLeft size={28} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        {!isOwner ? (
          <TouchableOpacity onPress={toggleFavorite} style={styles.backButton}>
            <Heart size={24} color={isFavorite ? "#ef4444" : "#cbd5e1"} fill={isFavorite ? "#ef4444" : "transparent"} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 48 }} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.profileHeader}>
          <Image source={{ uri: pro.image || "https://randomuser.me/api/portraits/lego/1.jpg" }} style={styles.largeAvatar} />
          <View style={styles.verifiedBadge}>
            <ShieldCheck size={20} color="#fff" />
          </View>
        </View>

        <View style={styles.infoCenter}>
          <Text style={styles.name}>{pro.name}</Text>
          <Text style={styles.job}>{pro.job || pro.category || 'Service Provider'}</Text>
          <View style={styles.ratingRow}>
            <Star size={18} color="#D97706" fill="#D97706" />
            <Text style={styles.ratingText}>{averageRating > 0 ? averageRating : "New"}</Text>
            <Text style={styles.reviewCount}>({reviews.length} reviews)</Text>
          </View>
        </View>

        <View style={styles.statsContainer}>
          <View style={styles.statBox}>
            <Clock size={24} color="#3b82f6" />
            <Text style={styles.statValue}>100%</Text>
            <Text style={styles.statLabel}>Response</Text>
          </View>
          <View style={[styles.statBox, styles.statBorder]}>
            <MapPin size={24} color="#3b82f6" />
            <Text style={styles.statValue}>{pro.city || pro.location || "N/A"}</Text>
            <Text style={styles.statLabel}>Location</Text>
          </View>
          <View style={styles.statBox}>
            <MessageCircle size={24} color="#3b82f6" />
            <Text style={styles.statValue}>Fast</Text>
            <Text style={styles.statLabel}>Replies</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>About Me</Text>
          <Text style={styles.aboutText}>
            {pro.description ? pro.description : `Hello, my name is ${pro.name}. I am a very dedicated ${pro.job || 'professional'}. I have years of experience providing top-quality service. Customer satisfaction is my highest priority!`}
          </Text>
        </View>

        {/* Service Photos Gallery with Reactions */}
        {serviceImages.length > 0 && (
          <View style={[styles.section, { marginTop: 30 }]}>
            <Text style={styles.sectionTitle}>Service Photos ({serviceImages.length})</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
              {serviceImages.map((img, idx) => {
                const reaction = imageReactions[idx] || { count: 0, users: [] };
                const hasLiked = auth.currentUser && reaction.users?.includes(auth.currentUser.uid);
                return (
                  <View key={idx} style={styles.galleryCard}>
                    <TouchableOpacity onPress={() => setFullscreenImage(img)} activeOpacity={0.9}>
                      <Image source={{ uri: img }} style={styles.galleryImage} />
                    </TouchableOpacity>
                    <View style={styles.galleryReactionRow}>
                      <TouchableOpacity
                        style={styles.galleryHeartBtn}
                        onPress={() => handleToggleReaction(idx)}
                      >
                        <Heart
                          size={20}
                          color={hasLiked ? '#ef4444' : '#94a3b8'}
                          fill={hasLiked ? '#ef4444' : 'transparent'}
                        />
                      </TouchableOpacity>
                      <Text style={[styles.galleryReactionCount, hasLiked && { color: '#ef4444' }]}>
                        {reaction.count || 0} {reaction.count === 1 ? 'like' : 'likes'}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Dynamic Reviews Section */}
        <View style={[styles.section, { marginTop: 40 }]}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 }}>
            <Text style={styles.sectionTitle}>Reviews ({reviews.length})</Text>
            {!isOwner && (
              <TouchableOpacity onPress={() => setModalVisible(true)} style={styles.writeReviewBtn}>
                <Text style={styles.writeReviewText}>Write a Review</Text>
              </TouchableOpacity>
            )}
          </View>

          {loadingReviews ? (
            <ActivityIndicator color="#3b82f6" style={{ marginTop: 20 }} />
          ) : reviews.length > 0 ? (
            reviews.map((rev) => (
              <View key={rev.id} style={styles.reviewCard}>
                <View style={styles.reviewHeader}>
                  <View style={styles.reviewerAvatar}>
                    <Text style={styles.reviewerInitial}>{rev.authorName ? rev.authorName.charAt(0).toUpperCase() : 'U'}</Text>
                  </View>
                  <View style={{ marginLeft: 12 }}>
                    <Text style={styles.reviewerName}>{rev.authorName}</Text>
                    {renderStars(rev.rating)}
                  </View>
                </View>
                <Text style={styles.reviewComment}>{rev.comment}</Text>
                <Text style={styles.reviewDate}>{new Date(rev.createdAt).toLocaleDateString()}</Text>
              </View>
            ))
          ) : (
            <View style={styles.emptyReviews}>
              <Text style={{ color: '#94a3b8', fontSize: 14 }}>No reviews yet. Be the first to review!</Text>
            </View>
          )}
        </View>

        <View style={{ height: 120 }} />
      </ScrollView>

      {!isOwner && (
        <View style={styles.footer}>
          <TouchableOpacity 
            style={styles.chatIconBtn} 
            onPress={handleStartChat}
          >
            <MessageSquare size={24} color="#2563eb" />
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.payBtn} 
            onPress={() => navigation.navigate('Payment', { pro })}
          >
            <Text style={styles.payText}>Pay {pro.price} DT</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.bookBtn} onPress={() => navigation.navigate('Booking', { pro })}>
            <Text style={styles.bookText}>Book Now</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Write Review Modal */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Rate {pro.name}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <X size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.starSelection}>
              <Text style={{ fontSize: 16, color: '#475569', marginBottom: 15 }}>Tap to rate:</Text>
              {renderStars(ratingInput, 32, true)}
            </View>

            <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginTop: 20, marginBottom: 8 }}>Your Comment</Text>
            <TextInput
              style={styles.textInput}
              placeholder="What was your experience like?"
              multiline
              textAlignVertical="top"
              value={commentInput}
              onChangeText={setCommentInput}
            />

            <TouchableOpacity style={styles.submitReviewBtn} onPress={handleSubmitReview} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitReviewText}>Submit Review</Text>}
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Fullscreen Image Viewer */}
      <Modal visible={!!fullscreenImage} transparent animationType="fade" onRequestClose={() => setFullscreenImage(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' }}>
          <TouchableOpacity
            onPress={() => setFullscreenImage(null)}
            style={{ position: 'absolute', top: 50, right: 20, backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 20, padding: 10, zIndex: 1 }}
          >
            <Text style={{ color: '#fff', fontSize: 18, fontWeight: 'bold' }}>✕</Text>
          </TouchableOpacity>
          {fullscreenImage && (
            <Image source={{ uri: fullscreenImage }} style={{ width: '95%', height: '75%', borderRadius: 16 }} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 10 },
  backButton: { padding: 10, backgroundColor: '#fff', borderRadius: 15, elevation: 2 },
  headerTitle: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  scrollContent: { padding: 20 },
  profileHeader: { alignItems: 'center', marginTop: 10 },
  largeAvatar: { width: 140, height: 140, borderRadius: 70, borderWidth: 4, borderColor: '#fff' },
  verifiedBadge: { position: 'absolute', bottom: 5, right: 110, backgroundColor: '#3b82f6', padding: 8, borderRadius: 20, borderWidth: 3, borderColor: '#f8fafc' },
  infoCenter: { alignItems: 'center', marginTop: 15 },
  name: { fontSize: 26, fontWeight: '900', color: '#1e293b' },
  job: { fontSize: 16, color: '#64748b', marginTop: 4, fontWeight: '600' },
  ratingRow: { flexDirection: 'row', alignItems: 'center', marginTop: 10, backgroundColor: '#FEF3C7', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  ratingText: { marginLeft: 5, fontWeight: 'bold', color: '#D97706', fontSize: 15 },
  reviewCount: { marginLeft: 5, color: '#B45309', fontSize: 13 },
  statsContainer: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 20, marginTop: 30, paddingVertical: 20, elevation: 2 },
  statBox: { flex: 1, alignItems: 'center' },
  statBorder: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#f1f5f9' },
  statValue: { fontSize: 16, fontWeight: 'bold', color: '#1e293b', marginTop: 8 },
  statLabel: { fontSize: 12, color: '#94a3b8', marginTop: 4 },
  section: { marginTop: 30 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#1e293b', marginBottom: 15 },
  aboutText: { fontSize: 15, color: '#475569', lineHeight: 24 },

  // Dynamic Reviews specific styles
  writeReviewBtn: { backgroundColor: '#eff6ff', paddingHorizontal: 15, paddingVertical: 8, borderRadius: 20, borderWidth: 1, borderColor: '#bfdbfe' },
  writeReviewText: { color: '#2563eb', fontWeight: 'bold', fontSize: 13 },
  reviewCard: { backgroundColor: '#fff', padding: 16, borderRadius: 16, marginBottom: 12, elevation: 1 },
  reviewHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  reviewerAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center' },
  reviewerInitial: { fontSize: 18, fontWeight: 'bold', color: '#64748b' },
  reviewerName: { fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginBottom: 2 },
  reviewComment: { fontSize: 14, color: '#475569', lineHeight: 22, marginTop: 5 },
  reviewDate: { fontSize: 11, color: '#94a3b8', marginTop: 10, alignSelf: 'flex-end' },
  emptyReviews: { alignItems: 'center', padding: 20, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#f1f5f9' },

  // Modal styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, elevation: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
  starSelection: { alignItems: 'center', marginVertical: 10, backgroundColor: '#f8fafc', padding: 20, borderRadius: 16 },
  reviewInput: { backgroundColor: '#f8fafc', borderRadius: 15, padding: 15, height: 120, fontSize: 16, color: '#000', textAlignVertical: 'top', borderWidth: 1, borderColor: '#e2e8f0' },
  submitReviewBtn: { backgroundColor: '#3b82f6', padding: 18, borderRadius: 16, alignItems: 'center', marginTop: 25, marginBottom: 10 },
  submitReviewText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  // Gallery styles
  galleryCard: {
    width: SCREEN_WIDTH * 0.6,
    borderRadius: 16,
    backgroundColor: '#fff',
    elevation: 3,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    overflow: 'hidden',
  },
  galleryImage: {
    width: '100%',
    height: 180,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  galleryReactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  galleryHeartBtn: {
    padding: 4,
    marginRight: 6,
  },
  galleryReactionCount: {
    fontSize: 13,
    color: '#64748b',
    fontWeight: '600',
  },

  footer: { position: 'absolute', bottom: 0, width: '100%', padding: 25, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, elevation: 20, shadowColor: '#000', shadowOffset: { width: 0, height: -5 }, shadowOpacity: 0.1, shadowRadius: 10 },
  priceLabel: { fontSize: 12, color: '#64748b', fontWeight: 'bold' },
  price: { fontSize: 24, fontWeight: '900', color: '#2563eb' },
  chatIconBtn: { 
    width: 55, 
    height: 55, 
    borderRadius: 20, 
    backgroundColor: '#eff6ff', 
    alignItems: 'center', 
    justifyContent: 'center', 
    borderWidth: 1, 
    borderColor: '#bfdbfe' 
  },
  payBtn: { 
    backgroundColor: '#10b981', 
    paddingHorizontal: 25, 
    paddingVertical: 18, 
    borderRadius: 25, 
    elevation: 5,
    marginHorizontal: 10,
    flex: 1,
    alignItems: 'center'
  },
  payText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  bookBtn: { backgroundColor: '#3b82f6', paddingHorizontal: 25, paddingVertical: 18, borderRadius: 25, elevation: 5, flex: 1, alignItems: 'center' },
  bookText: { color: '#fff', fontWeight: 'bold', fontSize: 15 }
});

export default ProfileDetailScreen;