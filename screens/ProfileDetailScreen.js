import React, { useState, useEffect, useContext } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, FlatList, Modal, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform, Dimensions, InteractionManager } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { ChevronLeft, Star, ShieldCheck, MapPin, Clock, MessageCircle, X, MessageSquare, Heart, Lock, User, AlertCircle, Flag } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../src/config/firebase';
import { collection, addDoc, query, where, onSnapshot, doc, updateDoc, getDocs, getDoc, setDoc, serverTimestamp, arrayUnion, arrayRemove } from 'firebase/firestore';
import { useCustomAlert } from '../src/components/CustomAlert';
import { AppContext } from '../src/context/AppContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const ProfileDetailScreen = ({ route, navigation }) => {
  const { pro } = route.params;
  const isOwner = auth.currentUser?.uid === pro.userId;
  const { t, colors } = useContext(AppContext);
  const { showAlert, AlertComponent } = useCustomAlert();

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

  // Chat unlock checking
  const [chatUnlocked, setChatUnlocked] = useState(false);

  // Client reviews (how they behave as a client)
  const [clientReviews, setClientReviews] = useState([]);
  const [loadingClientReviews, setLoadingClientReviews] = useState(true);

  // New state for rating a client directly from profile
  const [clientReviewModalVisible, setClientReviewModalVisible] = useState(false);
  const [clientRatingInput, setClientRatingInput] = useState(5);
  const [clientCommentInput, setClientCommentInput] = useState('');
  const [clientSubmitting, setClientSubmitting] = useState(false);

  // Report/Signal state
  const [hasReported, setHasReported] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);

  const REPORT_REASONS = [
    { label: 'Spam', value: 'Spam' },
    { label: 'Inappropriate Content', value: 'Inappropriate' },
    { label: 'Fraud / Scam', value: 'Fraud' },
    { label: 'Harassment', value: 'Harassment' },
    { label: 'Other', value: 'Other' },
  ];

  // Defer all Firestore listeners until navigation animation completes
  useEffect(() => {
    if (!auth.currentUser || !pro.userId) return;

    let unsubChat, unsubUser, unsubReactions, unsubReviews;

    const interactionPromise = { cancel: () => {} }; (async () => {
      // 1. Chat unlock check — listen to the chat document directly.
      //    Works for BOTH directions: client viewing provider's profile
      //    AND provider viewing client's profile (after accepting their booking).
      const chatDocId = [auth.currentUser.uid, pro.userId].sort().join('_');
      unsubChat = onSnapshot(doc(db, 'chats', chatDocId), (chatSnap) => {
        setChatUnlocked(chatSnap.exists());
      }, (error) => {
        // permission-denied = chat doc doesn’t exist yet (not a participant)
        if (error.code === 'permission-denied') setChatUnlocked(false);
        else console.log('ProfileDetail chat check error:', error.message);
      });

      // 2. Favorites listener
      const userRef = doc(db, 'users', auth.currentUser.uid);
      unsubUser = onSnapshot(userRef, (snap) => {
        if (snap.exists()) {
          const favs = snap.data().favorites || [];
          setIsFavorite(favs.includes(pro.id));
        }
      });

      // 3. Image reactions listener
      if (pro.id) {
        const proRef = doc(db, 'professionals', pro.id);
        unsubReactions = onSnapshot(proRef, (snap) => {
          if (snap.exists()) {
            setImageReactions(snap.data().serviceImageReactions || {});
          }
        });
      }

      // 4. Reviews listener – service reviews
      const proIdentifier = pro.id || pro.name || 'unknown';
      const revQ = query(collection(db, 'reviews'), where('professionalId', '==', proIdentifier));
      unsubReviews = onSnapshot(revQ, (snapshot) => {
        const fetchedReviews = [];
        let totalRating = 0;

        snapshot.forEach((d) => {
          const data = d.data();
          fetchedReviews.push({ id: d.id, ...data });
          totalRating += (data.rating || 0);
        });

        fetchedReviews.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        setReviews(fetchedReviews);

        if (fetchedReviews.length > 0) {
          const calculatedAverage = (totalRating / fetchedReviews.length).toFixed(1);
          setAverageRating(calculatedAverage);
          if (pro.id && String(pro.rating) !== String(calculatedAverage)) {
            updateDoc(doc(db, 'professionals', pro.id), { rating: calculatedAverage, ratingCount: fetchedReviews.length }).catch(err => console.log('Auto-sync rating error:', err));
          }
        } else {
          setAverageRating(0);
          if (pro.id && pro.rating !== 'New') {
            updateDoc(doc(db, 'professionals', pro.id), { rating: 'New', ratingCount: 0 }).catch(err => console.log('Auto-sync rating error:', err));
          }
        }
        setLoadingReviews(false);
      }, (error) => {
        console.log("Error fetching reviews:", error);
        setLoadingReviews(false);
      });

      // 5. Client trustworthiness reviews (written by providers about this user as a CLIENT)
      if (pro.userId) {
        const clientRevQ = query(
          collection(db, 'clientReviews'),
          where('clientUserId', '==', pro.userId)
        );
        onSnapshot(clientRevQ, (snapshot) => {
          const list = [];
          snapshot.forEach(d => list.push({ id: d.id, ...d.data() }));
          list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
          setClientReviews(list);
          setLoadingClientReviews(false);
        }, () => setLoadingClientReviews(false));

        // 6. Check if already reported
        if (auth.currentUser) {
          const reportQuery = query(
            collection(db, 'reports'),
            where('reporterId', '==', auth.currentUser.uid),
            where('reportedId', '==', pro.userId || pro.id)
          );
          getDocs(reportQuery).then(snap => {
            setHasReported(!snap.empty);
          }).catch(e => console.log('Report check error', e));
        }

      } else {
        setLoadingClientReviews(false);
      }
    })();

    return () => {
      interactionPromise.cancel();
      if (unsubChat) unsubChat();
      if (unsubUser) unsubUser();
      if (unsubReactions) unsubReactions();
      if (unsubReviews) unsubReviews();
    };
  }, [pro]);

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

  const handleSubmitReview = async () => {
    if (!commentInput.trim()) {
      showAlert({
        type: 'warning',
        title: t('Missing Comment', 'Commentaire manquant', 'تعليق مفقود'),
        message: t('Please write a comment before submitting.', 'Veuillez écrire un commentaire avant de soumettre.', 'يرجى كتابة تعليق قبل الإرسال.'),
        buttons: [{ text: 'OK' }]
      });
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

      // 2. Compute new average from in-memory reviews + the new one
      const allRatings = [...reviews.map(r => r.rating || 0), ratingInput];
      const newAverage = (allRatings.reduce((a, b) => a + b, 0) / allRatings.length).toFixed(1);

      // 3. Sync new average rating back to the professional doc (best-effort)
      //    Wrapped separately so a permission error here doesn't hide the success.
      if (pro.id) {
        try {
          await updateDoc(doc(db, 'professionals', pro.id), {
            rating: newAverage,
            ratingCount: allRatings.length,
          });
        } catch (syncErr) {
          console.log('Rating sync error (non-critical):', syncErr.message);
        }
      }

      showAlert({
        type: 'success',
        title: t('Thank You! ⭐', 'Merci! ⭐', 'شكراً لك! ⭐'),
        message: t('Your review has been submitted successfully.', 'Votre avis a été soumis avec succès.', 'تم إرسال تقييمك بنجاح.'),
        buttons: [{ text: 'OK', onPress: () => { setModalVisible(false); setCommentInput(''); setRatingInput(5); } }]
      });
    } catch (error) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: error.message, buttons: [{ text: 'OK' }] });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitClientReviewDirect = async () => {
    if (!clientCommentInput.trim()) {
      showAlert({ type: 'warning', title: t('Missing Comment', 'Commentaire manquant', 'تعليق مفقود'), message: t('Please write a comment.', 'Veuillez écrire un commentaire.', 'يرجى كتابة تعليق.'), buttons: [{ text: 'OK' }] });
      return;
    }
    setClientSubmitting(true);
    try {
      const currentUser = auth.currentUser;
      const proProviderName = currentUser?.displayName || 'Provider';

      // 1. Add to clientReviews collection
      await addDoc(collection(db, 'clientReviews'), {
        clientUserId: pro.userId,
        clientName: pro.name || 'Client',
        providerUserId: currentUser.uid,
        providerName: proProviderName,
        rating: clientRatingInput,
        comment: clientCommentInput.trim(),
        createdAt: new Date().toISOString()
      });

      // 2. Fetch all this client's reviews to compute avg safely
      const revQ = query(collection(db, 'clientReviews'), where('clientUserId', '==', pro.userId));
      const snap = await getDocs(revQ);
      let total = 0;
      let count = 0;
      snap.forEach(d => { total += d.data().rating; count++; });
      const newAvg = count > 0 ? (total / count).toFixed(1) : clientRatingInput;

      // 3. Sync to Users collection
      try {
        const clientRef = doc(db, 'users', pro.userId);
        await updateDoc(clientRef, {
           clientRatingTotal: total,
           clientRatingCount: count,
           clientRating: parseFloat(newAvg)
        });
      } catch (err) {
        // Fallback or ignore if permissions are strict
        console.log('User update error:', err);
      }

      showAlert({
        type: 'success',
        title: t('Thank You! ⭐', 'Merci! ⭐', 'شكراً لك! ⭐'),
        message: t('Your review has been submitted successfully.', 'Votre avis a été soumis avec succès.', 'تم إرسال تقييمك بنجاح.'),
        buttons: [{ text: 'OK', onPress: () => { setClientReviewModalVisible(false); setClientCommentInput(''); setClientRatingInput(5); } }]
      });
    } catch (error) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: error.message, buttons: [{ text: 'OK' }] });
    } finally {
      setClientSubmitting(false);
    }
  };

  const handleStartChat = async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      showAlert({
        type: 'warning',
        title: t('Login Required', 'Connexion requise', 'تسجيل الدخول مطلوب'),
        message: t('Please log in to start a chat.', 'Veuillez vous connecter pour démarrer un chat.', 'يرجى تسجيل الدخول لبدء محادثة.'),
        buttons: [{ text: 'OK' }]
      });
      return;
    }

    if (isOwner) {
      showAlert({
        type: 'info',
        title: t('Not Allowed', 'Non autorisé', 'غير مسموح'),
        message: t('You cannot chat with yourself.', 'Vous ne pouvez pas discuter avec vous-même.', 'لا يمكنك محادثة نفسك.'),
        buttons: [{ text: 'OK' }]
      });
      return;
    }

    if (!chatUnlocked) {
      showAlert({
        type: 'info',
        title: t('Chat Locked 🔒', 'Chat verrouillé 🔒', 'المحادثة مقفلة 🔒'),
        message: t(
          'Chat unlocks after the service provider accepts your booking.',
          'Le chat se déverrouille après que le prestataire accepte votre réservation.',
          'تُفتح المحادثة بعد أن يوافق مقدم الخدمة على حجزك.'
        ),
        buttons: [{ text: 'OK' }]
      });
      return;
    }

    try {
      const chatDocId = [currentUser.uid, pro.userId].sort().join('_');
      const chatDocRef = doc(db, 'chats', chatDocId);

      // Fetch current user's real avatar from Firestore
      let currentUserAvatar = currentUser.photoURL || 'https://randomuser.me/api/portraits/men/1.jpg';
      try {
        const userSnap = await getDoc(doc(db, 'users', currentUser.uid));
        if (userSnap.exists() && userSnap.data()?.avatar) {
          currentUserAvatar = userSnap.data().avatar;
        }
      } catch (_) {}

      let chatExists = false;
      try {
        const chatSnap = await getDoc(chatDocRef);
        chatExists = chatSnap.exists();
      } catch (permissionError) {
        console.log('Chat existence check permission error (likely new chat):', permissionError.code);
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
            [currentUser.uid]: currentUserAvatar,
            [pro.userId]: pro.image || 'https://randomuser.me/api/portraits/lego/1.jpg'
          },
          lastMessage: '',
          updatedAt: serverTimestamp(),
          unreadCounts: { [currentUser.uid]: 0, [pro.userId]: 0 }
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
      console.error('Chat init error:', error);
      showAlert({
        type: 'error',
        title: t('Error', 'Erreur', 'خطأ'),
        message: t('Could not start chat: ', 'Impossible de démarrer le chat: ', 'تعذر بدء المحادثة: ') + error.message,
        buttons: [{ text: 'OK' }]
      });
    }
  };

  const handleSubmitReport = async () => {
    if (hasReported) {
      showAlert({ type: 'warning', title: 'Already Reported', message: 'You have already reported this provider.', buttons: [{ text: 'OK' }] });
      return;
    }
    if (!reportReason) {
      showAlert({ type: 'warning', title: 'Select Reason', message: 'Please select a reason for your report.', buttons: [{ text: 'OK' }] });
      return;
    }
    setReportSubmitting(true);
    try {
      await addDoc(collection(db, 'reports'), {
        reporterId: auth.currentUser.uid,
        reporterEmail: auth.currentUser.email,
        reportedId: pro.userId || pro.id,
        reportedName: pro.name || 'Unknown',
        reason: reportReason,
        details: reportDetails.trim(),
        resolved: false,
        createdAt: new Date().toISOString(),
      });
      setReportModalVisible(false);
      setReportReason('');
      setReportDetails('');
      setHasReported(true);
      showAlert({ type: 'success', title: 'Report Sent', message: 'Your report has been sent to the admin. Thank you for keeping the platform safe.', buttons: [{ text: 'OK' }] });
    } catch (err) {
      showAlert({ type: 'error', title: 'Error', message: err.message, buttons: [{ text: 'OK' }] });
    } finally {
      setReportSubmitting(false);
    }
  };

  // Helper: render stars. Pass an onStarPress callback to make them interactive.
  const renderStars = (count, size = 16, onStarPress = null) => {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {[1, 2, 3, 4, 5].map((star) => (
          <TouchableOpacity
            key={star}
            disabled={!onStarPress}
            onPress={() => onStarPress && onStarPress(star)}
            style={{ padding: onStarPress ? 5 : 0 }}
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
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      {AlertComponent}
      <View style={[styles.header, { backgroundColor: colors.bg }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backButton, { backgroundColor: colors.card }]}>
          <ChevronLeft size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Profile', 'Profil', 'الملف الشخصي')}</Text>
        {!isOwner ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity 
              disabled={hasReported}
              onPress={() => setReportModalVisible(true)} 
              style={[styles.backButton, { backgroundColor: hasReported ? '#f1f5f9' : '#fef2f2' }]}
            >
              <Flag size={20} color={hasReported ? "#94a3b8" : "#ef4444"} />
            </TouchableOpacity>
            <TouchableOpacity onPress={toggleFavorite} style={styles.backButton}>
              <Heart size={24} color={isFavorite ? "#ef4444" : "#cbd5e1"} fill={isFavorite ? "#ef4444" : "transparent"} />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={{ width: 48 }} />
        )}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} removeClippedSubviews={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent}>
        <View style={styles.profileHeader}>
          <Image source={{ uri: pro.image || "https://randomuser.me/api/portraits/lego/1.jpg" }} style={styles.largeAvatar} />
          {pro.ratingCount >= 50 && (
            <View style={styles.verifiedBadge}>
              <ShieldCheck size={20} color="#fff" />
            </View>
          )}
        </View>

        <View style={styles.infoCenter}>
          <Text style={styles.name}>{pro.name}</Text>
          <Text style={styles.job}>{pro.job || pro.category || 'Service Provider'}</Text>
          
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15, marginTop: 10, justifyContent: 'center' }}>
            {/* Provider Rating */}
            {!pro.isClientOnly && (
              <View style={styles.ratingRow}>
                <Star size={18} color="#D97706" fill="#D97706" />
                <Text style={styles.ratingText}>{averageRating > 0 ? averageRating : "New"}</Text>
                <Text style={styles.reviewCount}>({reviews.length} {t('Jobs', 'Missions', 'مهام')})</Text>
              </View>
            )}

            {/* Client Trust Rating */}
            {(clientReviews.length > 0 || pro.isClientOnly) && (
              <View style={[styles.ratingRow, { backgroundColor: '#fef3c7', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 }]}>
                <User size={14} color="#d97706" />
                <Star size={14} color="#D97706" fill="#D97706" style={{ marginLeft: 4 }} />
                <Text style={[styles.ratingText, { fontSize: 14, color: '#d97706', marginLeft: 4 }]}>
                  {clientReviews.length > 0 ? (clientReviews.reduce((a, b) => a + (b.rating || 0), 0) / clientReviews.length).toFixed(1) : "New"}
                </Text>
                <Text style={[styles.reviewCount, { color: '#92400e', marginLeft: 4 }]}>({clientReviews.length} {t('Client', 'Client', 'كعميل')})</Text>
              </View>
            )}
          </View>
        </View>

        <View style={[styles.statsContainer, { backgroundColor: colors.card }]}>
          <View style={styles.statBox}>
            <Clock size={24} color="#3b82f6" />
            <Text style={[styles.statValue, { color: colors.text }]}>100%</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>{t('Response', 'Réponse', 'الاستجابة')}</Text>
          </View>
          <View style={[styles.statBox, styles.statBorder]}>
            <MapPin size={24} color="#3b82f6" />
            <Text style={[styles.statValue, { color: colors.text }]}>{pro.city || pro.location || 'N/A'}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>{t('Location', 'Lieu', 'الموقع')}</Text>
          </View>
          <View style={styles.statBox}>
            <MessageCircle size={24} color="#3b82f6" />
            <Text style={[styles.statValue, { color: colors.text }]}>{t('Fast', 'Rapide', 'سريع')}</Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>{t('Replies', 'Réponses', 'الردود')}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('About Me', 'À propos de moi', 'عني')}</Text>
          <Text style={[styles.aboutText, { color: colors.textSecondary }]}>
            {pro.description ? pro.description : `${t('Hello, my name is', 'Bonjour, je m\'appelle', 'مرحبا، اسمي')} ${pro.name}. ${t('I am a dedicated', 'Je suis un', 'أنا')} ${pro.job || t('professional', 'professionnel', 'محترف')}.`}
          </Text>
        </View>

        {/* Service Photos Gallery with Reactions */}
        {serviceImages.length > 0 && (
          <View style={[styles.section, { marginTop: 30 }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Service Photos', 'Photos de service', 'صور الخدمة')} ({serviceImages.length})</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginHorizontal: -20 }}
              contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
              removeClippedSubviews={false}
              keyboardShouldPersistTaps="handled"
            >
              {serviceImages.map((img, idx) => {
                const reaction = imageReactions[idx] || { count: 0, users: [] };
                const hasLiked = auth.currentUser && reaction.users?.includes(auth.currentUser.uid);
                return (
                  <View key={'img_' + idx} style={styles.galleryCard}>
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
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Reviews', 'Avis', 'التقييمات')} ({reviews.length})</Text>
            {!isOwner && (
              <TouchableOpacity onPress={() => setModalVisible(true)} style={styles.writeReviewBtn}>
                <Text style={styles.writeReviewText}>{t('Write a Review', 'Écrire un avis', 'اكتب تقييماً')}</Text>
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
              <Text style={{ color: '#94a3b8', fontSize: 14 }}>{t('No reviews yet. Be the first!', 'Pas encore d\'avis. Soyez le premier!', 'لا توجد تقييمات بعد. كن الأول!')}</Text>
            </View>
          )}
        </View>

        {/* Client Trustworthiness Section */}
        {(clientReviews.length > 0 || !loadingClientReviews) && (
          <View style={[styles.section, { marginTop: 30 }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <User size={20} color={colors.text} />
                <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                  {t('As a Client', 'En tant que client', 'كعميل')} ({clientReviews.length})
                </Text>
                {clientReviews.length > 0 && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginLeft: 8, backgroundColor: '#fef3c7', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 }}>
                    <Star size={14} color="#d97706" fill="#d97706" />
                    <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#d97706', marginLeft: 4 }}>
                      {(clientReviews.reduce((a, b) => a + (b.rating || 0), 0) / clientReviews.length).toFixed(1)}
                    </Text>
                  </View>
                )}
              </View>
              {!isOwner && (
                <TouchableOpacity onPress={() => setClientReviewModalVisible(true)} style={styles.writeReviewBtn}>
                  <Text style={styles.writeReviewText}>{t('Rate Client', 'Évaluer', 'تقييم')}</Text>
                </TouchableOpacity>
              )}
            </View>
            <Text style={{ fontSize: 12, color: '#94a3b8', marginBottom: 14 }}>
              {t('Reviews from providers about this user\'s reliability as a client.',
                'Avis des prestataires sur la fiabilité de cet utilisateur en tant que client.',
                'تقييمات من مقدمي الخدمات حول موثوقية هذا المستخدم كعميل.')}
            </Text>
            {loadingClientReviews ? (
              <ActivityIndicator color="#f59e0b" style={{ marginTop: 10 }} />
            ) : clientReviews.length > 0 ? (
              clientReviews.map((rev) => (
                <View key={rev.id} style={styles.clientReviewCard}>
                  <View style={styles.reviewHeader}>
                    <View style={[styles.reviewerAvatar, { backgroundColor: '#fef3c7' }]}>
                      <Text style={[styles.reviewerInitial, { color: '#d97706' }]}>
                        {rev.providerName ? rev.providerName.charAt(0).toUpperCase() : 'P'}
                      </Text>
                    </View>
                    <View style={{ marginLeft: 12, flex: 1 }}>
                      <Text style={styles.reviewerName}>{rev.providerName}</Text>
                      <Text style={{ fontSize: 11, color: '#94a3b8' }}>
                        {t('Provider', 'Prestataire', 'مقدم خدمة')}
                      </Text>
                      {renderStars(rev.rating)}
                    </View>
                    <View style={[styles.clientRatingBadge, {
                      backgroundColor: rev.rating >= 4 ? '#dcfce7' : rev.rating >= 3 ? '#fef3c7' : '#fee2e2',
                      flexDirection: 'row', alignItems: 'center', gap: 4
                    }]}>
                      {rev.rating >= 4 ? <ShieldCheck size={12} color="#15803d" /> : rev.rating >= 3 ? <AlertCircle size={12} color="#92400e" /> : <X size={12} color="#991b1b" />}
                      <Text style={[styles.clientRatingBadgeText, {
                        color: rev.rating >= 4 ? '#15803d' : rev.rating >= 3 ? '#92400e' : '#991b1b'
                      }]}>
                        {rev.rating >= 4 ? t('Trustworthy', 'De confiance', 'موثوق') :
                         rev.rating >= 3 ? t('Average', 'Moyen', 'متوسط') :
                         t('Unreliable', 'Peu fiable', 'غير موثوق')}
                      </Text>
                    </View>
                  </View>
                  {rev.comment ? (
                    <Text style={styles.reviewComment}>"{rev.comment}"</Text>
                  ) : null}
                  <Text style={styles.reviewDate}>{new Date(rev.createdAt).toLocaleDateString()}</Text>
                </View>
              ))
            ) : (
              <View style={styles.emptyReviews}>
                <Text style={{ color: '#94a3b8', fontSize: 14 }}>
                  {t('No client reviews yet.', 'Pas encore d\'avis client.', 'لا توجد تقييمات كعميل بعد.')}
                </Text>
              </View>
            )}
          </View>
        )}

        <View style={{ height: 120 }} />
      </ScrollView>

      {!isOwner && (
        <View style={styles.footer}>
          <TouchableOpacity 
            style={[styles.chatIconBtn, !chatUnlocked && { backgroundColor: '#f1f5f9', borderColor: '#cbd5e1' }]} 
            onPress={handleStartChat}
          >
            {chatUnlocked ? (
              <MessageSquare size={24} color="#2563eb" />
            ) : (
              <Lock size={24} color="#94a3b8" />
            )}
          </TouchableOpacity>
          
          <TouchableOpacity style={styles.bookBtn} onPress={() => navigation.navigate('Booking', { pro })}>
            <Text style={styles.bookText}>{t('Book Now', 'Réserver', 'احجز الآن')}</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Write Review Modal */}
      <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContent}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>{t('Rate', 'Évaluer', 'تقييم')} {pro.name}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <X size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.starSelection}>
              <Text style={{ fontSize: 16, color: '#475569', marginBottom: 15 }}>{t('Tap to rate:', 'Appuyez pour évaluer:', 'اضغط للتقييم:')}</Text>
              {renderStars(ratingInput, 32, (s) => setRatingInput(s))}
            </View>

            <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginTop: 20, marginBottom: 8 }}>{t('Your Comment', 'Votre commentaire', 'تعليقك')}</Text>
            <TextInput
              style={styles.textInput}
              placeholder="What was your experience like?"
              multiline
              textAlignVertical="top"
              autoCorrect={false}
              autoCapitalize="sentences"
              value={commentInput}
              onChangeText={setCommentInput}
            />

            <TouchableOpacity style={styles.submitReviewBtn} onPress={handleSubmitReview} disabled={submitting}>
              {submitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitReviewText}>{t('Submit Review', 'Soumettre l\'avis', 'إرسال التقييم')}</Text>}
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
      {/* Write Client Review Modal */}
      <Modal visible={clientReviewModalVisible} transparent animationType="slide" onRequestClose={() => setClientReviewModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{t('Rate Client:', 'Évaluer le client:', 'تقييم العميل:')} {pro.name}</Text>
              <TouchableOpacity onPress={() => setClientReviewModalVisible(false)}>
                <X size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <View style={styles.starSelection}>
              <Text style={{ fontSize: 16, color: '#475569', marginBottom: 15 }}>{t('Tap to rate:', 'Appuyez pour évaluer:', 'اضغط للتقييم:')}</Text>
              {renderStars(clientRatingInput, 32, (s) => setClientRatingInput(s))}
            </View>

            <Text style={{ fontSize: 14, fontWeight: 'bold', color: '#1e293b', marginTop: 20, marginBottom: 8 }}>{t('Your Comment', 'Votre commentaire', 'تعليقك')}</Text>
            <TextInput
              style={styles.textInput}
              placeholder="What was your experience like?"
              multiline
              textAlignVertical="top"
              autoCorrect={false}
              autoCapitalize="sentences"
              value={clientCommentInput}
              onChangeText={setClientCommentInput}
            />

            <TouchableOpacity style={styles.submitReviewBtn} onPress={handleSubmitClientReviewDirect} disabled={clientSubmitting}>
              {clientSubmitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.submitReviewText}>{t('Submit Review', 'Soumettre l\'avis', 'إرسال التقييم')}</Text>}
            </TouchableOpacity>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Report / Signal Modal */}
      <Modal visible={reportModalVisible} transparent animationType="slide" onRequestClose={() => setReportModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: '#fff' }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: '#ef4444' }]}>🚩 {t('Report User', 'Signaler', 'الإبلاغ عن مستخدم')}</Text>
              <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                <X size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <Text style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
              {t('Select the reason for your report. This will be reviewed by our admin team.', 'Sélectionnez la raison de votre signalement. Il sera examiné par notre équipe.', 'اختر سبب الإبلاغ. ستراجعه فريق الإشراف لدينا.')}
            </Text>

            {REPORT_REASONS.map(reason => (
              <TouchableOpacity
                key={reason.value}
                onPress={() => setReportReason(reason.value)}
                style={{
                  flexDirection: 'row', alignItems: 'center', padding: 14,
                  borderRadius: 12, marginBottom: 8,
                  backgroundColor: reportReason === reason.value ? '#fef2f2' : '#f8fafc',
                  borderWidth: 1.5,
                  borderColor: reportReason === reason.value ? '#ef4444' : '#e2e8f0',
                }}
              >
                <View style={{
                  width: 20, height: 20, borderRadius: 10, borderWidth: 2,
                  borderColor: reportReason === reason.value ? '#ef4444' : '#cbd5e1',
                  backgroundColor: reportReason === reason.value ? '#ef4444' : 'transparent',
                  marginRight: 12,
                }} />
                <Text style={{ fontSize: 15, color: reportReason === reason.value ? '#ef4444' : '#334155', fontWeight: '600' }}>
                  {reason.label}
                </Text>
              </TouchableOpacity>
            ))}

            <TextInput
              style={[styles.textInput, { marginTop: 12 }]}
              placeholder={t('Additional details (optional)...', 'Détails supplémentaires (facultatif)...', 'تفاصيل إضافية (اختياري)...')}
              multiline
              textAlignVertical="top"
              value={reportDetails}
              onChangeText={setReportDetails}
            />

            <TouchableOpacity
              style={[styles.submitReviewBtn, { backgroundColor: '#ef4444', marginTop: 16 }]}
              onPress={handleSubmitReport}
              disabled={reportSubmitting}
            >
              {reportSubmitting
                ? <ActivityIndicator color="#fff" />
                : <Text style={styles.submitReviewText}>{t('Submit Report', 'Soumettre le signalement', 'إرسال البلاغ')}</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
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
  textInput: { backgroundColor: '#f8fafc', borderRadius: 15, padding: 15, height: 120, fontSize: 16, color: '#000', textAlignVertical: 'top', borderWidth: 1, borderColor: '#e2e8f0' },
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
    borderColor: '#bfdbfe',
    marginRight: 15
  },
  bookBtn: { backgroundColor: '#3b82f6', paddingHorizontal: 25, paddingVertical: 18, borderRadius: 25, elevation: 5, flex: 1, alignItems: 'center' },
  bookText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  // Client review card styles
  clientReviewCard: {
    backgroundColor: '#fffbeb',
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#fde68a',
    elevation: 1,
  },
  clientRatingBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    alignSelf: 'flex-start',
  },
  clientRatingBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
});

export default ProfileDetailScreen;