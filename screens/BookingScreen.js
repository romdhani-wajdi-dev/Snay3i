import React, { useState, useMemo, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, StatusBar, Alert, ActivityIndicator, PermissionsAndroid, Platform, Modal, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, CheckCircle2, Circle, ChevronLeft, MapPin, Navigation, Image as ImageIcon } from 'lucide-react-native';
import WebView from 'react-native-webview';
import { addDoc, collection, doc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../src/config/firebase';
import Geolocation from 'react-native-geolocation-service';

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
          .custom-div-icon {
            display: flex; align-items: center; justify-content: center;
          }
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
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
          }).addTo(map);

          var currentMarker = null;
          if (hasInit) {
             var initIcon = L.divIcon({
                className: 'custom-div-icon',
                html: "<div style='background-color:#2563eb; color:white; border-radius:50%; width:20px; height:20px; border:2px solid white;'></div>",
                iconSize: [20, 20],
                iconAnchor: [10, 10]
             });
             currentMarker = L.marker([initialLat, initialLng], { icon: initIcon }).addTo(map);
          }

          map.on('click', function(e) {
            if (currentMarker) {
              map.removeLayer(currentMarker);
            }
            var icon = L.divIcon({
                className: 'custom-div-icon',
                html: "<div style='background-color:#2563eb; color:white; border-radius:50%; width:20px; height:20px; border:2px solid white;'></div>",
                iconSize: [20, 20],
                iconAnchor: [10, 10]
            });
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

  const dates = useMemo(() => {
    const days = [];
    const now = new Date();
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let i = 0; i < 7; i++) {
      const d = new Date();
      d.setDate(now.getDate() + i);
      days.push({ id: d.toISOString().split('T')[0], dayName: dayNames[d.getDay()], dayNumber: d.getDate().toString() });
    }
    return days;
  }, []);

  const availableHours = useMemo(() => {
    return Array.from({ length: 11 }, (_, i) => `${(i + 8).toString().padStart(2, '0')}:00`);
  }, []);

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
    if (currentStep === 1) setCurrentStep(2);
    else if (currentStep === 2) {
      if (!description.trim()) {
        Alert.alert("Missing Details", "Please describe your problem.");
        return;
      }
      setCurrentStep(3);
    } else if (currentStep === 3) {
      if (!pickedLocation) {
        Alert.alert("Missing Location", "Please select a location or use 'Skip Location'.");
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
      const auth = await Geolocation.requestAuthorization('whenInUse');
      return auth === 'granted';
    }
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      );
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
         Alert.alert("Success", "Current location acquired!");
      } catch (e) {
         Alert.alert("Error", "Could not get current location. Check device settings.");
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
      Alert.alert("Missing Details", "Please describe your problem.");
      isBookingRef.current = false;
      return;
    }
    if (!pickedLocation && !skipLocationCheck) { 
       Alert.alert("Missing Location", "Please select a location on the map or use your current GPS location.");
       isBookingRef.current = false;
       return;
    }

    const user = auth.currentUser;
    if (!user) {
      Alert.alert("Authentication Required", "You must be logged in to book a service.");
      return;
    }

    setLoading(true);
    try {

      const bookingData = {
        userId: user.uid,
        userName: user.displayName || "Client User",
        proId: pro.id,
        proUserId: pro.userId || pro.proUserId || null,
        proName: pro.name || pro.job || "Professional Service",
        date: selectedDate,
        slot: selectedSlot,
        description: description,
        imageUri: imageUri || null,
        price: pro.price,
        status: "pending",
        lat: pickedLocation ? pickedLocation.lat : null,
        lng: pickedLocation ? pickedLocation.lng : null,
        createdAt: new Date().toISOString()
      };

      console.log('Attempting to create booking:', bookingData);
      const bookingDoc = await addDoc(collection(db, 'bookings'), bookingData);

      // Create a notification for the professional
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
        
        // Trigger Push Notification
        await require('../src/services/notificationService').default.sendVercelPush(
          db,
          bookingData.proUserId,
          'Nouvelle Réservation',
          bodyMsg,
          { type: 'booking_request' }
        );
      }

      Alert.alert("Confirmed", "Booking successful!", [
        { text: "OK", onPress: () => navigation.navigate('Home') }
      ]);
    } catch (error) {
      console.error("Booking Error Detail:", error);
      let errorMsg = error.message;
      if (error.code === 'permission-denied') {
        errorMsg = "Database Permission Denied. Please ensure you have updated your Firebase Rules as instructed.";
      }
      Alert.alert("Booking Error", errorMsg);
    } finally {
      setLoading(false);
      isBookingRef.current = false;
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => {
            if (currentStep > 1) setCurrentStep(currentStep - 1);
            else navigation.goBack();
        }}>
            <ChevronLeft size={28} color="#1e293b" />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
            <Text style={styles.headerTitle}>BOOKING</Text>
            <Text style={{ fontSize: 10, color: '#94a3b8', fontWeight: 'bold' }}>STEP {currentStep} OF 4</Text>
        </View>
        <View style={{ width: 28 }} />
      </View>

      <View style={styles.stepperContainer}>
        {['SCHEDULE', 'DETAILS', 'LOCATION', 'REVIEW'].map((step, index) => {
            const isActive = currentStep === index + 1;
            const isPast = currentStep > index + 1;
            return (
                <View key={step} style={styles.stepItemWrapper}>
                    <View style={[styles.stepCircle, isActive ? styles.stepCircleActive : (isPast ? styles.stepCirclePast : {})]}>
                        <CheckCircle2 size={18} color={isPast ? '#3b82f6' : (isActive ? '#fff' : '#cbd5e1')} />
                    </View>
                    <Text style={[styles.stepLabel, isActive && styles.stepLabelActive, isPast && styles.stepLabelPast]}>{step}</Text>
                </View>
            );
        })}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {currentStep === 1 && (
            <>
                <Text style={styles.sectionTitle}>Choose a Date</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dateList}>
                  {dates.map((item) => {
                    const isUnavailable = unavailableDates.includes(item.id);
                    const isFull = fullDates.includes(item.id);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => !isUnavailable && setSelectedDate(item.id)}
                        disabled={isUnavailable}
                        style={[
                          styles.dateCard,
                          selectedDate === item.id && styles.dateCardSelected,
                          isUnavailable && { backgroundColor: isFull ? '#fef3c7' : '#fee2e2', borderColor: isFull ? '#f59e0b' : '#ef4444', borderWidth: 1 }
                        ]}
                      >
                        <Text style={[styles.dateDay, selectedDate === item.id && styles.textWhite, isUnavailable && { color: isFull ? '#d97706' : '#ef4444' }]}>
                          {item.dayName}
                        </Text>
                        <Text style={[styles.dateNumber, selectedDate === item.id && styles.textWhite, isUnavailable && { color: isFull ? '#d97706' : '#ef4444' }]}>
                          {item.dayNumber}
                        </Text>
                        {isUnavailable && <Text style={{ fontSize: 10, color: isFull ? '#d97706' : '#ef4444', fontWeight: 'bold', marginTop: 2 }}>{isFull ? 'FULL' : 'OFF'}</Text>}
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={styles.sectionTitle}>Time Slot (Hours)</Text>
                <View style={styles.timeGrid}>
                  {availableHours.map((time) => (
                    <TouchableOpacity 
                      key={time} 
                      style={[styles.timeChip, selectedSlot === time && styles.timeChipActive]} 
                      onPress={() => setSelectedSlot(time)}
                    >
                      <Text style={[styles.timeChipText, selectedSlot === time && styles.timeChipTextActive]}>{time}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
            </>
        )}

        {currentStep === 2 && (
            <>
                <Text style={styles.sectionTitle}>Mission Details</Text>
                <View style={styles.inputCard}>
                  <TextInput
                    placeholder="Describe your problem here..."
                    multiline
                    style={styles.textInput}
                    value={description}
                    onChangeText={setDescription}
                  />
                </View>
                <TouchableOpacity style={styles.photoButton} onPress={handlePickImage}>
                  {imageUri ? <ImageIcon size={22} color="#3b82f6" /> : <Camera size={22} color="#1e293b" />}
                  <Text style={[styles.photoButtonText, imageUri && { color: '#3b82f6' }]}>
                      {imageUri ? "Photo Attached (Tap to change)" : "+ Add a photo of the damage"}
                  </Text>
                </TouchableOpacity>
                {imageUri && (
                    <Image source={{ uri: imageUri }} style={{ width: '100%', height: 150, borderRadius: 15, marginBottom: 20 }} />
                )}
            </>
        )}

        {currentStep === 3 && (
            <>
                <Text style={styles.sectionTitle}>Service Location</Text>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 15 }}>
                  <TouchableOpacity 
                     style={[styles.locationBtn, { flex: 1, backgroundColor: '#eff6ff', borderColor: '#3b82f6', borderWidth: 1 }]}
                     onPress={() => setMapModalVisible(true)}
                  >
                     <MapPin size={20} color="#3b82f6" />
                     <Text style={{ color: '#3b82f6', fontWeight: 'bold', marginLeft: 8 }}>{pickedLocation ? 'Change Pin' : 'Pick on Map'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity 
                     style={[styles.locationBtn, { flex: 1, backgroundColor: '#f0fdf4', borderColor: '#22c55e', borderWidth: 1 }]}
                     onPress={fetchCurrentLocation}
                     disabled={fetchingLocation}
                  >
                     {fetchingLocation ? <ActivityIndicator size="small" color="#22c55e" /> : <Navigation size={20} color="#22c55e" />}
                     <Text style={{ color: '#16a34a', fontWeight: 'bold', marginLeft: 8 }}>Use GPS</Text>
                  </TouchableOpacity>
                </View>
                
                {pickedLocation && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 25, backgroundColor: '#dcfce7', padding: 12, borderRadius: 12 }}>
                    <CheckCircle2 size={18} color="#16a34a" />
                    <Text style={{ color: '#16a34a', fontWeight: 'bold', marginLeft: 8, flex: 1 }}>Location selected!</Text>
                  </View>
                )}
                
                <View style={{ marginVertical: 20 }}>
                    <Text style={{ textAlign: 'center', color: '#64748b', marginBottom: 10 }}>Or skip and proceed without a location</Text>
                    <TouchableOpacity style={[styles.totalButton, { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#cbd5e1' }]} onPress={handleSkipLocation} disabled={loading}>
                        <Text style={[styles.totalButtonText, { color: '#64748b' }]}>SKIP LOCATION & BOOK</Text>
                    </TouchableOpacity>
                </View>
            </>
        )}

        {currentStep === 4 && (
            <>
                <Text style={styles.sectionTitle}>Review Summary</Text>
                <View style={styles.inputCard}>
                    <Text style={{fontWeight: 'bold', marginBottom: 5}}>Professional: {pro.name || pro.job}</Text>
                    <Text style={{color: '#475569', marginBottom: 15}}>{selectedDate} - {selectedSlot}</Text>
                    <Text style={{fontWeight: 'bold', marginBottom: 5}}>Problem Description:</Text>
                    <Text style={{color: '#475569', marginBottom: 15}}>{description}</Text>
                    <Text style={{fontWeight: 'bold', marginBottom: 5}}>Location:</Text>
                    <Text style={{color: '#475569'}}>{pickedLocation ? "Provided via Map/GPS" : "Not Provided"}</Text>
                </View>
            </>
        )}

        {currentStep < 4 ? (
            <TouchableOpacity style={styles.totalButton} onPress={handleNext}>
                <Text style={styles.totalButtonText}>CONTINUE</Text>
            </TouchableOpacity>
        ) : (
            <TouchableOpacity style={styles.totalButton} onPress={() => handleBooking(false)} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.totalButtonText}>CONFIRM & BOOK</Text>
                )}
            </TouchableOpacity>
        )}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Map Modal */}
      <Modal visible={mapModalVisible} animationType="slide">
         <View style={[styles.header, { elevation: 2, padding: 15 }]}>
            <TouchableOpacity onPress={() => setMapModalVisible(false)}><ChevronLeft size={28} color="#1e293b" /></TouchableOpacity>
            <Text style={styles.headerTitle}>Tap to Place Pin</Text>
            <TouchableOpacity onPress={() => setMapModalVisible(false)}>
               <Text style={{ color: '#3b82f6', fontWeight: 'bold', fontSize: 16 }}>Done</Text>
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
  stepperContainer: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 15, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  stepItemWrapper: { alignItems: 'center', flex: 1 },
  stepCircle: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#f1f5f9', justifyContent: 'center', alignItems: 'center', marginBottom: 5 },
  stepCircleActive: { backgroundColor: '#3b82f6', elevation: 3 },
  stepCirclePast: { backgroundColor: '#eff6ff' },
  stepLabel: { fontSize: 9, color: '#94a3b8', fontWeight: 'bold' },
  stepLabelActive: { color: '#3b82f6' },
  stepLabelPast: { color: '#3b82f6' },
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15, backgroundColor: '#fff' },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#1e293b', letterSpacing: 1 },
  scrollContent: { padding: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '800', marginBottom: 20, color: '#1e293b' },
  dateList: { flexDirection: 'row', marginBottom: 25 },
  dateCard: { backgroundColor: '#fff', width: 75, height: 95, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginRight: 12, elevation: 2 },
  dateCardSelected: { backgroundColor: '#3b82f6', elevation: 5 },
  dateDay: { fontSize: 13, color: '#64748b', fontWeight: 'bold' },
  dateNumber: { fontSize: 24, fontWeight: '900', marginTop: 4 },
  textWhite: { color: '#fff' },
  timeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 25 },
  timeChip: { paddingVertical: 12, paddingHorizontal: 20, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: '#e2e8f0', minWidth: '30%', alignItems: 'center' },
  timeChipActive: { backgroundColor: '#3b82f6', borderColor: '#3b82f6' },
  timeChipText: { fontSize: 16, fontWeight: '700', color: '#475569' },
  timeChipTextActive: { color: '#fff' },
  inputCard: { backgroundColor: '#fff', borderRadius: 18, padding: 18, minHeight: 120, marginBottom: 15, borderWidth: 1, borderColor: '#e2e8f0', elevation: 1 },
  textInput: { flex: 1, fontSize: 15, textAlignVertical: 'top', color: '#000' },
  photoButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#cbd5e1', borderStyle: 'dashed', marginBottom: 30, backgroundColor: '#f8fafc' },
  photoButtonText: { marginLeft: 10, fontWeight: '600', color: '#64748b' },
  locationBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 15, borderRadius: 16, elevation: 1 },
  totalButton: { backgroundColor: '#3b82f6', height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', elevation: 4 },
  totalButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold', letterSpacing: 1 }
});

export default BookingScreen;