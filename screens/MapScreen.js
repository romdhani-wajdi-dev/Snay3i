import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Linking,
  PermissionsAndroid,
  Alert,
  Image,
} from 'react-native';
import WebView from 'react-native-webview';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, Navigation, Crosshair, Check, MapPin } from 'lucide-react-native';
import Geolocation from 'react-native-geolocation-service';
import GOVERNORATE_BOUNDS from '../src/data/governorateBounds';

// ─── Mode constants ────────────────────────────────────────
// 'discovery'  → Client views all pros in area (from HomeScreen MapPin button)
// 'pinDrop'    → Professional drops a pin to set service location (from Add Service)
// 'booking'    → Navigate to client's booking location (from ManageService)
// ────────────────────────────────────────────────────────────

const getLeafletHTML = (mode, currentLocation, booking, allPros, droppedPin, regionBounds) => {
  const providers = allPros
    ? allPros
        .filter((p) => p.lat && p.lng)
        .map((p) => ({
          lat: p.lat,
          lng: p.lng,
          name: p.name || '',
          job: p.job || '',
          city: p.city || p.location || '',
          price: p.price || '',
          rating: p.rating || 'New',
          id: p.id || '',
          image: p.image || p.avatar || '',
        }))
    : [];

  const hasUser = !!currentLocation;
  const userLat = currentLocation?.latitude || 0;
  const userLng = currentLocation?.longitude || 0;
  const hasBooking = !!booking?.lat;
  const bookingLat = booking?.lat || 0;
  const bookingLng = booking?.lng || 0;
  const hasDrop = !!droppedPin;
  const dropLat = droppedPin?.lat || userLat || 35.8;
  const dropLng = droppedPin?.lng || userLng || 10.18;

  // Region boundary for geofence visualization
  const hasBounds = !!regionBounds;
  const bMinLat = regionBounds?.minLat || 0;
  const bMaxLat = regionBounds?.maxLat || 0;
  const bMinLng = regionBounds?.minLng || 0;
  const bMaxLng = regionBounds?.maxLng || 0;

  return `
    <!DOCTYPE html>
    <html>
      <head>
        <title>Sna3i Map</title>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { margin: 0; padding: 0; }
          #map { height: 100vh; width: 100vw; }
          .pro-popup { font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
          .pro-popup .name { font-weight: 700; font-size: 14px; color: #1e293b; }
          .pro-popup .job { font-size: 12px; color: #64748b; margin-top: 2px; }
          .pro-popup .meta { font-size: 11px; color: #94a3b8; margin-top: 4px; }
          .pro-popup .rating { color: #d97706; font-weight: 700; }
          .pro-popup .price { color: #2563eb; font-weight: 700; }
          .pro-popup .view-btn {
            display: inline-block; margin-top: 8px; padding: 6px 14px;
            background: #2563eb; color: #fff; border-radius: 8px; font-size: 12px;
            font-weight: 600; text-decoration: none; cursor: pointer; border: none;
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <script>
          var mode = '${mode}';
          var map = L.map('map', { zoomControl: false }).setView([${hasUser ? userLat : 35.8}, ${hasUser ? userLng : 10.18}], ${hasUser ? 13 : 7});

          L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap'
          }).addTo(map);

          var markers = [];

          // ─── Region boundary rectangle (pinDrop mode) ───
          ${hasBounds && mode === 'pinDrop' ? `
          var regionRect = L.rectangle(
            [[${bMinLat}, ${bMinLng}], [${bMaxLat}, ${bMaxLng}]],
            { color: '#2563eb', weight: 2, fillOpacity: 0.06, dashArray: '8 4' }
          ).addTo(map);
          ` : ''}

          // ─── User location marker ───
          ${hasUser ? `
          var userIcon = L.divIcon({
            className: 'custom-div-icon',
            html: "<div style='background:#2563eb; width:16px; height:16px; border-radius:50%; border:3px solid white; box-shadow:0 0 8px rgba(37,99,235,0.5);'></div>",
            iconSize: [16, 16],
            iconAnchor: [8, 8]
          });
          L.marker([${userLat}, ${userLng}], { icon: userIcon, zIndexOffset: 1000 }).addTo(map).bindPopup('<b>Your Location</b>');
          markers.push([${userLat}, ${userLng}]);
          ` : ''}

          // ─── Booking marker ───
          ${hasBooking ? `
          var clientIcon = L.divIcon({
            className: 'custom-div-icon',
            html: "<div style='background:#ef4444; width:20px; height:20px; border-radius:50%; border:3px solid white; box-shadow:0 0 8px rgba(239,68,68,0.5);'></div>",
            iconSize: [20, 20],
            iconAnchor: [10, 10]
          });
          L.marker([${bookingLat}, ${bookingLng}], { icon: clientIcon }).addTo(map).bindPopup('<b>${(booking?.userName || 'Client').replace(/'/g, "\\'")}</b>');
          markers.push([${bookingLat}, ${bookingLng}]);
          ` : ''}

          // ─── Draggable pin (pinDrop mode) ───
          ${mode === 'pinDrop' ? `
          var dropIcon = L.divIcon({
            className: 'custom-div-icon',
            html: "<div style='position:relative;'><div style='background:#ef4444; width:30px; height:30px; border-radius:50% 50% 50% 0; transform:rotate(-45deg); border:3px solid white; box-shadow:0 2px 8px rgba(0,0,0,0.3);'></div></div>",
            iconSize: [30, 30],
            iconAnchor: [15, 30]
          });
          var draggableMarker = L.marker([${dropLat}, ${dropLng}], { icon: dropIcon, draggable: true }).addTo(map);
          draggableMarker.bindPopup('Drag me to your service location').openPopup();
          markers.push([${dropLat}, ${dropLng}]);

          draggableMarker.on('dragend', function(e) {
            var pos = e.target.getLatLng();
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pinMoved', lat: pos.lat, lng: pos.lng }));
          });

          // Also allow tap to move the pin
          map.on('click', function(e) {
            draggableMarker.setLatLng(e.latlng);
            window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pinMoved', lat: e.latlng.lat, lng: e.latlng.lng }));
          });
          ` : ''}

          // ─── Pro markers (discovery mode) ───
          ${mode === 'discovery' ? `
          var pros = ${JSON.stringify(providers)};
          var categoryColors = {
            'Plumbing': '#3b82f6', 'Electrical': '#f59e0b', 'Handyman': '#8b5cf6',
            'Cleaning': '#10b981', 'Gardening': '#22c55e', 'IT Support': '#6366f1',
            'Carpentry': '#a855f7', 'Painting': '#ec4899', 'Moving': '#f97316',
            'Tutoring': '#14b8a6', 'default': '#3b82f6'
          };

          pros.forEach(function(pro) {
            var color = categoryColors[pro.job] || categoryColors['default'] || '#22c55e';
            var proIcon = L.divIcon({
              className: 'custom-div-icon',
              html: "<div style='background:" + color + "; width:22px; height:22px; border-radius:50%; border:3px solid white; box-shadow:0 2px 6px rgba(0,0,0,0.25); display:flex; align-items:center; justify-content:center;'><span style='color:white; font-size:10px; font-weight:bold;'>★</span></div>",
              iconSize: [22, 22],
              iconAnchor: [11, 11]
            });

            var popupHtml = '<div class="pro-popup">'
              + '<div class="name">' + pro.name + '</div>'
              + '<div class="job">' + pro.job + '</div>'
              + '<div class="meta"><span class="rating">★ ' + pro.rating + '</span> · <span class="price">' + (pro.price ? pro.price + ' DT/h' : 'Quote') + '</span></div>'
              + (pro.city ? '<div class="meta">📍 ' + pro.city + '</div>' : '')
              + '<button class="view-btn" onclick="window.ReactNativeWebView.postMessage(JSON.stringify({type:\\'viewPro\\', id:\\'' + pro.id + '\\'}))" >View Profile</button>'
              + '</div>';

            L.marker([pro.lat, pro.lng], { icon: proIcon }).addTo(map).bindPopup(popupHtml);
            markers.push([pro.lat, pro.lng]);
          });
          ` : ''}

          // ─── Fit bounds ───
          if (markers.length > 1) {
            map.fitBounds(markers, { padding: [50, 50], maxZoom: 14 });
          } else if (markers.length === 1) {
            map.setView(markers[0], 13);
          }

          // ─── Center on user function (called from RN) ───
          window.centerOnUser = function(lat, lng) {
            map.setView([lat, lng], 15, { animate: true });
          };

          // ─── Move pin function (called from RN for pinDrop) ───
          window.movePinToUser = function(lat, lng) {
            if (typeof draggableMarker !== 'undefined') {
              draggableMarker.setLatLng([lat, lng]);
              map.setView([lat, lng], 15, { animate: true });
              window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'pinMoved', lat: lat, lng: lng }));
            }
          };
        </script>
      </body>
    </html>
  `;
};

