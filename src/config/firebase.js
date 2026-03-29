import { initializeApp } from 'firebase/app';
import { getAuth, initializeAuth, getReactNativePersistence } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Your web app's Firebase configuration (STAYING ON monprojet-12cac)
const firebaseConfig = {
  apiKey: "AIzaSyD7VRsjeGx3VCtc0fpwFeToAuI6q-cvh2I",
  authDomain: "monprojet-12cac.firebaseapp.com",
  projectId: "monprojet-12cac",
  storageBucket: "monprojet-12cac.firebasestorage.app",
  messagingSenderId: "1003203015443",
  appId: "1:1003203015443:web:82db451cc8833b9a6320e6",
  measurementId: "G-R3J2G7BN0D"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// Initialize Auth with AsyncStorage persistence for React Native
const auth = initializeAuth(app, {
  persistence: getReactNativePersistence(AsyncStorage)
});

// Initialize Firestore
const db = getFirestore(app);

// Initialize Storage
const storage = getStorage(app);

export { app, auth, db, storage };
