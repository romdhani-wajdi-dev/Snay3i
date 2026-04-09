import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  Platform
} from 'react-native';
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
  Home
} from 'lucide-react-native';
import NotificationModal from '../src/components/NotificationModal';
import BottomTabs from '../src/components/BottomTabs';

const CATEGORIES = [
  { label: '🔧 Plumbing', value: 'Plumbing' },
  { label: '⚡ Electrical', value: 'Electrical' },
  { label: '🔨 Handyman', value: 'Handyman' },
  { label: '🧹 Cleaning', value: 'Cleaning' },
  { label: '🌿 Gardening', value: 'Gardening' },
  { label: '💻 IT Support', value: 'IT Support' },
  { label: '🪚 Carpentry', value: 'Carpentry' },
  { label: '🎨 Painting', value: 'Painting' },
  { label: '📦 Moving', value: 'Moving' },
  { label: '📚 Tutoring', value: 'Tutoring' },
];
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db, storage } from '../src/config/firebase';
import { signOut, updateProfile } from 'firebase/auth';
import { collection, addDoc, query, where, onSnapshot, doc, updateDoc, deleteDoc, setDoc } from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
// react-native-image-picker removed — using built-in Alert for image URL input

const ProfileScreen = ({ navigation }) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [notifModalVisible, setNotifModalVisible] = useState(false);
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
  const [loading, setLoading] = useState(false);
  const [myServices, setMyServices] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [totalUnread, setTotalUnread] = useState(0);

  // Personal Info State
  const [personalInfoModalVisible, setPersonalInfoModalVisible] = useState(false);
  const [userData, setUserData] = useState({
    fullName: '',
    phoneNumber: '',
    bio: '',
    location: '',
    email: ''
  });
  const [initialUserData, setInitialUserData] = useState(null);
  const [savingInfo, setSavingInfo] = useState(false);

  const currentUser = auth.currentUser;

  useEffect(() => {
    if (!currentUser) return;
    const q = query(collection(db, 'professionals'), where('userId', '==', currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const services = [];
      snapshot.forEach((doc) => {
        services.push({ id: doc.id, ...doc.data() });
      });
      setMyServices(services);
    });

    // Notification listener
    const notifQuery = query(
      collection(db, 'notifications'),
      where('targetUserId', '==', currentUser.uid),
      where('read', '==', false)
    );
    const unsubscribeNotifs = onSnapshot(notifQuery, (snapshot) => {
      const notifs = [];
      snapshot.forEach((doc) => {
        notifs.push({ id: doc.id, ...doc.data() });
      });
      setNotifications(notifs);
    });

    // User Profile Listener
    const userDocRef = doc(db, 'users', currentUser.uid);
    const unsubscribeUser = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        const info = {
          fullName: data.fullName || '',
          phoneNumber: data.phoneNumber || '',
          bio: data.bio || '',
          location: data.location || '',
          email: data.email || currentUser.email || ''
        };
        setUserData(info);
        if (!initialUserData) setInitialUserData(info);
      } else {
        console.log("Profile: User doc missing, initializing fallback...");
        const info = {
          fullName: currentUser.displayName || '',
          phoneNumber: '',
          bio: '',
          location: '',
          email: currentUser.email || ''
        };
        setUserData(info);
        if (!initialUserData) setInitialUserData(info);

        // OPTIONAL: Automatically create the user document if it's missing
        setDoc(userDocRef, {
          fullName: currentUser.displayName || '',
          email: currentUser.email || '',
          uid: currentUser.uid,
          createdAt: new Date().toISOString()
        }, { merge: true }).catch(e => console.error("Error auto-creating user doc:", e));
      }
    }, (err) => {
      console.error("Profile: User doc listener error:", err);
      if (err.code === 'permission-denied') {
        Alert.alert("Permission Error", "Could not read your profile. Please check Firestore Rules.");
      }
    });

    return () => {
      unsubscribe();
      unsubscribeNotifs();
      unsubscribeUser();
    };
  }, [currentUser]);

  // Real-time unread message count for badge
  useEffect(() => {
    if (!currentUser) return;
    const chatsQ = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', currentUser.uid)
    );
    const unsubChats = onSnapshot(chatsQ, (snapshot) => {
      let sum = 0;
      snapshot.forEach((doc) => { sum += doc.data().unreadCounts?.[currentUser.uid] || 0; });
      setTotalUnread(sum);
    });
    return unsubChats;
  }, [currentUser]);
  const userName = currentUser?.displayName || 'Guest User';
  const userEmail = currentUser?.email || 'Not logged in';

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigation.replace('Auth');
    } catch (error) {
      Alert.alert('Error Logout', error.message);
    }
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

  const uploadImage = async (uri) => {
    if (!uri || uri.startsWith('http')) return uri; // Already a remote URL or empty
    const response = await fetch(uri);
    const blob = await response.blob();

    // Generate a unique filename
    const filename = `services/${currentUser?.uid}_${Date.now()}.jpg`;
    const storageRef = ref(storage, filename);

    await uploadBytes(storageRef, blob);
    const downloadUrl = await getDownloadURL(storageRef);
    return downloadUrl;
  };

  const handlePublishService = async () => {
    if (!serviceName || !selectedCategory || !jobTitle || !hourlyPrice || !location) {
      Alert.alert("Error", "Please fill in all required fields including a category.");
      return;
    }

    setLoading(true);
    const timeoutId = setTimeout(() => {
      setLoading(false);
      console.warn('Publication timed out after 10s. Firestore might be offline.');
    }, 10000);

    try {
      let finalImageUrl = 'https://randomuser.me/api/portraits/men/1.jpg';
      if (imageUrl) {
        console.log('Starting image upload...');
        finalImageUrl = await uploadImage(imageUrl);
        console.log('Image upload finished.');
      }

      // Get current location for professional
      let proLocation = { lat: 0, lng: 0 };
      try {
        const position = await new Promise((resolve, reject) => {
          if (Platform.OS === 'web') {
            navigator.geolocation.getCurrentPosition(resolve, reject);
          } else {
             // Basic fallback for native if location permission isn't already handled
             resolve({ coords: { latitude: 0, longitude: 0 } });
          }
        });
        proLocation = { lat: position.coords.latitude, lng: position.coords.longitude };
      } catch (e) {
        console.warn("Location capture failed:", e);
      }

      const serviceData = {
        name: serviceName,
        job: jobTitle,
        price: hourlyPrice,
        location: location,
        rating: "New",
        category: selectedCategory,
        description: description,
        image: finalImageUrl,
        userId: currentUser?.uid || "anonymous",
        lat: proLocation.lat,
        lng: proLocation.lng,
        createdAt: new Date().toISOString()
      };

      console.log('Attempting to save to "professionals":', serviceData);
      await addDoc(collection(db, 'professionals'), serviceData);
      console.log('Save successful.');

      clearTimeout(timeoutId);
      setLoading(false); // Clear loading before showing alert

      Alert.alert(
        "Success",
        `Your service "${jobTitle}" (${selectedCategory}) has been published and is now visible on the Home page!`,
        [
          {
            text: "OK",
            onPress: () => {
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
            }
          }
        ]
      );
    } catch (error) {
      clearTimeout(timeoutId);
      console.error('Publication error:', error);
      Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteService = (serviceId, serviceName) => {
    Alert.alert(
      "Delete Service",
      `Are you sure you want to delete "${serviceName}"? This action cannot be undone.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              setLoading(true);
              await deleteDoc(doc(db, 'professionals', serviceId));
              // Note: deletion will be reflected via onSnapshot automatically
              Alert.alert("Deleted", "Your service has been successfully removed.");
            } catch (error) {
              Alert.alert("Error", "Could not delete service: " + error.message);
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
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
        await require('../src/services/notificationService').default.sendVercelPush(
          db,
          notif.bookingData.userId,
          'Mise à jour de réservation',
          messageBody,
          { type: 'booking_response' }
        );
      }

      // 3. Mark current notification as read
      await updateDoc(doc(db, 'notifications', notif.id), { read: true });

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
      Alert.alert("Error", "Full Name is required.");
      return;
    }

    setSavingInfo(true);
    try {
      const userRef = doc(db, 'users', currentUser.uid);
      await setDoc(userRef, {
        fullName: userData.fullName,
        phoneNumber: userData.phoneNumber,
        bio: userData.bio,
        location: userData.location,
        email: userData.email,
        uid: currentUser.uid,
        updatedAt: new Date().toISOString()
      }, { merge: true });

      // Update initial state after successful save
      setInitialUserData(userData);

      // Also update Firebase Auth profile name
      if (userData.fullName !== currentUser.displayName) {
        await updateProfile(currentUser, { displayName: userData.fullName });
      }

      Alert.alert("Success", "Your personal information has been updated!");
      setPersonalInfoModalVisible(false);
    } catch (error) {
      console.error("Error updating profile:", error);
      Alert.alert("Error", "Failed to update profile: " + error.message);
    } finally {
      setSavingInfo(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>

        {/* HEADER UTILISATEUR */}
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            <Image
              source={{ uri: 'https://randomuser.me/api/portraits/men/1.jpg' }}
              style={styles.avatar}
            />
            <TouchableOpacity style={styles.editBadge}>
              <Settings size={16} color="#fff" />
            </TouchableOpacity>
          </View>
          <Text style={styles.userName}>{userName}</Text>
          <Text style={styles.userEmail}>{userEmail}</Text>
        </View>

        {/* SECTION : AJOUT DE SERVICE */}
        <View style={styles.menuSection}>
          <Text style={styles.menuTitle}>Service Provider</Text>

          {myServices.map((service) => (
            <TouchableOpacity
              key={service.id}
              style={[styles.menuItem, { backgroundColor: '#fff', borderColor: '#e2e8f0', borderWidth: 1 }]}
              onPress={() => navigation.navigate('ProfileDetail', { pro: service })}
            >
              <View style={styles.menuLeft}>
                <Image source={{ uri: service.image || 'https://randomuser.me/api/portraits/men/1.jpg' }} style={{ width: 45, height: 45, borderRadius: 12 }} />
                <View style={{ marginLeft: 15, flex: 1 }}>
                  <Text style={[styles.menuText, { marginLeft: 0 }]}>{service.name}</Text>
                  <Text style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>{service.job}</Text>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <TouchableOpacity
                  onPress={() => handleDeleteService(service.id, service.job || service.name)}
                  style={styles.deleteBtn}
                >
                  <Trash2 size={16} color="#ef4444" />
                </TouchableOpacity>
                <ChevronRight size={20} color="#94a3b8" />
              </View>
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={[styles.menuItem, { backgroundColor: '#eff6ff', borderColor: '#3b82f6', borderWidth: 1 }]}
            onPress={() => setModalVisible(true)}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#3b82f6' }]}>
                <PlusCircle size={22} color="#fff" />
              </View>
              <Text style={[styles.menuText, { color: '#1e40af' }]}>{myServices.length > 0 ? "Add Another Service" : "Add Your Service"}</Text>
            </View>
            <ChevronRight size={20} color="#3b82f6" />
          </TouchableOpacity>

        </View>

        {/* PARAMÈTRES DE COMPTE CLASSIC */}
        <View style={styles.menuSection}>
          <Text style={styles.menuTitle}>Account Settings</Text>

          <TouchableOpacity 
            style={styles.menuItem} 
            onPress={() => {
              setInitialUserData(userData);
              setPersonalInfoModalVisible(true);
            }}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#f1f5f9' }]}>
                <UserIcon size={22} color="#64748b" />
              </View>
              <Text style={styles.menuText}>Personal Information</Text>
            </View>
            <ChevronRight size={20} color="#94a3b8" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem} onPress={handleShowNotifications}>
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#fdf2f8' }]}>
                <Bell size={22} color="#ec4899" />
                {notifications.length > 0 && <View style={styles.notifBadge} />}
              </View>
              <Text style={styles.menuText}>Notifications</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {notifications.length > 0 && (
                <View style={styles.activeNotifCount}>
                  <Text style={styles.activeNotifCountText}>{notifications.length}</Text>
                </View>
              )}
              <ChevronRight size={20} color="#94a3b8" />
            </View>
          </TouchableOpacity>
        </View>

        {/* DÉCONNEXION */}
        <View style={[styles.menuSection, { marginBottom: 30 }]}>
          <TouchableOpacity style={styles.menuItem} onPress={handleLogout}>
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#fef2f2' }]}>
                <LogOut size={22} color="#ef4444" />
              </View>
              <Text style={[styles.menuText, { color: '#ef4444' }]}>Logout</Text>
            </View>
          </TouchableOpacity>
        </View>

        <View style={{ height: 110 }} />

      </ScrollView>

      {/* MODAL : FORMULAIRE D'AJOUT DE SERVICE */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>List Your Service</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <X size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Full Name / Business Name</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Alex Plumber"
                value={serviceName}
                onChangeText={setServiceName}
              />

              <Text style={styles.label}>Category <Text style={{ color: '#ef4444' }}>*</Text></Text>
              <TouchableOpacity
                style={[styles.input, styles.categorySelector]}
                onPress={() => setShowCategoryPicker(v => !v)}
              >
                <Text style={{ color: selectedCategory ? '#1e293b' : '#94a3b8', fontSize: 16, flex: 1 }}>
                  {selectedCategory
                    ? CATEGORIES.find(c => c.value === selectedCategory)?.label || selectedCategory
                    : 'Select a category...'}
                </Text>
                <ChevronDown size={18} color="#94a3b8" />
              </TouchableOpacity>
              {showCategoryPicker && (
                <View style={styles.categoryDropdown}>
                  {CATEGORIES.map(cat => (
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
                </View>
              )}

              <Text style={styles.label}>Job Title (specific role)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Professional Plumber"
                value={jobTitle}
                onChangeText={setJobTitle}
              />

              <Text style={styles.label}>Hourly Price (€/h)</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. 35"
                keyboardType="numeric"
                value={hourlyPrice}
                onChangeText={setHourlyPrice}
              />

              <Text style={styles.label}>Location (City or District)</Text>
              <View style={styles.inputWithIconContainer}>
                <MapPin size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1, paddingLeft: 45 }]}
                  placeholder="e.g. Paris, France"
                  value={location}
                  onChangeText={setLocation}
                />
              </View>

              <Text style={styles.label}>Profile Picture (Optional)</Text>
              <TouchableOpacity style={styles.imagePickerBtn} onPress={handleImagePick}>
                {imageUrl ? (
                  <Image source={{ uri: imageUrl }} style={styles.previewImage} />
                ) : (
                  <Text style={styles.imagePickerText}>Tap to enter an image URL</Text>
                )}
              </TouchableOpacity>
              {showImageInput && (
                <View style={{ marginTop: 8 }}>
                  <TextInput
                    style={[styles.input, { marginBottom: 6 }]}
                    placeholder="Paste image URL here..."
                    value={imageInputText}
                    onChangeText={setImageInputText}
                    autoCapitalize="none"
                    keyboardType="url"
                  />
                  <TouchableOpacity style={[styles.publishBtn, { marginTop: 0, marginBottom: 8, paddingVertical: 12 }]} onPress={confirmImageUrl}>
                    <Text style={styles.publishBtnText}>Confirm URL</Text>
                  </TouchableOpacity>
                </View>
              )}

              <Text style={styles.label}>About Your Service</Text>
              <TextInput
                style={[styles.input, { height: 100 }]}
                placeholder="Describe your experience and services..."
                multiline
                textAlignVertical="top"
                value={description}
                onChangeText={setDescription}
              />

              <TouchableOpacity style={styles.publishBtn} onPress={handlePublishService} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.publishBtnText}>Publish My Service</Text>}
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
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Personal Information</Text>
              <TouchableOpacity onPress={() => setPersonalInfoModalVisible(false)}>
                <X size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Full Name</Text>
              <TextInput
                style={styles.input}
                placeholder="Ex: John Doe"
                value={userData.fullName}
                onChangeText={(txt) => setUserData({ ...userData, fullName: txt })}
              />

              <Text style={styles.label}>Email Address</Text>
              <View style={styles.inputWithIconContainer}>
                <Mail size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1, paddingLeft: 45, color: '#94a3b8' }]}
                  placeholder="Ex: john@example.com"
                  editable={false}
                  value={userData.email}
                />
              </View>

              <Text style={styles.label}>Phone Number</Text>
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

              <Text style={styles.label}>Location</Text>
              <View style={styles.inputWithIconContainer}>
                <MapPin size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput
                  style={[styles.input, { flex: 1, paddingLeft: 45 }]}
                  placeholder="Ex: Paris, France"
                  value={userData.location}
                  onChangeText={(txt) => setUserData({ ...userData, location: txt })}
                />
              </View>

              <Text style={styles.label}>Bio / Description</Text>
              <TextInput
                style={[styles.input, { height: 100 }]}
                placeholder="Tell us about yourself..."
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
                    {(initialUserData && JSON.stringify(userData) !== JSON.stringify(initialUserData)) ? 'Save Changes' : 'Close'}
                  </Text>
                )}
              </TouchableOpacity>
              
              <View style={{ height: 20 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
      <BottomTabs navigation={navigation} activeTab="Profile" unreadCount={totalUnread} />
    </SafeAreaView>
  );
};


const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { alignItems: 'center', paddingVertical: 40, backgroundColor: '#fff', borderBottomLeftRadius: 30, borderBottomRightRadius: 30, elevation: 2 },
  avatarContainer: { position: 'relative', marginBottom: 15 },
  avatar: { width: 110, height: 110, borderRadius: 55, borderWidth: 4, borderColor: '#f1f5f9' },
  editBadge: { position: 'absolute', bottom: 5, right: 5, backgroundColor: '#3b82f6', padding: 8, borderRadius: 20, borderWidth: 2, borderColor: '#fff' },
  userName: { fontSize: 24, fontWeight: 'bold', color: '#1e293b' },
  userEmail: { fontSize: 14, color: '#94a3b8', marginTop: 4 },
  menuSection: { paddingHorizontal: 25, marginTop: 25 },
  menuTitle: { fontSize: 12, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: 15, letterSpacing: 1 },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 16, paddingRight: 12, borderRadius: 20, marginBottom: 12, elevation: 1 },
  menuLeft: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 45, height: 45, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  menuText: { marginLeft: 15, fontSize: 16, fontWeight: '600', color: '#334155' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
  label: { fontSize: 14, fontWeight: '600', color: '#64748b', marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: '#f8fafc', padding: 15, borderRadius: 12, fontSize: 16, marginBottom: 15, borderWidth: 1, borderColor: '#e2e8f0', color: '#000' },
  inputWithIconContainer: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  inputIcon: { position: 'absolute', left: 15, zIndex: 1 },
  publishBtn: { backgroundColor: '#3b82f6', padding: 18, borderRadius: 15, alignItems: 'center', marginTop: 30, marginBottom: 20 },
  publishBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  imagePickerBtn: { backgroundColor: '#f1f5f9', borderRadius: 12, height: 120, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 1, borderColor: '#cbd5e1', borderStyle: 'dashed' },
  imagePickerText: { color: '#64748b', fontSize: 14, fontWeight: '500' },
  previewImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  notifBadge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ef4444',
    borderWidth: 2,
    borderColor: '#fff'
  },
  activeNotifCount: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    marginRight: 8
  },
  activeNotifCountText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold'
  },
  bottomTabContainer: { position: 'absolute', bottom: 0, width: '100%', paddingBottom: 25, paddingHorizontal: 20 },
  bottomTabContent: { flexDirection: 'row', backgroundColor: '#ffffff', height: 75, borderRadius: 30, alignItems: 'center', justifyContent: 'space-around', elevation: 20, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  tabItem: { alignItems: 'center', justifyContent: 'center', width: '33%' },
  tabLabel: { fontSize: 11, fontWeight: '700', marginTop: 4, color: '#94a3b8' },
  deleteBtn: {
    backgroundColor: '#fef2f2',
    padding: 10,
    borderRadius: 12,
    marginRight: 8,
    borderWidth: 1,
    borderColor: '#fee2e2',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default ProfileScreen;