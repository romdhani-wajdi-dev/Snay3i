import React, { useState, useMemo, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, StatusBar, Alert, ActivityIndicator, PermissionsAndroid, Platform, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, CheckCircle2, Circle, ChevronLeft, MapPin, Navigation } from 'lucide-react-native';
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
          var initialLat = ${lat || 48.8566};
          var initialLng = ${lng || 2.3522};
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

  const [selectedDate, setSelectedDate] = useState(dates[0].id);
  const [selectedSlot, setSelectedSlot] = useState('Afternoon');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [unavailableDates, setUnavailableDates] = useState([]);
  const [pickedLocation, setPickedLocation] = useState(null);
  const [mapModalVisible, setMapModalVisible] = useState(false);
  const [fetchingLocation, setFetchingLocation] = useState(false);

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

  const handleBooking = async () => {
    if (!description.trim()) {
      Alert.alert("Missing Details", "Please describe your problem.");
      return;
    }
    if (!pickedLocation) { 
       Alert.alert("Missing Location", "Please select a location on the map or use your current GPS location.");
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
        price: pro.price,
        status: "pending",
        lat: pickedLocation.lat,
        lng: pickedLocation.lng,
        createdAt: new Date().toISOString()
      };

      console.log('Attempting to create booking:', bookingData);
      const bookingDoc = await addDoc(collection(db, 'bookings'), bookingData);

      // Create a notification for the professional
      if (bookingData.proUserId) {
        await addDoc(collection(db, 'notifications'), {
          targetUserId: bookingData.proUserId,
          bookingId: bookingDoc.id,
          type: 'booking_request',
          message: `Nouvelle réservation de ${user.displayName || 'un client'} pour ${pro.job || 'votre service'} le ${selectedDate}.`,
          read: false,
          bookingData: bookingData,
          createdAt: new Date().toISOString()
        });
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
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}><ChevronLeft size={28} color="#1e293b" /></TouchableOpacity>
        <Text style={styles.headerTitle}>BOOK SERVICE</Text>
        <View style={{ width: 28 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.sectionTitle}>1. CHOOSE A DATE</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dateList}>
          {dates.map((item) => {
            const isUnavailable = unavailableDates.includes(item.id);
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => !isUnavailable && setSelectedDate(item.id)}
                disabled={isUnavailable}
                style={[
                  styles.dateCard,
                  selectedDate === item.id && styles.dateCardSelected,
                  isUnavailable && { backgroundColor: '#fee2e2', borderColor: '#ef4444', borderWidth: 1 }
                ]}
              >
                <Text style={[styles.dateDay, selectedDate === item.id && styles.textWhite, isUnavailable && { color: '#ef4444' }]}>
                  {item.dayName}
                </Text>
                <Text style={[styles.dateNumber, selectedDate === item.id && styles.textWhite, isUnavailable && { color: '#ef4444' }]}>
                  {item.dayNumber}
                </Text>
                {isUnavailable && <Text style={{ fontSize: 10, color: '#ef4444', fontWeight: 'bold', marginTop: 2 }}>OFF</Text>}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <Text style={styles.sectionTitle}>2. TIME SLOT</Text>
        <View style={styles.slotContainer}>
          {['Morning', 'Afternoon'].map((slot) => (
            <TouchableOpacity key={slot} style={[styles.slotOption, selectedSlot === slot && styles.slotOptionActive]} onPress={() => setSelectedSlot(slot)}>
              {selectedSlot === slot ? <CheckCircle2 size={24} color="#3b82f6" /> : <Circle size={24} color="#cbd5e1" />}
              <Text style={styles.slotText}>{slot === 'Morning' ? 'Morning (8:00 - 12:00)' : 'Afternoon (14:00 - 18:00)'}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.sectionTitle}>3. MISSION DETAILS</Text>
        <View style={styles.inputCard}>
          <TextInput
            placeholder="Describe your problem here..."
            multiline
            style={styles.textInput}
            value={description}
            onChangeText={setDescription}
          />
        </View>
        <TouchableOpacity style={styles.photoButton}>
          <Camera size={22} color="#1e293b" />
          <Text style={styles.photoButtonText}>+ Add a photo of the damage</Text>
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>4. SERVICE LOCATION</Text>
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

        <TouchableOpacity style={styles.totalButton} onPress={handleBooking} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.totalButtonText}>TOTAL ESTIMATED: {pro.price}€</Text>
          )}
        </TouchableOpacity>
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
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 15, backgroundColor: '#fff' },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#1e293b' },
  scrollContent: { padding: 20 },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 15, color: '#1e293b' },
  dateList: { flexDirection: 'row', marginBottom: 25 },
  dateCard: { backgroundColor: '#fff', width: 70, height: 85, borderRadius: 15, justifyContent: 'center', alignItems: 'center', marginRight: 10, elevation: 3 },
  dateCardSelected: { backgroundColor: '#3b82f6' },
  dateDay: { fontSize: 13, color: '#64748b' },
  dateNumber: { fontSize: 22, fontWeight: 'bold' },
  textWhite: { color: '#fff' },
  slotContainer: { marginBottom: 25 },
  slotOption: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', padding: 15, borderRadius: 15, marginBottom: 10, borderWidth: 1, borderColor: '#f1f5f9' },
  slotOptionActive: { borderColor: '#3b82f6', backgroundColor: '#f0f7ff' },
  slotText: { marginLeft: 10, fontSize: 15, color: '#64748b', fontWeight: 'bold' },
  inputCard: { backgroundColor: '#fff', borderRadius: 15, padding: 15, minHeight: 120, marginBottom: 15, borderWidth: 1, borderColor: '#e2e8f0', elevation: 1 },
  textInput: { flex: 1, fontSize: 15, textAlignVertical: 'top', color: '#1e293b' },
  photoButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#cbd5e1', borderStyle: 'dashed', marginBottom: 30 },
  photoButtonText: { marginLeft: 10, fontWeight: '600', color: '#475569' },
  locationBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 12, borderRadius: 12 },
  totalButton: { backgroundColor: '#3b82f6', height: 60, borderRadius: 30, justifyContent: 'center', alignItems: 'center', elevation: 4 },
  totalButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' }
});

export default BookingScreen;