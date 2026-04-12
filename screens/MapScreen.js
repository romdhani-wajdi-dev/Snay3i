import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Platform, Linking } from 'react-native';
import WebView from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Navigation } from 'lucide-react-native';
import Geolocation from 'react-native-geolocation-service';

// Leaflet HTML Template
const getLeafletHTML = (currentLocation, booking, allPros) => {
  const providers = allPros ? allPros.map(p => ({
    lat: p.lat,
    lng: p.lng,
    name: p.name,
    job: p.job,
    city: p.city || p.location || ''
  })) : [];

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Leaflet Map</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          body { margin: 0; padding: 0; }
          #map { height: 100vh; width: 100vw; }
          .marker-pin {
            width: 30px; height: 30px;
            border-radius: 50% 50% 50% 0;
            background: #2563eb;
            position: absolute;
            transform: rotate(-45deg);
            left: 50%; top: 50%;
            margin: -15px 0 0 -15px;
            display: flex; align-items: center; justify-content: center;
            border: 2px solid white;
          }
          .marker-pin::after {
            content: ''; width: 24px; height: 24px;
            margin: 3px 0 0 3px; background: #fff;
            position: absolute; border-radius: 50%;
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var map = L.map('map', { zoomControl: false }).setView([35.8, 10.18], 7);
          
          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
          }).addTo(map);

          var markers = [];

          // Current User Marker
          if (${!!currentLocation}) {
            var userIcon = L.divIcon({
              className: 'custom-div-icon',
              html: "<div style='background-color:#2563eb; color:white; border-radius:50%; width:20px; height:20px; border:2px solid white;'></div>",
              iconSize: [20, 20],
              iconAnchor: [10, 10]
            });
            L.marker([${currentLocation?.latitude || 0}, ${currentLocation?.longitude || 0}], { icon: userIcon }).addTo(map).bindPopup('Your Location');
            markers.push([${currentLocation?.latitude || 0}, ${currentLocation?.longitude || 0}]);
          }

          // Single Booking Marker
          if (${!!booking?.lat}) {
            var clientIcon = L.divIcon({
              className: 'custom-div-icon',
              html: "<div style='background-color:#ef4444; color:white; border-radius:50%; width:20px; height:20px; border:2px solid white;'></div>",
              iconSize: [20, 20],
              iconAnchor: [10, 10]
            });
            L.marker([${booking?.lat || 0}, ${booking?.lng || 0}], { icon: clientIcon }).addTo(map).bindPopup('Client: ${booking?.userName || "Client"}');
            markers.push([${booking?.lat || 0}, ${booking?.lng || 0}]);
          }

          // All Pros Markers
          var pros = ${JSON.stringify(providers)};
          pros.forEach(function(pro) {
            if (pro.lat) {
              var proIcon = L.divIcon({
                className: 'custom-div-icon',
                html: "<div style='background-color:#22c55e; color:white; border-radius:50%; width:20px; height:20px; border:2px solid white;'></div>",
                iconSize: [20, 20],
                iconAnchor: [10, 10]
              });
              L.marker([pro.lat, pro.lng], { icon: proIcon }).addTo(map).bindPopup('<b>' + pro.name + '</b><br/>' + pro.job + (pro.city ? '<br/>' + pro.city : ''));
              markers.push([pro.lat, pro.lng]);
            }
          });

          if (markers.length > 0) {
            map.fitBounds(markers, { padding: [50, 50] });
          }
        </script>
      </body>
    </html>
  `;
};

const MapScreen = ({ route, navigation }) => {
  const { booking, allPros } = route.params || {};
  const [currentLocation, setCurrentLocation] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Use GPS on Android/iOS. (Your old code didn't request location on native.)
    const getLocation = async () => {
      try {
        console.log('MapScreen mounted: requesting location');
        if (Platform.OS === 'web') {
          // Not used in Android emulator, but keeps the screen portable.
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setCurrentLocation({
                latitude: pos.coords.latitude,
                longitude: pos.coords.longitude,
              });
              console.log('MapScreen: got web location', pos.coords.latitude, pos.coords.longitude);
              setLoading(false);
            },
            (err) => {
              console.log('MapScreen: web location error', err);
              setLoading(false);
            },
          );
          return;
        }

        // Android: this triggers runtime permission flow (when supported by the device/emulator).
        Geolocation.requestAuthorization('whenInUse');

        Geolocation.getCurrentPosition(
          (pos) => {
            setCurrentLocation({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
            console.log('MapScreen: got native location', pos.coords.latitude, pos.coords.longitude);
            setLoading(false);
          },
          (err) => {
            console.log('MapScreen: native location error', err);
            setLoading(false);
          },
          {
            enableHighAccuracy: true,
            timeout: 15000,
            maximumAge: 10000,
          },
        );
      } catch (e) {
        console.log('MapScreen: location exception', e);
        setLoading(false);
      }
    };

    getLocation();
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={28} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{booking ? 'Route to Client' : 'Nearby Services'}</Text>
      </View>

      <WebView
        originWhitelist={['*']}
        source={{ html: getLeafletHTML(currentLocation, booking, allPros) }}
        style={styles.map}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        startInLoadingState={true}
        renderLoading={() => (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#3b82f6" />
          </View>
        )}
      />

      {booking && (
        <View style={styles.clientCard}>
          <View style={styles.clientInfo}>
            <Text style={styles.clientName}>{booking.userName || "Client"}</Text>
            <Text style={styles.clientService}>{booking.proName || "Service Requested"}</Text>
          </View>
          <TouchableOpacity 
            style={styles.navBtn}
            onPress={() => {
              const url = Platform.select({
                ios: `maps:0,0?q=${booking.lat},${booking.lng}`,
                android: `geo:0,0?q=${booking.lat},${booking.lng}(${booking.userName})`,
              });
              if (url) Linking.openURL(url);
            }}
          >
            <Navigation size={20} color="#fff" />
            <Text style={styles.navText}>Navigate</Text>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    backgroundColor: '#fff',
    zIndex: 10
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b', marginLeft: 16 },
  backBtn: { padding: 4 },
  map: { flex: 1 },
  loadingContainer: { 
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
    justifyContent: 'center', 
    alignItems: 'center' 
  },
  clientCard: {
    position: 'absolute',
    bottom: 30,
    left: 20,
    right: 20,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 }
  },
  clientInfo: { flex: 1 },
  clientName: { fontSize: 18, fontWeight: 'bold', color: '#1e293b' },
  clientService: { fontSize: 14, color: '#64748b', marginTop: 2 },
  navBtn: {
    backgroundColor: '#3b82f6',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    gap: 8
  },
  navText: { color: '#fff', fontWeight: 'bold' }
});

export default MapScreen;
