import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform,
  StatusBar,
  Linking
} from 'react-native';
import { InteractionManager } from 'react-native';
import { ScrollView, FlatList } from 'react-native-gesture-handler';
import {
  Settings,
  LogOut,
  ChevronRight,
  Bell,
  User as UserIcon,
  Shield,
  PlusCircle,
  X,
  MapPin,
  ChevronDown,
  Trash2,
  Check,
  Phone,
  Mail,
  Briefcase,
  Home,
  Heart,
  DollarSign,
  Globe,
  Palette,
  Coins,
  RefreshCw,
  MessageCircle,
  Zap,
  Flag,
  Clock
} from 'lucide-react-native';
import NotificationModal from '../src/components/NotificationModal';
import BottomTabs from '../src/components/BottomTabs';
import { useCustomAlert } from '../src/components/CustomAlert';
import REGIONS from '../src/data/regions';
import { AppContext } from '../src/context/AppContext';
import { useContext } from 'react';

const DEFAULT_CATEGORIES = [
  { label: '🔧 Plumbing', value: 'Plumbing', emoji: '🔧' },
  { label: '⚡ Electrical', value: 'Electrical', emoji: '⚡' },
  { label: '🔨 Handyman', value: 'Handyman', emoji: '🔨' },
  { label: '🧹 Cleaning', value: 'Cleaning', emoji: '🧹' },
  { label: '🌿 Gardening', value: 'Gardening', emoji: '🌿' },
  { label: '💻 IT Support', value: 'IT Support', emoji: '💻' },
  { label: '🪚 Carpentry', value: 'Carpentry', emoji: '🪚' },
  { label: '🎨 Painting', value: 'Painting', emoji: '🎨' },
  { label: '📦 Moving', value: 'Moving', emoji: '📦' },
  { label: '📚 Tutoring', value: 'Tutoring', emoji: '📚' },
];
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db, storage } from '../src/config/firebase';
import { signOut, updateProfile } from 'firebase/auth';
import { collection, addDoc, query, where, onSnapshot, doc, updateDoc, deleteDoc, setDoc, getDocs, increment } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import notificationService from '../src/services/notificationService';
import { sanitizeText, sanitizeName, sanitizeDescription, isValidCoordinate } from '../src/utils/sanitize';
import { navigationRef } from '../App';
const ProfileScreen = ({ navigation, route }) => {
  const { language, changeLanguage, theme, toggleTheme, t, colors } = useContext(AppContext);
  const { showAlert, AlertComponent } = useCustomAlert();
  const isDark = theme === 'dark';

  const [modalVisible, setModalVisible] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
  const [languageModalVisible, setLanguageModalVisible] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [showCategoryPicker, setShowCategoryPicker] = useState(false);
  const [hourlyPrice, setHourlyPrice] = useState('');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [imageInputText, setImageInputText] = useState('');
  const [showImageInput, setShowImageInput] = useState(false);
  const [serviceImages, setServiceImages] = useState([]);
  const [pinLocation, setPinLocation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [myServices, setMyServices] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [totalUnread, setTotalUnread] = useState(0);
  const [profilePicture, setProfilePicture] = useState(auth.currentUser?.photoURL || 'https://randomuser.me/api/portraits/men/1.jpg');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState(null);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);

  // Personal Info State
  const [personalInfoModalVisible, setPersonalInfoModalVisible] = useState(false);
  const [userData, setUserData] = useState({
    fullName: '',
    phoneNumber: '',
    bio: '',
    location: '',
    email: '',
    region: '',
    city: '',
    favorites: [],
    clientRating: 'New'
  });
  const [showRegionPicker, setShowRegionPicker] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);
  const [initialUserData, setInitialUserData] = useState(null);
  const [savingInfo, setSavingInfo] = useState(false);
  const [favoritePros, setFavoritePros] = useState([]);

  const currentUser = auth.currentUser;

  const [profileStats, setProfileStats] = useState({ rating: 'New', jobs: 0, active: 0 });
  const [coinBalance, setCoinBalance] = useState(0);
  const [boostRequesting, setBoostRequesting] = useState(false);
  const [hasPendingBoost, setHasPendingBoost] = useState(false);

  // Listen for selectedLocation from MapScreen pin-drop
  useEffect(() => {
    if (route?.params?.selectedLocation) {
      setPinLocation(route.params.selectedLocation);
      setModalVisible(true);
      if (navigation.setParams) {
        navigation.setParams({ selectedLocation: undefined });
      }
    }
  }, [route?.params?.selectedLocation]);

  // Auth listener — deferred until navigation animation completes
  useEffect(() => {
    if (!currentUser) return;

    let unsubServices, unsubNotifs, unsubUser, unsubStats, unsubBoost;

    const interactionPromise = { cancel: () => {} }; (async () => {
      // 1. Services Listener
      const q = query(collection(db, 'professionals'), where('userId', '==', currentUser.uid));
      unsubServices = onSnapshot(q, (snapshot) => {
        const services = [];
        snapshot.forEach((doc) => services.push({ id: doc.id, ...doc.data() }));
        setMyServices(services);
      });

      // 2. Notification listener
      const notifQuery = query(
        collection(db, 'notifications'),
        where('targetUserId', '==', currentUser.uid),
        where('read', '==', false)
      );
      unsubNotifs = onSnapshot(notifQuery, (snapshot) => {
        const notifs = [];
        snapshot.forEach((doc) => notifs.push({ id: doc.id, ...doc.data() }));
        setNotifications(notifs);
      });

      // 3. User Profile Listener
      const userDocRef = doc(db, 'users', currentUser.uid);
      unsubUser = onSnapshot(userDocRef, (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          const info = {
            fullName: data.fullName || '',
            phoneNumber: data.phoneNumber || '',
            bio: data.bio || '',
            location: data.location || '',
            email: data.email || currentUser.email || '',
            region: data.region || '',
            city: data.city || '',
            favorites: data.favorites || [],
            clientRating: data.clientRating || 'New'
          };
          setUserData(info);
          setCoinBalance(data.coins || 0);
          if (!initialUserData) setInitialUserData(info);
          else setInitialUserData(prev => ({...prev, favorites: info.favorites}));

          // Restore avatar synchronization
          if (data.avatar) {
            setProfilePicture(data.avatar);
          }
        } else {
          // Fallback...
        }
      });

      // 4. Dynamic Stats Listener
      const bookingsQuery = query(
        collection(db, 'bookings'),
        where('proUserId', '==', currentUser.uid)
      );
      unsubStats = onSnapshot(bookingsQuery, (snapshot) => {
        const allBookings = [];
        snapshot.forEach(d => allBookings.push(d.data()));
        
        const completed = allBookings.filter(b => b.status === 'completed').length;
        const active = allBookings.filter(b => b.status === 'accepted' || b.status === 'pending').length;
        
        setProfileStats(prev => ({ ...prev, jobs: completed, active: active }));
      });

      // 5. Pending Boost Listener
      const boostQuery = query(
        collection(db, 'boostRequests'),
        where('userId', '==', currentUser.uid),
        where('status', '==', 'pending')
      );
      unsubBoost = onSnapshot(boostQuery, (snapshot) => {
        setHasPendingBoost(!snapshot.empty);
      });
    })();

    return () => {
      interactionPromise.cancel();
      if (unsubServices) unsubServices();
      if (unsubNotifs) unsubNotifs();
      if (unsubUser) unsubUser();
      if (unsubStats) unsubStats();
      if (typeof unsubBoost === 'function') unsubBoost();
    };
  }, [currentUser]);

  // Update rating based on services
  useEffect(() => {
    if (myServices.length > 0) {
      const ratings = myServices.map(s => parseFloat(s.rating) || 0).filter(r => r > 0);
      if (ratings.length > 0) {
        const avg = ratings.reduce((a, b) => a + b, 0) / ratings.length;
        setProfileStats(prev => ({ ...prev, rating: avg.toFixed(1) }));
      } else {
        setProfileStats(prev => ({ ...prev, rating: 'New' }));
      }
    }
  }, [myServices]);

  useEffect(() => {
    if (!initialUserData || !initialUserData.favorites || initialUserData.favorites.length === 0) {
      setFavoritePros([]);
      return;
    }
    const fetchFavs = async () => {
      try {
        // Only fetch the specific favorited pro documents — no full collection scan
        const favoriteIds = initialUserData.favorites.slice(0, 10); // Firestore 'in' limit is 10
        const { getDocs: gd, query: q2, collection: col2, where: wh } = await import('firebase/firestore');
        const snap = await gd(q2(col2(db, 'professionals'), wh('__name__', 'in', favoriteIds)));
        setFavoritePros(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error("Failed to load favorites", err);
      }
    };
    fetchFavs();
  }, [initialUserData?.favorites]);

  useEffect(() => {
    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', auth.currentUser?.uid || '')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      let count = 0;
      snapshot.forEach((doc) => {
        count += doc.data().unreadCounts?.[auth.currentUser?.uid] || 0;
      });
      setTotalUnread(count);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const unsubscribeCats = onSnapshot(collection(db, 'categories'), (snapshot) => {
      const fetchedCats = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        if (data.active !== false) {
          fetchedCats.push({ 
            label: `${data.emoji || '✨'} ${data.value}`, 
            value: data.value, 
            emoji: data.emoji 
          });
        }
      });
      if (fetchedCats.length > 0) {
        setCategories(fetchedCats);
      } else {
        setCategories(DEFAULT_CATEGORIES);
      }
    }, (error) => {
      console.error("Error fetching categories:", error);
    });
    return unsubscribeCats;
  }, []);

  const userName = currentUser?.displayName || 'Guest User';
  const userEmail = currentUser?.email || 'Not logged in';

  const handleLogout = () => {
    showAlert({
      type: 'warning',
      title: t('Sign Out', 'Déconnexion', 'تسجيل الخروج'),
      message: t('Are you sure you want to sign out?', 'Êtes-vous sûr de vouloir vous déconnecter?', 'هل أنت متأكد أنك تريد تسجيل الخروج؟'),
      buttons: [
        { text: t('Cancel', 'Annuler', 'إلغاء'), style: 'cancel' },
        {
          text: t('Sign Out', 'Déconnecter', 'خروج'),
          style: 'destructive',
          onPress: async () => {
            try {
              // Sign out first, then the onAuthStateChanged listener in App.tsx
              // will automatically reset to 'Auth' via the global navigationRef
              await signOut(auth);
            } catch (error) {
              // If signOut fails, force-navigate to Auth as a fallback
              try {
                if (navigationRef.isReady()) {
                  navigationRef.reset({ index: 0, routes: [{ name: 'Auth' }] });
                }
              } catch (_) {}
              showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: error.message, buttons: [{ text: 'OK' }] });
            }
          }
        }
      ]
    });
  };

  const handleImagePick = () => {
    setImageInputText(imageUrl);
    setShowImageInput(true);
  };

  const confirmImageUrl = () => {
    if (imageInputText.trim()) {
      setImageUrl(imageInputText.trim());
    }
    setShowImageInput(false);
  };

  const handlePickServiceImages = async () => {
    try {
    const { launchImageLibrary } = require('react-native-image-picker');
      const result = await launchImageLibrary({
        mediaType: 'photo',
        quality: 0.6,
        includeBase64: true,
        maxWidth: 600,
        maxHeight: 600,
        selectionLimit: 5,
      });

      if (!result.didCancel && result.assets && result.assets.length > 0) {
        const newImages = result.assets
          .filter(a => a.base64)
          .map(a => `data:${a.type || 'image/jpeg'};base64,${a.base64}`);
        setServiceImages(prev => [...prev, ...newImages].slice(0, 5));
      }
    } catch (err) {
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: t('Could not pick images', 'Impossible de sélectionner des images', 'تعذر اختيار الصور') + ': ' + err.message, buttons: [{ text: 'OK' }] });
    }
  };

  const handleRemoveServiceImage = (index) => {
    setServiceImages(prev => prev.filter((_, i) => i !== index));
  };

  const handleOpenMapPinDrop = () => {
    setModalVisible(false);
    navigation.navigate('Map', {
      mode: 'pinDrop',
      userRegion: userData.region || '',
      onSelectLocation: (loc) => {
        setPinLocation(loc);
        setModalVisible(true);
      }
    });
  };

  const handleAvatarPress = () => {
    showAlert({
      type: 'info',
      title: t('Profile Photo', 'Photo de profil', 'صورة الملف الشخصي'),
      message: t('What would you like to do?', 'Que voulez-vous faire?', 'ماذا تريد أن تفعل؟'),
      buttons: [
        { text: t('View', 'Voir', 'عرض'), onPress: () => setFullscreenImage(profilePicture) },
        { text: t('Change', 'Changer', 'تغيير'), onPress: handleChangeAvatar },
        { text: t('Cancel', 'Annuler', 'إلغاء'), style: 'cancel' },
      ]
    });
  };

  const handleChangeAvatar = async () => {
    const { launchImageLibrary } = require('react-native-image-picker');
    const result = await launchImageLibrary({
      mediaType: 'photo',
      quality: 0.85,         // High quality — was 0.4 (blurry)
      includeBase64: true,
      maxWidth: 800,         // Higher resolution — was 400
      maxHeight: 800,
    });

    if (!result.didCancel && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];
      if (!asset.base64) {
        showAlert({ type: 'error', title: t('Upload Error', "Erreur d'upload", 'خطأ في الرفع'), message: t('Could not read the image. Please try again.', "Impossible de lire l'image. Veuillez réessayer.", 'تعذر قراءة الصورة. يرجى المحاولة مرة أخرى.'), buttons: [{ text: 'OK' }] });
        return;
      }

      try {
        setUploadingAvatar(true);
        // Build a data URI — works everywhere without Firebase Storage
        const dataUri = `data:${asset.type || 'image/jpeg'};base64,${asset.base64}`;

        // 1. Save to users Firestore doc
        await setDoc(doc(db, 'users', currentUser.uid), { avatar: dataUri }, { merge: true });

        // 2. Update the `image` field on ALL the user's service listings (HomeScreen reads `image`)
        const servicesSnap = await getDocs(query(collection(db, 'professionals'), where('userId', '==', currentUser.uid)));
        const updateServicePromises = servicesSnap.docs.map(d =>
          updateDoc(doc(db, 'professionals', d.id), { avatar: dataUri, image: dataUri })
        );
        await Promise.all(updateServicePromises);

        // 3. Update participantAvatars in all chats involving this user (ChatListScreen reads this)
        const chatsSnap = await getDocs(query(collection(db, 'chats'), where('participants', 'array-contains', currentUser.uid)));
        const updateChatPromises = chatsSnap.docs.map(d =>
          updateDoc(doc(db, 'chats', d.id), { [`participantAvatars.${currentUser.uid}`]: dataUri })
        );
        await Promise.all(updateChatPromises);

        setProfilePicture(dataUri);
        showAlert({ type: 'success', title: t('Success', 'Succès', 'نجاح'), message: t('Profile picture updated everywhere!', 'Photo de profil mise à jour partout!', 'تم تحديث صورة الملف الشخصي في كل مكان!'), buttons: [{ text: 'OK' }] });
      } catch (err) {
        showAlert({ type: 'error', title: t('Upload Error', "Erreur d'upload", 'خطأ في الرفع'), message: err.message, buttons: [{ text: 'OK' }] });
      } finally {
        setUploadingAvatar(false);
      }
    }
  };

  const handlePublishService = async () => {
    if (!serviceName || !selectedCategory || !jobTitle || !location) {
      showAlert({ type: 'warning', title: t('Missing Fields', 'Champs manquants', 'حقول مفقودة'), message: t('Please fill in all required fields including a category.', 'Veuillez remplir tous les champs obligatoires y compris une catégorie.', 'يرجى ملء جميع الحقول المطلوبة بما في ذلك الفئة.'), buttons: [{ text: 'OK' }] });
      return;
    }

    setLoading(true);
    const timeoutId = setTimeout(() => {
      setLoading(false);
      console.warn('Publication timed out after 10s. Firestore might be offline.');
    }, 10000);

    try {
      // Use user's profile picture as default
      let finalImageUrl = profilePicture || 'https://randomuser.me/api/portraits/men/1.jpg';

      // Get location from map pin-drop or fallback
      let proLocation = pinLocation || { lat: 0, lng: 0 };

      // ── Security: Sanitize all user inputs before writing to Firestore ──
      const cleanLat = isValidCoordinate(Number(proLocation.lat), Number(proLocation.lng)) ? Number(proLocation.lat) : 0;
      const cleanLng = isValidCoordinate(Number(proLocation.lat), Number(proLocation.lng)) ? Number(proLocation.lng) : 0;

      const serviceData = {
        name: sanitizeName(serviceName),
        job: sanitizeText(jobTitle, 100),
        price: '',
        location: sanitizeText(location, 200),
        rating: 'New',
        category: selectedCategory,
        description: sanitizeDescription(description),
        image: finalImageUrl,
        serviceImages: serviceImages.slice(0, 5), // enforce max 5 images
        avatar: profilePicture || null,
        region: sanitizeText(userData.region || '', 100),
        city: sanitizeText(userData.city || '', 100),
        userId: currentUser?.uid || 'anonymous',
        lat: cleanLat,
        lng: cleanLng,
        createdAt: new Date().toISOString()
      };

      console.log('Attempting to save to "professionals":', serviceData);
      await addDoc(collection(db, 'professionals'), serviceData);
      console.log('Save successful.');

      clearTimeout(timeoutId);
      setLoading(false); // Clear loading before showing alert

      const finalizePublish = () => {
        setModalVisible(false);
        setServiceName('');
        setJobTitle('');
        setSelectedCategory('');
        setShowCategoryPicker(false);
        setHourlyPrice('');
        setLocation('');
        setDescription('');
        setImageUrl('');
        setImageInputText('');
        setShowImageInput(false);
        setServiceImages([]);
        setPinLocation(null);
      };

      if (myServices.length === 0 && (!userData || !userData.hasReceivedProviderBonus)) {
        try {
          await updateDoc(doc(db, 'users', currentUser.uid), {
            coins: increment(3),
            hasReceivedProviderBonus: true
          });
        } catch (e) {
          console.log('Failed to add bonus coins:', e);
        }
        showAlert({
          type: 'success',
          title: t('Bonus Unlocked! 🎉', 'Bonus Débloqué ! 🎉', 'تم فتح المكافأة! 🎉'),
          message: t(
            `Your service was published! As a new provider, you've received 3 Free Coins for your first bookings.`,
            `Service publié ! En tant que nouveau prestataire, vous avez reçu 3 Coins gratuits.`,
            `تم النشر! بصفتك مزودًا جديدًا، حصلت على 3 عملات مجانية لأول حجوزاتك.`
          ),
          buttons: [{ text: 'Awesome!', onPress: finalizePublish }]
        });
      } else {
        showAlert({
          type: 'success',
          title: t('Published!', 'Publié!', 'تم النشر!'),
          message: t(`Your service "${jobTitle}" (${selectedCategory}) has been published!`, `Votre service "${jobTitle}" (${selectedCategory}) a été publié!`, `تم نشر خدمتك "${jobTitle}" (${selectedCategory})!`),
          buttons: [{ text: 'OK', onPress: finalizePublish }]
        });
      }
    } catch (error) {
      clearTimeout(timeoutId);
      console.error('Publication error:', error);
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: error.message, buttons: [{ text: 'OK' }] });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteService = (serviceId, svcName) => {
    showAlert({
      type: 'error',
      title: t('Delete Service', 'Supprimer le service', 'حذف الخدمة'),
      message: t(`Are you sure you want to delete "${svcName}"? This cannot be undone.`, `Êtes-vous sûr de vouloir supprimer "${svcName}"? Cette action est irréversible.`, `هل أنت متأكد أنك تريد حذف "${svcName}"؟ لا يمكن التراجع عن هذا الإجراء.`),
      buttons: [
        { text: t('Cancel', 'Annuler', 'إلغاء'), style: 'cancel' },
        {
          text: t('Delete', 'Supprimer', 'حذف'),
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);

              // Auto-cancel associated pending and accepted bookings
              // ⚠️ Must include proUserId in WHERE — security rules check proUserId == auth.uid
              // Queries without this field fail with permission-denied at the Firestore level.
              const bookingsQ = query(
                collection(db, 'bookings'),
                where('proId', '==', serviceId),
                where('proUserId', '==', currentUser.uid)
              );
              const bookingsSnap = await getDocs(bookingsQ);
              const cancelPromises = [];

              bookingsSnap.forEach(bDoc => {
                const bData = bDoc.data();
                if (bData.status === 'pending' || bData.status === 'accepted') {
                  // Cancel the booking
                  cancelPromises.push(updateDoc(doc(db, 'bookings', bDoc.id), { status: 'cancelled_by_pro' }));

                  if (bData.userId) {
                    const cancelMsg = `Votre réservation a été annulée car le prestataire ${currentUser?.displayName || ''} a supprimé ce service.`;

                    // In-app Firestore notification
                    cancelPromises.push(addDoc(collection(db, 'notifications'), {
                      targetUserId: bData.userId,
                      type: 'booking_cancelled',
                      message: cancelMsg,
                      read: false,
                      createdAt: new Date().toISOString(),
                      bookingId: bDoc.id
                    }));

                    // Push notification
                    cancelPromises.push(
                      notificationService.sendVercelPush(
                        db,
                        bData.userId,
                        'Réservation annulée',
                        cancelMsg,
                        { type: 'booking_cancelled' }
                      ).catch(err => console.log('Push err:', err.message))
                    );
                  }
                }
              });

              if (cancelPromises.length > 0) {
                await Promise.all(cancelPromises);
              }

              // Delete the service itself
              await deleteDoc(doc(db, 'professionals', serviceId));
              
              showAlert({ type: 'success', title: t('Deleted', 'Supprimé', 'تم الحذف'), message: t('Your service has been successfully removed and pending bookings cancelled.', 'Votre service a été supprimé et les réservations en attente annulées.', 'تم حذف خدمتك بنجاح وإلغاء الحجوزات المعلقة.'), buttons: [{ text: 'OK' }] });
            } catch (error) {
              showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: t('Could not delete service: ', 'Impossible de supprimer le service: ', 'تعذر حذف الخدمة: ') + error.message, buttons: [{ text: 'OK' }] });
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    });
  };

  const handleBookingAction = async (notif, newStatus) => {
    try {
      setLoading(true);
      // 1. Update booking status
      if (notif.bookingId) {
        await updateDoc(doc(db, 'bookings', notif.bookingId), { status: newStatus });
      }

      // 2. Notify client
      if (notif.bookingData?.userId) {
        const messageBody = `${userName} a ${newStatus === 'accepted' ? 'accepté' : 'refusé'} votre demande de service.`;
        await addDoc(collection(db, 'notifications'), {
          targetUserId: notif.bookingData.userId,
          type: 'booking_response',
          message: messageBody,
          read: false,
          createdAt: new Date().toISOString()
        });

        // Trigger Push Notification
        await notificationService.sendVercelPush(
          db,
          notif.bookingData.userId,
          'Mise à jour de réservation',
          messageBody,
          { type: 'booking_response' }
        );
      }

      // 3. Mark all related notifications as read (Global Sync)
      const syncQuery = query(
        collection(db, 'notifications'),
        where('bookingId', '==', notif.bookingId),
        where('read', '==', false)
      );
      const syncSnap = await getDocs(syncQuery);
      for (const d of syncSnap.docs) {
        await updateDoc(doc(db, 'notifications', d.id), { read: true });
      }

      showAlert({
        type: newStatus === 'accepted' ? 'success' : 'warning',
        title: newStatus === 'accepted' ? t('Accepted', 'Accepté', 'تم القبول') : t('Rejected', 'Refusé', 'تم الرفض'),
        message: t(`Booking ${newStatus}. Client has been notified.`, `Réservation ${newStatus}. Le client a été notifié.`, `تم ${newStatus === 'accepted' ? 'قبول' : 'رفض'} الحجز. تم إعلام العميل.`),
        buttons: [{ text: 'OK' }]
      });
    } catch (error) {
      console.error("Action error:", error);
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: t('Could not complete action: ', 'Impossible de compléter l\'action: ', 'تعذر إكمال الإجراء: ') + error.message, buttons: [{ text: 'OK' }] });
    } finally {
      setLoading(false);
    }
  };

  const handleShowNotifications = () => {
    setNotifModalVisible(true);
  };

  const handleSavePersonalInfo = async () => {
    // If nothing changed, just close
    const isDirty = initialUserData && JSON.stringify(userData) !== JSON.stringify(initialUserData);
    if (!isDirty) {
      setPersonalInfoModalVisible(false);
      return;
    }

    if (!userData.fullName.trim()) {
      showAlert({ type: 'warning', title: t('Required', 'Requis', 'مطلوب'), message: t('Full Name is required.', 'Le nom complet est requis.', 'الاسم الكامل مطلوب.'), buttons: [{ text: 'OK' }] });
      return;
    }

    setSavingInfo(true);
    try {
      const userRef = doc(db, 'users', currentUser.uid);
      // ── Security: Sanitize personal info fields ──
      await setDoc(userRef, {
        fullName: sanitizeName(userData.fullName),
        phoneNumber: sanitizeText(userData.phoneNumber || '', 20),
        bio: sanitizeDescription(userData.bio || ''),
        location: sanitizeText(userData.location || '', 200),
        email: userData.email, // email is not user-editable in UI
        region: sanitizeText(userData.region || '', 100),
        city: sanitizeText(userData.city || '', 100),
        uid: currentUser.uid,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      // Update initial state after successful save
      setInitialUserData(userData);

      // Also update Firebase Auth profile name
      if (userData.fullName !== currentUser.displayName) {
        await updateProfile(currentUser, { displayName: userData.fullName });
      }

      showAlert({ type: 'success', title: t('Success', 'Succès', 'نجاح'), message: t('Your personal information has been updated!', 'Vos informations personnelles ont été mises à jour!', 'تم تحديث معلوماتك الشخصية!'), buttons: [{ text: 'OK', onPress: () => setPersonalInfoModalVisible(false) }] });
    } catch (error) {
      console.error("Error updating profile:", error);
      showAlert({ type: 'error', title: t('Error', 'Erreur', 'خطأ'), message: t('Failed to update profile: ', 'Échec de la mise à jour du profil: ', 'فشل تحديث الملف الشخصي: ') + error.message, buttons: [{ text: 'OK' }] });
    } finally {
      setSavingInfo(false);
    }
  };

  const handleBoostRequest = () => {
    if (myServices.length === 0) {
      showAlert({
        type: 'warning',
        title: t('No Service', 'Aucun service', 'لا توجد خدمة'),
        message: t('Please add a service first before requesting a boost.', 'Veuillez ajouter un service avant de demander un boost.', 'يرجى إضافة خدمة أولاً قبل طلب التعزيز.'),
        buttons: [{ text: 'OK' }]
      });
      return;
    }

    if (hasPendingBoost) {
      showAlert({
        type: 'info',
        title: t('Pending Boost', 'Boost en attente', 'تعزيز قيد الانتظار'),
        message: t('You already have a pending boost request. Please wait for admin approval.', 'Vous avez déjà une demande de boost en attente.', 'لديك بالفعل طلب تعزيز قيد الانتظار. يرجى انتظار الموافقة.'),
        buttons: [{ text: 'OK' }]
      });
      return;
    }
    
    if (coinBalance < 10) {
      showAlert({
        type: 'warning',
        title: t('Insufficient Coins', 'Pièces insuffisantes', 'عملات غير كافية'),
        message: t('You need 10 coins to request a profile boost. Please recharge your balance.', 'Vous avez besoin de 10 pièces pour demander un boost. Veuillez recharger votre solde.', 'تحتاج إلى 10 عملات لطلب التعزيز. يرجى شحن رصيدك.'),
        buttons: [{ text: 'OK' }]
      });
      return;
    }

    showAlert({
      type: 'info',
      title: t('Boost My Visibility', 'Booster ma visibilité', 'تعزيز ظهوري'),
      message: t(
        'Request a profile boost for 10 coins? The admin will review it. If approved, you will appear at the top of search results for 7 days. If rejected, your coins will be refunded.',
        'Demander un boost pour 10 pièces ? Si approuvé, vous serez en tête des résultats pendant 7 jours. Si rejeté, vos pièces seront remboursées.',
        'طلب تعزيز بـ 10 عملات؟ سيتم مراجعته. إذا تمت الموافقة، ستظهر في الأعلى لمدة 7 أيام. إذا رُفض، ستُسترد عملاتك.'
      ),
      buttons: [
        { text: t('Cancel', 'Annuler', 'إلغاء'), style: 'cancel' },
        {
          text: t('Send Request', 'Envoyer la demande', 'إرسال الطلب'),
          onPress: async () => {
            try {
              setBoostRequesting(true);
              
              // 1. Deduct 10 coins from user balance immediately
              await updateDoc(doc(db, 'users', currentUser.uid), {
                coins: increment(-10)
              });

              // 2. Log the transaction as pending in boostRequests for admin to approve
              await addDoc(collection(db, 'boostRequests'), {
                userId: currentUser.uid,
                userName: userData.fullName || currentUser.displayName || currentUser.email,
                userEmail: currentUser.email,
                serviceName: myServices[0]?.name || myServices[0]?.job || 'Service',
                serviceId: myServices[0]?.id || '',
                amount: 10,
                currency: 'coins',
                status: 'pending',
                createdAt: new Date().toISOString(),
              });

              showAlert({
                type: 'success',
                title: t('Request Sent! ⏳', 'Demande Envoyée ! ⏳', 'تم إرسال الطلب! ⏳'),
                message: t('Your boost request has been sent for admin approval. You will be notified once activated.', 'Votre demande a été envoyée pour approbation.', 'تم إرسال طلبك للموافقة. سيتم إعلامك عند تفعيله.'),
                buttons: [{ text: 'OK' }]
              });
            } catch (err) {
              showAlert({ type: 'error', title: 'Error', message: err.message, buttons: [{ text: 'OK' }] });
            } finally {
              setBoostRequesting(false);
            }
          }
        }
      ]
    });
  };

  const handleViewMyProfile = () => {
    if (myServices.length === 0) {
      Alert.alert(
        t('No Service Yet', 'Pas encore de service', 'لا توجد خدمة بعد'),
        t('Add a service first to view your public profile.', 'Ajoutez un service pour voir votre profil public.', 'أضف خدمة أولاً لعرض ملفك الشخصي العام.')
      );
      return;
    }
    navigation.navigate('ProfileDetail', { pro: myServices[0] });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.headerBg} />
      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false} removeClippedSubviews={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 110 }}>

        {/* VIBRANT HEADER OVERLAY */}
        <View style={[styles.headerBackground, { backgroundColor: colors.headerBg }]}>
          <SafeAreaView edges={['top']} />
          <View style={styles.headerContent}>
            <Text style={[styles.headerTitle, { color: colors.headerText }]}>{t('Profile', 'Profil', 'الملف الشخصي')}</Text>
          </View>
        </View>

        {/* FLOATING PROFILE CARD & STATS */}
        <View style={[styles.profileCard, { backgroundColor: colors.card }]}>
          <TouchableOpacity
            style={styles.avatarWrapper}
            onPress={handleAvatarPress}
            disabled={uploadingAvatar}
          >
            <Image
              source={{ uri: profilePicture }}
              style={styles.avatar}
            />
            {uploadingAvatar ? (
               <View style={[styles.editBadge, { backgroundColor: 'transparent' }]}><ActivityIndicator size="small" color="#3b82f6" /></View>
            ) : (
               <View style={styles.editBadge}>
                 <Settings size={16} color="#fff" />
               </View>
            )}
          </TouchableOpacity>
          <Text style={[styles.userName, { color: colors.text }]}>{userName}</Text>
          <Text style={[styles.userEmail, { color: colors.textSecondary }]}>{userEmail}</Text>
          
          {userData?.clientRating !== 'New' && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8, backgroundColor: '#fef3c7', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 }}>
                  <Text style={{ fontSize: 13, fontWeight: 'bold', color: '#d97706' }}>⭐ {userData.clientRating} {t('Client Rating', 'Note Client', 'تقييم العميل')}</Text>
              </View>
          )}

          {/* Quick Stats Dashboard */}
          <View style={[styles.statsContainer, { backgroundColor: colors.surface }]}>
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: colors.text }]}>⭐ {profileStats.rating}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{t('Rating', 'Note', 'تقييم')}</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: colors.text }]}>💼 {profileStats.jobs}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{t('Completed', 'Terminé', 'مكتمل')}</Text>
            </View>
            <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: colors.text }]}>🚀 {profileStats.active}</Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{t('Active', 'Actif', 'نشط')}</Text>
            </View>
          </View>
        </View>

        {/* COINS BALANCE CARD */}
        <View style={styles.menuSection}>
          <TouchableOpacity
            style={styles.coinsCard}
            onPress={() => navigation.navigate('Recharge')}
            activeOpacity={0.8}
          >
            <View style={styles.coinsLeft}>
              <Text style={styles.coinsEmoji}>🪙</Text>
              <View>
                <Text style={styles.coinsLabel}>{t('My Coins', 'Mes Coins', 'عملاتي')}</Text>
                <Text style={styles.coinsValue}>{coinBalance} <Text style={styles.coinsCurrency}>Coins</Text></Text>
              </View>
            </View>
            <View style={styles.rechargeBtn}>
              <Text style={styles.rechargeBtnText}>{t('Recharge', 'Recharger', 'شحن')}</Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* SECTION : AJOUT DE SERVICE */}
        <View style={styles.menuSection}>
          <Text style={[styles.menuTitle, { color: colors.textSecondary }]}>{t('Service Provider', 'Prestataire de service', 'مقدم الخدمة')}</Text>
          <View style={[styles.menuGroup, { backgroundColor: colors.card }]}>
            {myServices.map((service, index) => (
              <View key={service.id}>
                <TouchableOpacity
                  style={styles.groupedMenuItem}
                  onPress={() => navigation.navigate('ProfileDetail', { pro: service })}
                >
                  <View style={styles.menuLeft}>
                    <TouchableOpacity onPress={() => setFullscreenImage(service.avatar || service.image || 'https://randomuser.me/api/portraits/men/1.jpg')}>
                    <Image source={{ uri: service.avatar || service.image || 'https://randomuser.me/api/portraits/men/1.jpg' }} style={styles.serviceImage} />
                  </TouchableOpacity>
                    <View style={{ marginLeft: 15, flex: 1 }}>
                      <Text style={[styles.menuText, { color: colors.text }]}>{service.name}</Text>
                      <Text style={[styles.serviceJobText, { color: colors.textSecondary }]}>{service.job}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TouchableOpacity
                      onPress={() => handleDeleteService(service.id, service.job || service.name)}
                      style={styles.deleteBtn}
                    >
                      <Trash2 size={16} color="#ef4444" />
                    </TouchableOpacity>
                    <ChevronRight size={20} color="#cbd5e1" />
                  </View>
                </TouchableOpacity>
                <View style={[styles.menuDivider, { backgroundColor: colors.divider }]} />
              </View>
            ))}

            <TouchableOpacity
              style={styles.groupedMenuItem}
              onPress={() => {
                // Auto-fill from user profile data
                if (!serviceName && userData.fullName) setServiceName(userData.fullName);
                if (!location && (userData.city || userData.location)) setLocation(userData.city || userData.location);
                setModalVisible(true);
              }}
            >
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#eff6ff' }]}>
                  <PlusCircle size={22} color="#3b82f6" />
                </View>
                <Text style={[styles.menuText, { color: '#3b82f6', fontWeight: '700' }]}>{myServices.length > 0 ? t("Add Another Service", "Ajouter un autre service", "إضافة خدمة أخرى") : t("Add Your Service", "Ajoutez votre service", "أضف خدمتك")}</Text>
              </View>
              <ChevronRight size={20} color="#cbd5e1" />
            </TouchableOpacity>
          </View>

          {/* BOOST CARD */}
          {myServices.length > 0 && (() => {
            const isBoostActive = myServices[0].boostedUntil && new Date(myServices[0].boostedUntil) > new Date();
            let daysLeft = 0;
            if (isBoostActive) {
              const diffTime = Math.abs(new Date(myServices[0].boostedUntil) - new Date());
              daysLeft = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
            }

            return (
              <TouchableOpacity
                style={[
                  styles.boostCard,
                  (boostRequesting || hasPendingBoost || isBoostActive) && { opacity: 0.8 },
                  isBoostActive && { backgroundColor: '#10b981' } // Emerald green for active
                ]}
                onPress={handleBoostRequest}
                disabled={boostRequesting || hasPendingBoost || isBoostActive}
                activeOpacity={0.85}
              >
                <View style={styles.boostLeft}>
                  <Text style={styles.boostEmoji}>{isBoostActive ? '🔥' : '🚀'}</Text>
                  <View>
                    <Text style={styles.boostTitle}>
                      {isBoostActive ? t('Boost Active', 'Boost Actif', 'التعزيز نشط') : 
                       hasPendingBoost ? t('Boost Pending', 'Boost en attente', 'التعزيز قيد الانتظار') : 
                       t('Boost My Visibility', 'Booster ma visibilité', 'تعزيز ظهوري')}
                    </Text>
                    <Text style={styles.boostSubtitle}>
                      {isBoostActive ? t(`${daysLeft} days remaining`, `${daysLeft} jours restants`, `متبقي ${daysLeft} أيام`) : 
                       hasPendingBoost ? t('Waiting for admin approval', 'En attente d\'approbation', 'في انتظار موافقة المشرف') : 
                       t('Appear first in search results • 10 Coins', 'Apparaître en premier • 10 Pièces', 'اظهر أولاً في البحث • 10 عملات')}
                    </Text>
                  </View>
                </View>
                {boostRequesting
                  ? <ActivityIndicator color="#fff" size="small" />
                  : isBoostActive ? <Check size={20} color="#fff" /> : 
                    hasPendingBoost ? <Clock size={20} color="#fff" /> : <Zap size={20} color="#fff" fill="#fff" />}
              </TouchableOpacity>
            );
          })()}
        </View>

        {/* YOUR FAVORITES */}
        {favoritePros.length > 0 && (
          <View style={[styles.menuSection, { marginBottom: 25 }]}>
            <View style={styles.menuTitleRow}>
              <Text style={styles.menuTitle}>{t('Your Favorites', 'Vos Favoris', 'المفضلة لديك')}</Text>
              <Heart size={16} color="#ef4444" fill="#ef4444" />
            </View>
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: 20 }}
              style={{ marginHorizontal: -20 }}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
              data={favoritePros}
              keyExtractor={(item) => item.id}
              renderItem={({ item: fav }) => (
                <TouchableOpacity
                  style={styles.favoriteCard}
                  onPress={() => navigation.navigate('ProfileDetail', { pro: fav })}
                >
                  <View style={styles.favoriteImageContainer}>
                    <Image source={{ uri: fav.image || 'https://randomuser.me/api/portraits/lego/1.jpg' }} style={styles.favoriteImage} />
                    <View style={styles.favoriteHeartBadge}>
                      <Heart size={10} color="#ef4444" fill="#ef4444" />
                    </View>
                  </View>
                  <Text style={styles.favoriteName} numberOfLines={1}>{fav.name}</Text>
                  <Text style={styles.favoriteJob} numberOfLines={1}>{fav.job}</Text>
                </TouchableOpacity>
              )}
            />
          </View>
        )}

        {/* PARAMÈTRES DE COMPTE CLASSIC */}
        <View style={styles.menuSection}>
          <Text style={[styles.menuTitle, { color: colors.textSecondary }]}>{t('Account Settings', 'Paramètres du compte', 'إعدادات الحساب')}</Text>
          <View style={[styles.menuGroup, { backgroundColor: colors.card }]}>
            <TouchableOpacity 
              style={styles.groupedMenuItem} 
              onPress={() => {
                setInitialUserData(userData);
                setPersonalInfoModalVisible(true);
              }}
            >
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#f1f5f9' }]}>
                  <UserIcon size={22} color="#475569" />
                </View>
                <Text style={[styles.menuText, { color: colors.text }]}>{t('Personal Information', 'Informations personnelles', 'المعلومات الشخصية')}</Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <View style={[styles.menuDivider, { backgroundColor: colors.divider }]} />

            <TouchableOpacity style={styles.groupedMenuItem} onPress={handleViewMyProfile}>
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#e0f2fe' }]}>
                  <UserIcon size={22} color="#0284c7" />
                </View>
                <Text style={[styles.menuText, { color: colors.text }]}>{t('View My Profile', 'Voir mon profil', 'عرض ملفي الشخصي')}</Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <View style={[styles.menuDivider, { backgroundColor: colors.divider }]} />

            <TouchableOpacity style={styles.groupedMenuItem} onPress={() => navigation.navigate('ClientBookings')}>
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#e0f2fe' }]}>
                  <Briefcase size={22} color="#0284c7" />
                </View>
                <Text style={[styles.menuText, { color: colors.text }]}>{t('Bookings', 'Réservations', 'الحجوزات')}</Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <View style={[styles.menuDivider, { backgroundColor: colors.divider }]} />

            <TouchableOpacity style={styles.groupedMenuItem} onPress={() => navigation.navigate('Refund')}>
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#fef3c7' }]}>
                  <RefreshCw size={22} color="#d97706" />
                </View>
                <Text style={[styles.menuText, { color: colors.text }]}>{t('Refund Requests', 'Demandes de remboursement', 'طلبات الاسترجاع')}</Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <View style={[styles.menuDivider, { backgroundColor: colors.divider }]} />

            <TouchableOpacity style={styles.groupedMenuItem} onPress={() => setLanguageModalVisible(true)}>
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: isDark ? '#2d2a18' : '#fef3c7' }]}>
                  <Globe size={22} color="#d97706" />
                </View>
                <Text style={[styles.menuText, { color: colors.text }]}>{t('Language Settings', 'Paramètres de langue', 'إعدادات اللغة')}</Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </TouchableOpacity>

            <View style={[styles.menuDivider, { backgroundColor: colors.divider }]} />

            <TouchableOpacity style={styles.groupedMenuItem} onPress={handleShowNotifications}>
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#fdf2f8' }]}>
                  <Bell size={22} color="#ec4899" />
                  {notifications.length > 0 && <View style={styles.notifBadge} />}
                </View>
                <Text style={[styles.menuText, { color: colors.text }]}>{t('Notifications', 'Notifications', 'الإشعارات')}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {notifications.length > 0 && (
                  <View style={styles.activeNotifCount}>
                    <Text style={styles.activeNotifCountText}>{notifications.length}</Text>
                  </View>
                )}
                <ChevronRight size={20} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
            <View style={[styles.menuDivider, { backgroundColor: colors.divider }]} />

            <TouchableOpacity
              style={styles.groupedMenuItem}
              onPress={() => Linking.openURL('mailto:support@sna3i.com?subject=Support Request')}
            >
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: '#f0fdf4' }]}>
                  <MessageCircle size={22} color="#16a34a" />
                </View>
                <Text style={[styles.menuText, { color: colors.text }]}>{t('Contact Us', 'Contactez-nous', 'اتصل بنا')}</Text>
              </View>
              <ChevronRight size={20} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        </View>

        {/* DÉCONNEXION */}
        <View style={[styles.menuSection, { marginBottom: 30 }]}>
          <View style={styles.menuGroup}>
            <TouchableOpacity style={styles.groupedMenuItem} onPress={handleLogout}>
              <View style={styles.menuLeft}>
                <View style={[styles.iconBox, { backgroundColor: isDark ? '#2d1515' : '#fef2f2' }]}>
                  <LogOut size={22} color="#ef4444" />
                </View>
                <Text style={[styles.menuText, { color: '#ef4444', fontWeight: '700' }]}>{t('Logout', 'Déconnexion', 'تسجيل خروج')}</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>

      </ScrollView>

      {/* MODAL : FORMULAIRE D'AJOUT DE SERVICE */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.border }]} />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('List Your Service', 'Lister votre service', 'أضف خدمتك')}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={[styles.closeBtn, { backgroundColor: colors.surface }]}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Full Name / Business Name', 'Nom complet / Nom commercial', 'الاسم الكامل / اسم العمل')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text }]}
                placeholder="e.g. Alex Plumber"
                placeholderTextColor={colors.textMuted}
                value={serviceName}
                onChangeText={setServiceName}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Category', 'Catégorie', 'الفئة')} <Text style={{ color: '#ef4444' }}>*</Text></Text>
              <TouchableOpacity
                style={[styles.input, styles.categorySelector]}
                onPress={() => setShowCategoryPicker(v => !v)}
              >
                <Text style={[styles.input, !selectedCategory && { color: colors.textMuted }]}>
                  {selectedCategory 
                  ? categories.find(c => c.value === selectedCategory)?.label || selectedCategory
                  : t('Select Category', 'Sélectionner une catégorie', 'اختر الفئة')}
                </Text>
                <ChevronDown size={18} color="#94a3b8" />
              </TouchableOpacity>
              {showCategoryPicker && (
                <View style={[styles.pickerContainer, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                  <ScrollView nestedScrollEnabled style={{ maxHeight: 250 }}>
                    {categories.map(cat => (
                      <TouchableOpacity
                        key={cat.value}
                        style={[styles.categoryOption, selectedCategory === cat.value && styles.categoryOptionSelected]}
                        onPress={() => { setSelectedCategory(cat.value); setShowCategoryPicker(false); }}
                      >
                        <Text style={[styles.categoryOptionText, selectedCategory === cat.value && { color: '#2563eb', fontWeight: '700' }]}>
                          {cat.label}
                        </Text>
                        {selectedCategory === cat.value && <Text style={{ color: '#2563eb' }}>✓</Text>}
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Job Title (specific role)', 'Titre du poste (rôle spécifique)', 'المسمى الوظيفي (الدور المحدد)')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text }]}
                placeholder="e.g. Professional Plumber"
                placeholderTextColor={colors.textMuted}
                value={jobTitle}
                onChangeText={setJobTitle}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Location (City or District)', 'Localisation (Ville ou Quartier)', 'الموقع (المدينة أو الحي)')}</Text>
              <View style={styles.inputWithIconContainer}>
                <MapPin size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1, paddingLeft: 45 }]}
                  placeholder="e.g. Mahdia Ville"
                  value={location}
                  onChangeText={setLocation}
                />
              </View>

              {/* Map Pin-Drop Button */}
              <TouchableOpacity style={styles.mapPickBtn} onPress={handleOpenMapPinDrop}>
                <MapPin size={18} color="#2563eb" />
                <Text style={styles.mapPickBtnText}>
                  {pinLocation
                    ? `📍 Location set (${pinLocation.lat.toFixed(4)}, ${pinLocation.lng.toFixed(4)})`
                    : '📍 Choose exact location on Map'}
                </Text>
              </TouchableOpacity>

              <Text style={styles.label}>Service Photos (up to 5)</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 15 }}
                removeClippedSubviews={false}
                keyboardShouldPersistTaps="handled"
              >
                {serviceImages.map((img, idx) => (
                  <View key={'svcimg_' + idx} style={styles.serviceImageThumb}>
                    <Image source={{ uri: img }} style={styles.serviceImageThumbImg} />
                    <TouchableOpacity
                      style={styles.serviceImageRemoveBtn}
                      onPress={() => handleRemoveServiceImage(idx)}
                    >
                      <X size={14} color="#fff" />
                    </TouchableOpacity>
                  </View>
                ))}
                {serviceImages.length < 5 && (
                  <TouchableOpacity style={styles.serviceImageAddBtn} onPress={handlePickServiceImages}>
                    <PlusCircle size={28} color="#3b82f6" />
                    <Text style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>Add Photo</Text>
                  </TouchableOpacity>
                )}
              </ScrollView>

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('About Your Service', 'À propos de votre service', 'حول خدمتك')}</Text>
              <TextInput
                style={[styles.input, { height: 100, backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text }]}
                placeholder={t('Describe your experience and services...', 'Décrivez votre expérience et vos services...', 'صف تجربتك وخدماتك...')}
                placeholderTextColor={colors.textMuted}
                multiline
                textAlignVertical="top"
                value={description}
                onChangeText={setDescription}
              />

              <TouchableOpacity style={styles.publishBtn} onPress={handlePublishService} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.publishBtnText}>{t('Publish My Service', 'Publier mon service', 'نشر خدمتي')}</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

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

      {/* MODAL : INFORMATIONS PERSONNELLES */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={personalInfoModalVisible}
        onRequestClose={() => setPersonalInfoModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <View style={[styles.dragHandle, { backgroundColor: colors.border }]} />
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>{t('Personal Information', 'Informations personnelles', 'المعلومات الشخصية')}</Text>
              <TouchableOpacity onPress={() => setPersonalInfoModalVisible(false)} style={[styles.closeBtn, { backgroundColor: colors.surface }]}>
                <X size={20} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Full Name', 'Nom complet', 'الاسم الكامل')}</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text }]}
                placeholder="Ex: John Doe"
                placeholderTextColor={colors.textMuted}
                value={userData.fullName}
                onChangeText={(txt) => setUserData({ ...userData, fullName: txt })}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Email Address', 'Adresse email', 'البريد الإلكتروني')}</Text>
              <View style={styles.inputWithIconContainer}>
                <Mail size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1, paddingLeft: 45, color: '#94a3b8' }]}
                  placeholder="Ex: john@example.com"
                  editable={false}
                  value={userData.email}
                />
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Phone Number', 'Numéro de téléphone', 'رقم الهاتف')}</Text>
              <View style={styles.inputWithIconContainer}>
                <Phone size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1, paddingLeft: 45 }]}
                  placeholder="Ex: +33 6 12 34 56 78"
                  keyboardType="phone-pad"
                  value={userData.phoneNumber}
                  onChangeText={(txt) => setUserData({ ...userData, phoneNumber: txt })}
                />
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Location', 'Localisation', 'الموقع')}</Text>
              <View style={styles.inputWithIconContainer}>
                <MapPin size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1, paddingLeft: 45 }]}
                  placeholder="Ex: Sousse, Tunisia"
                  value={userData.location}
                  onChangeText={(txt) => setUserData({ ...userData, location: txt })}
                />
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Region (Governorate)', 'Région (Gouvernorat)', 'المنطقة (الولاية)')}</Text>
              <TouchableOpacity
                style={[styles.input, styles.categorySelector]}
                onPress={() => { setShowRegionPicker(v => !v); setShowCityPicker(false); }}
              >
                <Text style={{ color: userData.region ? '#1e293b' : '#94a3b8', fontSize: 16, flex: 1 }}>
                  {userData.region || 'Select your region...'}
                </Text>
                <ChevronDown size={18} color="#94a3b8" />
              </TouchableOpacity>
              {showRegionPicker && (
                <ScrollView style={{ maxHeight: 200, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', marginTop: -10, marginBottom: 15 }} nestedScrollEnabled>
                  {Object.keys(REGIONS).map(r => (
                    <TouchableOpacity
                      key={r}
                      style={{ padding: 15, backgroundColor: userData.region === r ? '#eff6ff' : 'transparent', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}
                      onPress={() => { setUserData({ ...userData, region: r, city: '' }); setShowRegionPicker(false); }}
                    >
                      <Text style={{ fontSize: 15, color: userData.region === r ? '#2563eb' : '#334155', fontWeight: userData.region === r ? '700' : '400' }}>{r}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              )}

              {userData.region !== '' && (
                <>
                  <Text style={styles.label}>City / Delegation</Text>
                  <TouchableOpacity
                    style={[styles.input, styles.categorySelector]}
                    onPress={() => { setShowCityPicker(v => !v); setShowRegionPicker(false); }}
                  >
                    <Text style={{ color: userData.city ? '#1e293b' : '#94a3b8', fontSize: 16, flex: 1 }}>
                      {userData.city || 'Select your city...'}
                    </Text>
                    <ChevronDown size={18} color="#94a3b8" />
                  </TouchableOpacity>
                  {showCityPicker && (
                    <ScrollView style={{ maxHeight: 200, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', marginTop: -10, marginBottom: 15 }} nestedScrollEnabled>
                      {(REGIONS[userData.region] || []).map(c => (
                        <TouchableOpacity
                          key={c}
                          style={{ padding: 15, backgroundColor: userData.city === c ? '#eff6ff' : 'transparent', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' }}
                          onPress={() => { setUserData({ ...userData, city: c }); setShowCityPicker(false); }}
                        >
                          <Text style={{ fontSize: 15, color: userData.city === c ? '#2563eb' : '#334155', fontWeight: userData.city === c ? '700' : '400' }}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}
                </>
              )}

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('Bio / Description', 'Bio / Description', 'السيرة الذاتية / الوصف')}</Text>
              <TextInput
                style={[styles.input, { height: 100, backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text }]}
                placeholder={t('Tell us about yourself...', 'Parlez-nous de vous...', 'أخبرنا عن نفسك...')}
                placeholderTextColor={colors.textMuted}
                multiline
                textAlignVertical="top"
                value={userData.bio}
                onChangeText={(txt) => setUserData({ ...userData, bio: txt })}
              />

              <TouchableOpacity 
                style={[
                  styles.publishBtn, 
                  { 
                    backgroundColor: (initialUserData && JSON.stringify(userData) !== JSON.stringify(initialUserData)) ? '#10b981' : '#64748b' 
                  }
                ]} 
                onPress={handleSavePersonalInfo} 
                disabled={savingInfo}
              >
                {savingInfo ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.publishBtnText}>
                    {(initialUserData && JSON.stringify(userData) !== JSON.stringify(initialUserData)) ? t('Save Changes', 'Enregistrer', 'حفظ التغييرات') : t('Close', 'Fermer', 'إغلاق')}
                  </Text>
                )}
              </TouchableOpacity>
              
              <View style={{ height: 20 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {AlertComponent}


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

      {/* MODAL : SÉLECTION DE LANGUE */}
      <Modal visible={languageModalVisible} transparent animationType="fade" onRequestClose={() => setLanguageModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.5)', justifyContent: 'center', alignItems: 'center' }}>
          <View style={{ width: '85%', backgroundColor: colors.card, borderRadius: 24, overflow: 'hidden' }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text }}>{t('Select Language', 'Choisir la langue', 'اختر اللغة')}</Text>
              <TouchableOpacity onPress={() => setLanguageModalVisible(false)} style={[styles.closeBtn, { backgroundColor: colors.surface }]}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            {[{ code: 'en', label: 'English 🇬🇧' }, { code: 'fr', label: 'Français 🇫🇷' }, { code: 'ar', label: 'العربية 🇹🇳' }].map((lang, idx, arr) => (
              <TouchableOpacity
                key={lang.code}
                style={{ padding: 20, borderBottomWidth: idx < arr.length - 1 ? 1 : 0, borderBottomColor: colors.border, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: language === lang.code ? colors.accentLight : 'transparent' }}
                onPress={() => { changeLanguage(lang.code); setLanguageModalVisible(false); }}
              >
                <Text style={{ fontSize: 16, fontWeight: '600', color: language === lang.code ? colors.accent : colors.text }}>{lang.label}</Text>
                {language === lang.code && <Check size={20} color={colors.accent} />}
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </Modal>

    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBackground: { backgroundColor: '#2563eb', paddingTop: 20, paddingBottom: 60, paddingHorizontal: 20, borderBottomLeftRadius: 40, borderBottomRightRadius: 40 },
  headerContent: { alignItems: 'center', marginVertical: 10 },
  headerTitle: { color: '#ffffff', fontSize: 20, fontWeight: '700', letterSpacing: 0.5 },
  
  profileCard: { backgroundColor: '#ffffff', marginHorizontal: 20, marginTop: -50, borderRadius: 24, padding: 20, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.05, shadowRadius: 15, elevation: 5 },
  avatarWrapper: { position: 'relative', marginTop: -45, marginBottom: 15 },
  avatar: { width: 100, height: 100, borderRadius: 50, borderWidth: 4, borderColor: '#ffffff', backgroundColor: '#f1f5f9' },
  editBadge: { position: 'absolute', bottom: 2, right: 2, backgroundColor: '#3b82f6', padding: 8, borderRadius: 20, borderWidth: 3, borderColor: '#ffffff' },
  userName: { fontSize: 22, fontWeight: '800', color: '#1e293b' },
  userEmail: { fontSize: 14, color: '#64748b', marginTop: 4, fontWeight: '500' },
  
  statsContainer: { flexDirection: 'row', marginTop: 25, width: '100%', justifyContent: 'space-between', paddingHorizontal: 15, paddingVertical: 15, backgroundColor: '#f8fafc', borderRadius: 16 },
  statBox: { alignItems: 'center', flex: 1 },
  statValue: { fontSize: 16, fontWeight: '800', color: '#0f172a' },
  statLabel: { fontSize: 13, color: '#64748b', fontWeight: '600' },

  menuSection: { marginTop: 25, paddingHorizontal: 20 },
  menuTitle: { fontSize: 13, fontWeight: 'bold', color: '#64748b', textTransform: 'uppercase', letterSpacing: 1, marginBottom: 15 },
  menuTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 15 },
  menuGroup: { backgroundColor: '#fff', borderRadius: 20, overflow: 'hidden', elevation: 2, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  
  favoriteCard: { alignItems: 'center', marginRight: 15, width: 85, backgroundColor: '#fff', padding: 10, borderRadius: 20, elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 5, marginBottom: 5 },
  favoriteImageContainer: { position: 'relative', marginBottom: 8 },
  favoriteImage: { width: 55, height: 55, borderRadius: 27.5, borderWidth: 2, borderColor: '#eff6ff' },
  favoriteHeartBadge: { position: 'absolute', bottom: -2, right: -2, backgroundColor: '#fff', borderRadius: 10, padding: 3, elevation: 2 },
  favoriteName: { fontSize: 12, fontWeight: '800', color: '#1e293b', textAlign: 'center', width: '100%' },
  favoriteJob: { fontSize: 10, color: '#94a3b8', textAlign: 'center', width: '100%' },

  groupedMenuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, backgroundColor: '#ffffff' },
  menuDivider: { height: 1, backgroundColor: '#f1f5f9', marginLeft: 65, marginRight: 20 },
  menuLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  iconBox: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  serviceImage: { width: 44, height: 44, borderRadius: 14 },
  menuText: { fontSize: 16, fontWeight: '600', color: '#334155', marginLeft: 15 },
  serviceJobText: { fontSize: 13, color: '#64748b', marginTop: 2 },

  deleteBtn: { backgroundColor: '#fef2f2', width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 15 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.4)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#ffffff', borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 25, paddingBottom: 40, maxHeight: '92%' },
  dragHandle: { width: 50, height: 5, backgroundColor: '#cbd5e1', borderRadius: 3, alignSelf: 'center', marginBottom: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#0f172a' },
  closeBtn: { backgroundColor: '#f1f5f9', padding: 8, borderRadius: 20 },
  
  label: { fontSize: 14, fontWeight: '700', color: '#475569', marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: '#f8fafc', padding: 16, borderRadius: 16, fontSize: 16, marginBottom: 15, borderWidth: 1, borderColor: '#e2e8f0', color: '#0f172a' },
  inputWithIconContainer: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  inputIcon: { position: 'absolute', left: 16, zIndex: 1 },
  publishBtn: { backgroundColor: '#3b82f6', padding: 18, borderRadius: 16, alignItems: 'center', marginTop: 30, marginBottom: 20, shadowColor: '#3b82f6', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 4 },
  publishBtnText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  imagePickerBtn: { backgroundColor: '#f8fafc', borderRadius: 16, height: 120, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: '#cbd5e1', borderStyle: 'dashed' },
  imagePickerText: { color: '#64748b', fontSize: 14, fontWeight: '600' },
  previewImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  mapPickBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eff6ff', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, marginBottom: 15, borderWidth: 1, borderColor: '#bfdbfe' },
  mapPickBtnText: { color: '#2563eb', fontSize: 14, fontWeight: '600', marginLeft: 10 },
  serviceImageThumb: { width: 80, height: 80, borderRadius: 12, marginRight: 10, position: 'relative', overflow: 'hidden' },
  serviceImageThumbImg: { width: '100%', height: '100%', borderRadius: 12 },
  serviceImageRemoveBtn: { position: 'absolute', top: 4, right: 4, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 10, width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  serviceImageAddBtn: { width: 80, height: 80, borderRadius: 12, borderWidth: 2, borderColor: '#bfdbfe', borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: '#f8fafc' },
  
  notifBadge: { position: 'absolute', top: 2, right: 2, width: 12, height: 12, borderRadius: 6, backgroundColor: '#ef4444', borderWidth: 2, borderColor: '#ffffff' },
  activeNotifCount: { backgroundColor: '#ef4444', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginRight: 10 },
  activeNotifCountText: { color: '#ffffff', fontSize: 12, fontWeight: 'bold' },
  
  categorySelector: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  categoryDropdown: { backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#e2e8f0', borderRadius: 16, marginTop: -10, marginBottom: 15, paddingVertical: 5 },
  categoryOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15 },
  categoryOptionSelected: { backgroundColor: '#eff6ff' },
  categoryOptionText: { fontSize: 16, color: '#334155' },

  // Coins Card
  coinsCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f59e0b', padding: 20, borderRadius: 20, elevation: 4, shadowColor: '#f59e0b', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  coinsLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  coinsEmoji: { fontSize: 32 },
  coinsLabel: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },
  coinsValue: { color: '#fff', fontSize: 26, fontWeight: '900' },
  coinsCurrency: { fontSize: 14, fontWeight: '600', color: 'rgba(255,255,255,0.8)' },
  rechargeBtn: { backgroundColor: '#fff', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 14 },
  rechargeBtnText: { color: '#f59e0b', fontWeight: '800', fontSize: 14 },
  statDivider: { width: 1, height: 30, backgroundColor: '#e2e8f0' },

  // Boost Card
  boostCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#7c3aed', padding: 18, borderRadius: 18, marginTop: 14, elevation: 4, shadowColor: '#7c3aed', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  boostLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  boostEmoji: { fontSize: 28 },
  boostTitle: { color: '#fff', fontWeight: '800', fontSize: 15 },
  boostSubtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 12, marginTop: 2 },
});

export default ProfileScreen;