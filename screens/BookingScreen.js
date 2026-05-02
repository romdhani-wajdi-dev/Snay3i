import React, { useState, useMemo, useEffect, useRef, useContext } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, TextInput, StatusBar, ActivityIndicator, PermissionsAndroid, Platform, Modal, Image } from 'react-native';
import { ScrollView, FlatList } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, CheckCircle2, ChevronLeft, MapPin, Navigation, Image as ImageIcon } from 'lucide-react-native';
import WebView from 'react-native-webview';
import { addDoc, collection, doc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../src/config/firebase';
import Geolocation from 'react-native-geolocation-service';
import { useCustomAlert } from '../src/components/CustomAlert';
import { AppContext } from '../src/context/AppContext';
import { sanitizeDescription, sanitizeName, isValidCoordinate } from '../src/utils/sanitize';

const getLeafletPickerHTML = (lat, lng) => {
  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Leaflet Map Picker</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          body { margin: 0; padding: 0; }
          #map { height: 100vh; width: 100vw; }
          #message { position: absolute; bottom: 30px; left: 50%; transform: translateX(-50%); background: white; padding: 10px 20px; border-radius: 20px; font-family: sans-serif; font-weight: bold; z-index: 1000; box-shadow: 0 4px 6px rgba(0,0,0,0.1); pointer-events: none; }
          .custom-div-icon { display: flex; align-items: center; justify-content: center; }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <div id="message">Tap anywhere on map to pin</div>
        <script>
          var initialLat = ${lat || 35.8};
          var initialLng = ${lng || 10.18};
          var hasInit = ${!!lat};
          var map = L.map('map', { zoomControl: false }).setView([initialLat, initialLng], hasInit ? 14 : 5);
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
          var currentMarker = null;
          if (hasInit) {
             var initIcon = L.divIcon({ className: 'custom-div-icon', html: "<div style='background-color:#2563eb; color:white; border-radius:50%; width:20px; height:20px; border:2px solid white;'></div>", iconSize: [20, 20], iconAnchor: [10, 10] });
             currentMarker = L.marker([initialLat, initialLng], { icon: initIcon }).addTo(map);
          }
          map.on('click', function(e) {
            if (currentMarker) { map.removeLayer(currentMarker); }
            var icon = L.divIcon({ className: 'custom-div-icon', html: "<div style='background-color:#2563eb; color:white; border-radius:50%; width:20px; height:20px; border:2px solid white;'></div>", iconSize: [20, 20], iconAnchor: [10, 10] });
            currentMarker = L.marker(e.latlng, { icon: icon }).addTo(map);
            document.getElementById('message').innerText = "Location pinned ✓";
            window.ReactNativeWebView.postMessage(JSON.stringify({ lat: e.latlng.lat, lng: e.latlng.lng }));
          });
        </script>
      </body>
    </html>
  `;
};

const BookingScreen = ({ route, navigation }) => {
  const pro = route.params?.pro || { price: 35, id: 'unknown_pro' };
  const { t, colors } = useContext(AppContext);
  const { showAlert, AlertComponent } = useCustomAlert();

  const dates = useMemo(() => {
    const days = [];
    const now = new Date();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(now.getDate() + i);
      // Ensure we use the local date string format
      const localDateStr = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().split('T')[0];
      days.push({ id: localDateStr, dayName: dayNames[d.getDay()], dayNumber: d.getDate().toString() });
    }
    return days;
  }, []);

  const availableHours = useMemo(() => {
    const hours = Array.from({ length: 11 }, (_, i) => `${(i + 8).toString().padStart(2, '0')}:00`);
    
    // Filter out past time slots if the selected date is today
    if (selectedDate) {
      const today = new Date();
      // Compare local date strings for accuracy
      const todayStr = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().split('T')[0];
      
      if (selectedDate === todayStr) {
        const currentHour = today.getHours();
        return hours.filter(h => parseInt(h.split(':')[0], 10) > currentHour);
      }
    }
    return hours;
  }, [selectedDate]);

  const [selectedDate, setSelectedDate] = useState(dates[0].id);
  const [selectedSlot, setSelectedSlot] = useState(availableHours[0]);
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [fullDates, setFullDates] = useState([]);
  const [pickedLocation, setPickedLocation] = useState(null);
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);
  const [currentStep, setCurrentStep] = useState(1);
  const [imageUri, setImageUri] = useState(null);
  const isBookingRef = useRef(false);

  const handlePickImage = async () => {
    const { launchImageLibrary } = require('react-native-image-picker');
    const result = await launchImageLibrary({ mediaType: 'photo', quality: 0.4, includeBase64: true, maxWidth: 800, maxHeight: 800 });
    if (!result.didCancel && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];
      if (asset.base64) {
        setImageUri(`data:${asset.type || 'image/jpeg'};base64,${asset.base64}`);
      } else {
        setImageUri(asset.uri);
      }
    }
  };

  const handleNext = () => {
    if (currentStep === 1) {
      setCurrentStep(2);
    } else if (currentStep === 2) {
      if (!description.trim()) {
        showAlert({
          type: 'warning',
          title: t('Missing Details', 'Détails manquants', 'تفاصيل مفقودة'),
          message: t('Please describe your problem before continuing.', 'Veuillez décrire votre problème avant de continuer.', 'يرجى وصف مشكلتك قبل المتابعة.'),
          buttons: [{ text: 'OK' }]
        });
        return;
      }
      setCurrentStep(3);
    } else if (currentStep === 3) {
      if (!pickedLocation) {
        showAlert({
          type: 'warning',
          title: t('Missing Location', 'Localisation manquante', 'الموقع مفقود'),
          message: t("Please select a location on the map or tap 'Skip Location'.", "Veuillez sélectionner un emplacement sur la carte ou appuyez sur 'Ignorer'.", "يرجى تحديد موقع على الخريطة أو اضغط 'تخطى الموقع'."),
          buttons: [{ text: 'OK' }]
        });
        return;
      }
      setCurrentStep(4);
    }
  };

  const handleSkipLocation = async () => {
    setPickedLocation(null);
    await handleBooking(true);
  };

  const requestLocationPermission = async () => {
    if (Platform.OS === 'ios') {
      const authResult = await Geolocation.requestAuthorization('whenInUse');
      return authResult === 'granted';
    }
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  };

  const fetchCurrentLocation = async () => {
    const hasPermission = await requestLocationPermission();
    if (hasPermission) {
      setFetchingLocation(true);
      try {
        const position = await new Promise((resolve, reject) => {
          Geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 });
        });
        setPickedLocation({ lat: position.coords.latitude, lng: position.coords.longitude });
        showAlert({
          type: 'success',
          title: t('Location Acquired', 'Localisation obtenue', 'تم الحصول على الموقع'),
          message: t('Your current GPS location has been set.', 'Votre position GPS actuelle a été définie.', 'تم تعيين موقع GPS الحالي الخاص بك.'),
          buttons: [{ text: 'OK' }]
        });
      } catch (e) {
        showAlert({
          type: 'error',
          title: t('Location Error', 'Erreur de localisation', 'خطأ في الموقع'),
          message: t('Could not get current location. Please check your device settings.', 'Impossible d\'obtenir la position actuelle. Vérifiez les paramètres de votre appareil.', 'تعذر الحصول على الموقع الحالي. يرجى التحقق من إعدادات جهازك.'),
          buttons: [{ text: 'OK' }]
        });
      } finally {
        setFetchingLocation(false);
      }
    }
  };

  useEffect(() => {
    const targetUserId = pro.userId || pro.proUserId;
    if (!targetUserId) return;
    const userDocRef = doc(db, 'users', targetUserId);
    const unsubscribe = onSnapshot(userDocRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        setUnavailableDates(data.unavailableDates || []);
        setFullDates(data.fullDates || []);
      }
    });
    return () => unsubscribe();
  }, [pro]);

  useEffect(() => {
    const firstAvailable = dates.find(d => !unavailableDates.includes(d.id))?.id;
    if (firstAvailable && unavailableDates.includes(selectedDate)) {
      setSelectedDate(firstAvailable);
    }
  }, [unavailableDates, dates]);

  const handleBooking = async (skipLocationCheck = false) => {
    if (isBookingRef.current) return;
    isBookingRef.current = true;

    if (!description.trim()) {
      showAlert({
        type: 'warning',
        title: t('Missing Details', 'Détails manquants', 'تفاصيل مفقودة'),
        message: t('Please describe your problem.', 'Veuillez décrire votre problème.', 'يرجى وصف مشكلتك.'),
        buttons: [{ text: 'OK' }]
      });
      isBookingRef.current = false;
      return;
    }

    if (!pickedLocation && !skipLocationCheck) {
      showAlert({
        type: 'warning',
        title: t('Missing Location', 'Localisation manquante', 'الموقع مفقود'),
        message: t('Please select a location on the map or use your current GPS.', 'Veuillez sélectionner un emplacement ou utiliser votre GPS.', 'يرجى تحديد موقع على الخريطة أو استخدام GPS.'),
        buttons: [{ text: 'OK' }]
      });
      isBookingRef.current = false;
      return;
    }

    // ── Bug-fix #4: Resolve the provider's Auth UID before writing. ──────────
    // The 'pro' object comes from the 'professionals' Firestore collection.
    // It must have a 'userId' field (the provider's auth UID) set when they
    // published their service. Without it the booking's 'proUserId' field
    // would be null and the provider's ManageService query would never find it.
    // ────────────────────────────────────────────────────────────────────────
    const resolvedProUserId = pro.userId || pro.proUserId || null;
    if (!resolvedProUserId) {
      console.error(
        '[BookingScreen] Cannot create booking: pro.userId is missing.',
        '\npro object received:', JSON.stringify(pro, null, 2)
      );
      showAlert({
        type: 'error',
        title: t('Booking Error', 'Erreur de réservation', 'خطأ في الحجز'),
        message: t(
          'Unable to identify the service provider. Please go back and try again.',
          'Impossible d\'identifier le prestataire. Veuillez revenir et réessayer.',
          'تعذر تحديد مقدم الخدمة. يرجى الرجوع والمحاولة مرة أخرى.'
        ),
        buttons: [{ text: 'OK' }]
      });
      isBookingRef.current = false;
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      showAlert({
        type: 'error',
        title: t('Authentication Required', 'Authentification requise', 'المصادقة مطلوبة'),
        message: t('You must be logged in to book a service.', 'Vous devez être connecté pour réserver un service.', 'يجب أن تكون مسجلاً للدخول لحجز خدمة.'),
        buttons: [{ text: 'OK' }]
      });
      isBookingRef.current = false;
      return;
    }

    setLoading(true);
    try {
      // ── Security: Sanitize all user-controlled fields before writing ──
      const cleanDescription = sanitizeDescription(description);
      const cleanName = sanitizeName(user.displayName || 'Client User');
      let cleanLat = null;
      let cleanLng = null;
      if (pickedLocation) {
        const lat = Number(pickedLocation.lat);
        const lng = Number(pickedLocation.lng);
        if (isValidCoordinate(lat, lng)) {
          cleanLat = lat;
          cleanLng = lng;
        }
      }

      const bookingData = {
        userId: user.uid,
        userName: cleanName,
        // proId = the Firestore document ID of the professional/service listing
        proId: pro.id || 'unknown_service',
        // proUserId = the provider's Firebase Auth UID (resolved and validated above)
        proUserId: resolvedProUserId,
        proName: sanitizeName(pro.name || pro.job || 'Professional Service'),
        date: selectedDate,
        slot: selectedSlot,
        description: cleanDescription,
        // Strip imageUri from booking doc — large base64 bloats Firestore reads
        imageUri: imageUri ? '[attached]' : null,
        status: 'pending',
        lat: cleanLat,
        lng: cleanLng,
        createdAt: new Date().toISOString()
      };

      console.log('[BookingScreen] Creating booking with proUserId:', resolvedProUserId, '| proId:', bookingData.proId);

      const bookingDoc = await addDoc(collection(db, 'bookings'), bookingData);

      if (bookingData.proUserId) {
        const bodyMsg = `Nouvelle réservation de ${user.displayName || 'un client'} pour ${pro.job || 'votre service'} le ${selectedDate}.`;
        await addDoc(collection(db, 'notifications'), {
          targetUserId: bookingData.proUserId,
          bookingId: bookingDoc.id,
          type: 'booking_request',
          message: bodyMsg,
          read: false,
          bookingData: bookingData,
          createdAt: new Date().toISOString()
        });
        await require('../src/services/notificationService').default.sendVercelPush(
          db, bookingData.proUserId, 'Nouvelle Réservation', bodyMsg, { type: 'booking_request' }
        );
      }

      showAlert({
        type: 'success',
        title: t('Booking Confirmed!', 'Reservation confirmee!', 'تم تأكيد الحجز!'),
        message: t(
          `Your booking with ${pro.name || 'the professional'} on ${selectedDate} at ${selectedSlot} has been sent successfully!`,
          `Votre réservation avec ${pro.name || 'le professionnel'} le ${selectedDate} à ${selectedSlot} a été envoyée avec succès!`,
          `تم إرسال حجزك مع ${pro.name || 'المحترف'} في ${selectedDate} الساعة ${selectedSlot} بنجاح!`
        ),
        buttons: [{
          text: t('Go Home', 'Accueil', 'الرئيسية'),
          onPress: () => navigation.navigate('SwipeHub')
        }]
      });
    } catch (error) {
      console.error('Booking Error:', error);
      let errorMsg = error.message;
      if (error.code === 'permission-denied') {
        errorMsg = t(
          'Database permission denied. Please ensure your Firebase Rules are updated.',
          'Permission base de données refusée. Vérifiez les règles Firebase.',
          'تم رفض إذن قاعدة البيانات. يرجى التحقق من قواعد Firebase.'
        );
      }
      showAlert({
        type: 'error',
        title: t('Booking Failed', 'Échec de la réservation', 'فشل الحجز'),
        message: errorMsg,
        buttons: [{ text: 'OK' }]
      });
    } finally {
      setLoading(false);
      isBookingRef.current = false;
    }
  };

  const STEPS = [
    t('SCHEDULE', 'HORAIRE', 'الجدول'),
    t('DETAILS', 'DÉTAILS', 'التفاصيل'),
    t('LOCATION', 'LIEU', 'الموقع'),
    t('REVIEW', 'RÉVISION', 'المراجعة'),
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <StatusBar barStyle={colors.statusBar} backgroundColor={colors.headerBg} />
      {AlertComponent}

      <View style={[styles.header, { backgroundColor: colors.card }]}>
        <TouchableOpacity onPress={() => {
          if (currentStep > 1) setCurrentStep(currentStep - 1);
          else navigation.goBack();
        }}>
          <ChevronLeft size={28} color={colors.text} />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{t('BOOKING', 'RÉSERVATION', 'الحجز')}</Text>
          <Text style={{ fontSize: 10, color: colors.textMuted, fontWeight: 'bold' }}>{t('STEP', 'ÉTAPE', 'الخطوة')} {currentStep} {t('OF', 'SUR', 'من')} 4</Text>
        </View>
        <View style={{ width: 28 }} />
      </View>

      <View style={[styles.stepperContainer, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        {STEPS.map((step, index) => {
          const isActive = currentStep === index + 1;
          const isPast = currentStep > index + 1;
          return (
            <View key={step} style={styles.stepItemWrapper}>
              <View style={[styles.stepCircle, isActive ? styles.stepCircleActive : (isPast ? styles.stepCirclePast : { backgroundColor: colors.surface })]}>
                <CheckCircle2 size={18} color={isPast ? '#3b82f6' : (isActive ? '#fff' : colors.textMuted)} />
              </View>
              <Text style={[styles.stepLabel, { color: colors.textMuted }, isActive && styles.stepLabelActive, isPast && styles.stepLabelPast]}>{step}</Text>
            </View>
          );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} removeClippedSubviews={false} keyboardShouldPersistTaps="handled">
        {currentStep === 1 && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Choose a Date', 'Choisir une date', 'اختر تاريخاً')}</Text>
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.dateList}
              nestedScrollEnabled={true}
              keyboardShouldPersistTaps="handled"
              data={dates}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const isUnavailable = unavailableDates.includes(item.id);
                const isFull = fullDates.includes(item.id);
                return (
                  <TouchableOpacity
                    onPress={() => !isUnavailable && setSelectedDate(item.id)}
                    disabled={isUnavailable}
                    style={[
                      styles.dateCard,
                      { backgroundColor: colors.card },
                      selectedDate === item.id && styles.dateCardSelected,
                      isUnavailable && { backgroundColor: isFull ? '#fef3c7' : '#fee2e2', borderColor: isFull ? '#f59e0b' : '#ef4444', borderWidth: 1 }
                    ]}
                  >
                    <Text style={[styles.dateDay, { color: colors.textSecondary }, selectedDate === item.id && styles.textWhite, isUnavailable && { color: isFull ? '#d97706' : '#ef4444' }]}>
                      {item.dayName}
                    </Text>
                    <Text style={[styles.dateNumber, { color: colors.text }, selectedDate === item.id && styles.textWhite, isUnavailable && { color: isFull ? '#d97706' : '#ef4444' }]}>
                      {item.dayNumber}
                    </Text>
                    {isUnavailable && <Text style={{ fontSize: 10, color: isFull ? '#d97706' : '#ef4444', fontWeight: 'bold', marginTop: 2 }}>{isFull ? t('FULL', 'COMPLET', 'ممتلئ') : t('OFF', 'FERMÉ', 'مغلق')}</Text>}
                  </TouchableOpacity>
                );
              }}
            />

            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Time Slot', 'Créneau horaire', 'الفترة الزمنية')}</Text>
            <View style={styles.timeGrid}>
              {availableHours.map((time) => (
                <TouchableOpacity
                  key={time}
                  style={[styles.timeChip, { backgroundColor: colors.card, borderColor: colors.border }, selectedSlot === time && styles.timeChipActive]}
                  onPress={() => setSelectedSlot(time)}
                >
                  <Text style={[styles.timeChipText, { color: colors.textSecondary }, selectedSlot === time && styles.timeChipTextActive]}>{time}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {currentStep === 2 && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Mission Details', 'Détails de la mission', 'تفاصيل المهمة')}</Text>
            <View style={[styles.inputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <TextInput
                placeholder={t('Describe your problem here...', 'Décrivez votre problème ici...', 'صف مشكلتك هنا...')}
                placeholderTextColor={colors.textMuted}
                multiline
                style={[styles.textInput, { color: colors.text }]}
                value={description}
                onChangeText={setDescription}
              />
            </View>
            <TouchableOpacity style={[styles.photoButton, { borderColor: colors.border, backgroundColor: colors.surface }]} onPress={handlePickImage}>
              {imageUri ? <ImageIcon size={22} color="#3b82f6" /> : <Camera size={22} color={colors.textSecondary} />}
              <Text style={[styles.photoButtonText, { color: colors.textSecondary }, imageUri && { color: '#3b82f6' }]}>
                {imageUri ? t('Photo Attached (tap to change)', 'Photo jointe (toucher pour changer)', 'صورة مرفقة (اضغط للتغيير)') : t('+ Add a photo of the damage', '+ Ajouter une photo des dégâts', '+ أضف صورة للضرر')}
              </Text>
            </TouchableOpacity>
            {imageUri && (
              <Image source={{ uri: imageUri }} style={{ width: '100%', height: 150, borderRadius: 15, marginBottom: 20 }} />
            )}
          </>
        )}

        {currentStep === 3 && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Service Location', 'Lieu du service', 'موقع الخدمة')}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 15 }}>
              <TouchableOpacity
                style={[styles.locationBtn, { flex: 1, backgroundColor: '#eff6ff', borderColor: '#3b82f6', borderWidth: 1 }]}
                onPress={() => setMapModalVisible(true)}
              >
                <MapPin size={20} color="#3b82f6" />
                <Text style={{ color: '#3b82f6', fontWeight: 'bold', marginLeft: 8 }}>{pickedLocation ? t('Change Pin', 'Changer', 'تغيير') : t('Pick on Map', 'Choisir sur carte', 'اختر من الخريطة')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.locationBtn, { flex: 1, backgroundColor: '#f0fdf4', borderColor: '#22c55e', borderWidth: 1 }]}
                onPress={fetchCurrentLocation}
                disabled={fetchingLocation}
              >
                {fetchingLocation ? <ActivityIndicator size="small" color="#22c55e" /> : <Navigation size={20} color="#22c55e" />}
                <Text style={{ color: '#16a34a', fontWeight: 'bold', marginLeft: 8 }}>{t('Use GPS', 'Utiliser GPS', 'استخدم GPS')}</Text>
              </TouchableOpacity>
            </View>

            {pickedLocation && (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 25, backgroundColor: '#dcfce7', padding: 12, borderRadius: 12 }}>
                <CheckCircle2 size={18} color="#16a34a" />
                <Text style={{ color: '#16a34a', fontWeight: 'bold', marginLeft: 8, flex: 1 }}>{t('Location selected!', 'Emplacement sélectionné!', 'تم تحديد الموقع!')}</Text>
              </View>
            )}

            <View style={{ marginVertical: 20 }}>
              <Text style={{ textAlign: 'center', color: colors.textMuted, marginBottom: 10 }}>{t('Or skip and proceed without a location', 'Ou ignorer et procéder sans localisation', 'أو تخطى وتابع بدون موقع')}</Text>
              <TouchableOpacity style={[styles.totalButton, { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }]} onPress={handleSkipLocation} disabled={loading}>
                <Text style={[styles.totalButtonText, { color: colors.textSecondary }]}>{t('SKIP LOCATION & BOOK', 'IGNORER & RÉSERVER', 'تخطى الموقع واحجز')}</Text>
              </TouchableOpacity>
            </View>
          </>
        )}

        {currentStep === 4 && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('Review Summary', 'Résumé de la réservation', 'ملخص الحجز')}</Text>
            <View style={[styles.inputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={{ fontWeight: 'bold', marginBottom: 5, color: colors.text }}>{t('Professional', 'Professionnel', 'المحترف')}: {pro.name || pro.job}</Text>
              <Text style={{ color: colors.textSecondary, marginBottom: 15 }}>{selectedDate} - {selectedSlot}</Text>
              <Text style={{ fontWeight: 'bold', marginBottom: 5, color: colors.text }}>{t('Problem Description', 'Description du problème', 'وصف المشكلة')}:</Text>
              <Text style={{ color: colors.textSecondary, marginBottom: 15 }}>{description}</Text>
              <Text style={{ fontWeight: 'bold', marginBottom: 5, color: colors.text }}>{t('Location', 'Localisation', 'الموقع')}:</Text>
              <Text style={{ color: colors.textSecondary }}>{pickedLocation ? t('Provided via Map/GPS', 'Fourni via Carte/GPS', 'محدد عبر الخريطة/GPS') : t('Not provided', 'Non fourni', 'غير محدد')}</Text>
            </View>
          </>
        )}

        {currentStep < 4 ? (
          <TouchableOpacity style={styles.totalButton} onPress={handleNext}>
            <Text style={styles.totalButtonText}>{t('CONTINUE', 'CONTINUER', 'متابعة')}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity style={styles.totalButton} onPress={() => handleBooking(false)} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.totalButtonText}>{t('CONFIRM & BOOK', 'CONFIRMER & RÉSERVER', 'تأكيد والحجز')}</Text>
            )}
          </TouchableOpacity>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Map Modal */}
      <Modal visible={mapModalVisible} animationType="slide">
        <View style={[styles.header, { elevation: 2, padding: 15, backgroundColor: colors.card }]}>
          <TouchableOpacity onPress={() => setMapModalVisible(false)}><ChevronLeft size={28} color={colors.text} /></TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Tap to Place Pin', 'Touchez pour épingler', 'اضغط لتحديد الموقع')}</Text>
          <TouchableOpacity onPress={() => setMapModalVisible(false)}>
            <Text style={{ color: '#3b82f6', fontWeight: 'bold', fontSize: 16 }}>{t('Done', 'Terminé', 'تم')}</Text>
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1 }}>
          <WebView
            originWhitelist={['*']}
            source={{ html: getLeafletPickerHTML(pickedLocation?.lat, pickedLocation?.lng) }}
            javaScriptEnabled={true}
            onMessage={(event) => {
              try {
                const { lat, lng } = JSON.parse(event.nativeEvent.data);
                setPickedLocation({ lat, lng });
              } catch (e) {}
            }}
          />
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  stepperContainer: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15, borderBottomWidth: 1 },
  stepItemWrapper: { alignItems: 'center', flex: 1 },
  stepCircle: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center', marginBottom: 5 },
  stepCircleActive: { backgroundColor: '#3b82f6', elevation: 3 },
  stepCirclePast: { backgroundColor: '#eff6ff' },
  stepLabel: { fontSize: 9, fontWeight: 'bold' },
  stepLabelActive: { color: '#3b82f6' },
  stepLabelPast: { color: '#3b82f6' },
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15 },
  headerTitle: { fontSize: 17, fontWeight: '900', letterSpacing: 1 },
  scrollContent: { padding: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginBottom: 20 },
  dateList: { flexDirection: 'row', marginBottom: 25 },
  dateCard: { width: 75, height: 95, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginRight: 12, elevation: 2 },
  dateCardSelected: { backgroundColor: '#3b82f6', elevation: 5 },
  dateDay: { fontSize: 13, fontWeight: 'bold' },
  dateNumber: { fontSize: 24, fontWeight: '900', marginTop: 4 },
  textWhite: { color: '#fff' },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 25 },
  timeChip: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, minWidth: '30%', alignItems: 'center' },
  timeChipActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  timeChipText: { fontSize: 16, fontWeight: '700' },
  timeChipTextActive: { color: '#fff' },
  inputCard: { borderRadius: 18, padding: 18, minHeight: 120, marginBottom: 15, borderWidth: 1, elevation: 1 },
  textInput: { flex: 1, fontSize: 15, textAlignVertical: 'top' },
  photoButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 16, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', marginBottom: 30 },
  photoButtonText: { marginLeft: 10, fontWeight: '600' },
  locationBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 15, borderRadius: 16, elevation: 1 },
  totalButton: { backgroundColor: '#3b82f6', height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', elevation: 4 },
  totalButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold', letterSpacing: 1 },
});

export default BookingScreen;