const MapScreen = ({ route, navigation }) => {
  const { booking, allPros, mode: paramMode, userRegion, onSelectLocation } = route.params || {};
  const mode = paramMode || (booking ? 'booking' : allPros ? 'discovery' : 'discovery');
  
  const [currentLocation, setCurrentLocation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [droppedPin, setDroppedPin] = useState(null);
  const [validationError, setValidationError] = useState('');
  const webViewRef = useRef(null);

  // Get region bounds for geofencing
  const regionBounds = userRegion ? GOVERNORATE_BOUNDS[userRegion] : null;

  useEffect(() => {
    const getLocation = async () => {
      try {
        if (Platform.OS === 'android') {
          const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
            {
              title: 'Location Permission',
              message: 'This app needs access to your location to show nearby services.',
              buttonPositive: 'OK',
            }
          );
          if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
            setLoading(false);
            return;
          }
        } else {
          Geolocation.requestAuthorization('whenInUse');
        }

        Geolocation.getCurrentPosition(
          (pos) => {
            const loc = {
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            };
            setCurrentLocation(loc);
            if (mode === 'pinDrop' && !droppedPin) {
              setDroppedPin({ lat: loc.latitude, lng: loc.longitude });
            }
            setLoading(false);
          },
          (err) => {
            console.log('MapScreen: location error', err);
            // If pinDrop mode and we have regionBounds, use region center
            if (mode === 'pinDrop' && regionBounds) {
              setDroppedPin({ lat: regionBounds.center.lat, lng: regionBounds.center.lng });
            }
            setLoading(false);
          },
          { enableHighAccuracy: true, timeout: 15000, maximumAge: 10000 }
        );
      } catch (e) {
        console.log('MapScreen: exception', e);
        setLoading(false);
      }
    };

    getLocation();
  }, []);

  const handleCenterOnUser = () => {
    if (currentLocation) {
      webViewRef.current?.injectJavaScript(
        `window.centerOnUser(${currentLocation.latitude}, ${currentLocation.longitude}); true;`
      );
    } else {
      // Try to get location again
      Geolocation.getCurrentPosition(
        (pos) => {
          const loc = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
          setCurrentLocation(loc);
          webViewRef.current?.injectJavaScript(
            `window.centerOnUser(${loc.latitude}, ${loc.longitude}); true;`
          );
        },
        () => Alert.alert('Location Error', 'Could not get your current location. Please enable GPS.'),
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
      );
    }
  };

  const handleMovePinToUser = () => {
    if (currentLocation) {
      webViewRef.current?.injectJavaScript(
        `window.movePinToUser(${currentLocation.latitude}, ${currentLocation.longitude}); true;`
      );
    } else {
      Alert.alert('Location Error', 'Could not get your current location.');
    }
  };

  const validateGeofence = (lat, lng) => {
    if (!regionBounds) return true;
    return (
      lat >= regionBounds.minLat &&
      lat <= regionBounds.maxLat &&
      lng >= regionBounds.minLng &&
      lng <= regionBounds.maxLng
    );
  };

  const handleWebViewMessage = (event) => {
    try {
      const data = JSON.parse(event.nativeEvent.data);

      if (data.type === 'pinMoved') {
        const { lat, lng } = data;
        setDroppedPin({ lat, lng });

        if (regionBounds && !validateGeofence(lat, lng)) {
          setValidationError('Service location must be within your registered region.');
        } else {
          setValidationError('');
        }
      }

      if (data.type === 'viewPro') {
        const pro = (allPros || []).find((p) => p.id === data.id);
        if (pro) {
          navigation.navigate('ProfileDetail', { pro });
        }
      }
    } catch (e) {
      console.log('WebView message parse error', e);
    }
  };

  const handleConfirmPin = () => {
    if (!droppedPin) {
      Alert.alert('Error', 'Please place a pin on the map.');
      return;
    }

    if (regionBounds && !validateGeofence(droppedPin.lat, droppedPin.lng)) {
      Alert.alert(
        'Location Error',
        'Service location must be within your registered region. Please move the pin inside the highlighted area.'
      );
      return;
    }

    if (onSelectLocation) {
      onSelectLocation({ lat: droppedPin.lat, lng: droppedPin.lng });
      navigation.goBack();
    } else {
      // Navigate back with selected location using merge to prevent unmounting previous state
      navigation.navigate({
        name: 'UserProfile',
        params: { selectedLocation: { lat: droppedPin.lat, lng: droppedPin.lng } },
        merge: true,
      });
    }
  };

  const getTitle = () => {
    switch (mode) {
      case 'pinDrop': return 'Set Service Location';
      case 'booking': return 'Route to Client';
      default: return 'Nearby Services';
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <ChevronLeft size={28} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{getTitle()}</Text>
        {mode === 'pinDrop' ? (
          <TouchableOpacity onPress={handleConfirmPin} style={styles.confirmBtn}>
            <Check size={22} color="#fff" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {/* Validation Error Banner */}
      {validationError !== '' && (
        <View style={styles.errorBanner}>
          <MapPin size={16} color="#dc2626" />
          <Text style={styles.errorText}>{validationError}</Text>
        </View>
      )}

      <View style={{ flex: 1 }}>
        <WebView
          ref={webViewRef}
          originWhitelist={['*']}
          source={{
            html: getLeafletHTML(mode, currentLocation, booking, allPros, droppedPin, regionBounds),
          }}
          style={styles.map}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          startInLoadingState={true}
          onMessage={handleWebViewMessage}
          renderLoading={() => (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#3b82f6" />
            </View>
          )}
        />

        {/* My Location FAB */}
        <TouchableOpacity style={styles.locationFab} onPress={mode === 'pinDrop' ? handleMovePinToUser : handleCenterOnUser}>
          <Crosshair size={22} color="#2563eb" />
        </TouchableOpacity>

        {/* Pin Drop info card */}
        {mode === 'pinDrop' && (
          <View style={styles.pinDropCard}>
            <View style={styles.pinDropInfo}>
              <MapPin size={20} color="#2563eb" />
              <View style={{ marginLeft: 12, flex: 1 }}>
                <Text style={styles.pinDropTitle}>Drag the pin or tap the map</Text>
                <Text style={styles.pinDropSubtext}>
                  {droppedPin
                    ? `📍 ${droppedPin.lat.toFixed(5)}, ${droppedPin.lng.toFixed(5)}`
                    : 'Waiting for location...'}
                </Text>
                {userRegion && (
                  <Text style={styles.pinDropRegion}>Region: {userRegion}</Text>
                )}
              </View>
            </View>
            <TouchableOpacity style={styles.pinDropConfirmBtn} onPress={handleConfirmPin}>
              <Text style={styles.pinDropConfirmText}>Confirm Location</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* Booking client card (existing) */}
      {booking && mode === 'booking' && (
        <View style={styles.clientCard}>
          <View style={styles.clientInfo}>
            <Text style={styles.clientName}>{booking.userName || 'Client'}</Text>
            <Text style={styles.clientService}>{booking.proName || 'Service Requested'}</Text>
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
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    backgroundColor: '#fff',
    zIndex: 10,
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1e293b' },
  backBtn: { padding: 4 },
  confirmBtn: {
    backgroundColor: '#22c55e',
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  map: { flex: 1 },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fef2f2',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#fecaca',
  },
  errorText: {
    color: '#dc2626',
    fontSize: 13,
    fontWeight: '600',
    marginLeft: 8,
    flex: 1,
  },
  locationFab: {
    position: 'absolute',
    bottom: 180,
    right: 16,
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  pinDropCard: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 18,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  pinDropInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  pinDropTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1e293b',
  },
  pinDropSubtext: {
    fontSize: 12,
    color: '#64748b',
    marginTop: 2,
  },
  pinDropRegion: {
    fontSize: 11,
    color: '#2563eb',
    fontWeight: '600',
    marginTop: 2,
  },
  pinDropConfirmBtn: {
    backgroundColor: '#2563eb',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  pinDropConfirmText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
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
    shadowOffset: { width: 0, height: 4 },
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
    gap: 8,
  },
  navText: { color: '#fff', fontWeight: 'bold' },
});

export default MapScreen;
