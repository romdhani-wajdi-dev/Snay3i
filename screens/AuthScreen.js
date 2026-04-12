import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Dimensions, StatusBar, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { User, Mail, Lock, ArrowRight, Github, Chrome, Phone, Eye, EyeOff, MapPin, ChevronDown, Home } from 'lucide-react-native';
import { auth, db } from '../src/config/firebase';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';
import REGIONS from '../src/data/regions';

const { width } = Dimensions.get('window');

const AuthScreen = ({ navigation }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [region, setRegion] = useState('');
  const [city, setCity] = useState('');
  const [showRegionPicker, setShowRegionPicker] = useState(false);
  const [showCityPicker, setShowCityPicker] = useState(false);

  // Note: onAuthStateChanged is now handled in App.tsx for better splash screen integration.
  
  const handleAuth = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please fill in email and password.');
      return;
    }
    setLoading(true);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(auth, email, password);
        // Navigation handled globally in App.tsx
      } else {
        if (!fullName || !phoneNumber) {
          Alert.alert('Error', 'Please fill out all fields.');
          setLoading(false);
          return;
        }
        if (!region || !city) {
          Alert.alert('Error', 'Please select your Region and City.');
          setLoading(false);
          return;
        }
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        try {
          await updateProfile(user, { displayName: fullName });
          await setDoc(doc(db, 'users', user.uid), {
            uid: user.uid,
            email,
            fullName,
            phoneNumber,
            region,
            city,
            online: true,   // Set online on signup
            createdAt: new Date().toISOString()
          });
        } catch (dbError) {
          console.log("Firestore error (likely missing rules), but user was created:", dbError);
        }
        // Navigation handled globally in App.tsx
      }
    } catch (error) {
      Alert.alert('Authentication Error', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      <StatusBar barStyle="dark-content" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={styles.circleDecor} />
          <View style={styles.inner}>
            <View style={styles.header}>
              <Text style={styles.title}>{isLogin ? 'Welcome\nBack' : 'Create\nAccount'}</Text>
              <View style={styles.underline} />
            </View>

            <View style={styles.form}>
              {!isLogin && (
                <>
                  <View style={styles.inputWrapper}>
                    <User size={20} color="#94a3b8" />
                    <TextInput placeholder="Full Name" style={styles.input} placeholderTextColor="#94a3b8" value={fullName} onChangeText={setFullName} />
                  </View>
                  <View style={styles.inputWrapper}>
                    <Phone size={20} color="#94a3b8" />
                    <TextInput placeholder="Phone Number" style={styles.input} placeholderTextColor="#94a3b8" keyboardType="phone-pad" value={phoneNumber} onChangeText={setPhoneNumber} />
                  </View>
                </>
              )}

              {!isLogin && (
                <>
                  {/* Region Dropdown */}
                  <TouchableOpacity
                    style={[styles.inputWrapper, { justifyContent: 'space-between' }]}
                    onPress={() => { setShowRegionPicker(!showRegionPicker); setShowCityPicker(false); }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                      <MapPin size={20} color="#94a3b8" />
                      <Text style={[styles.input, { color: region ? '#000' : '#94a3b8' }]}>
                        {region || 'Select Region (Governorate)'}
                      </Text>
                    </View>
                    <ChevronDown size={18} color="#94a3b8" />
                  </TouchableOpacity>
                  {showRegionPicker && (
                    <ScrollView style={styles.dropdownList} nestedScrollEnabled>
                      {Object.keys(REGIONS).map(r => (
                        <TouchableOpacity
                          key={r}
                          style={[styles.dropdownItem, region === r && styles.dropdownItemActive]}
                          onPress={() => { setRegion(r); setCity(''); setShowRegionPicker(false); }}
                        >
                          <Text style={[styles.dropdownItemText, region === r && { color: '#2563eb', fontWeight: '700' }]}>{r}</Text>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  )}

                  {/* City Dropdown */}
                  {region !== '' && (
                    <>
                      <TouchableOpacity
                        style={[styles.inputWrapper, { justifyContent: 'space-between' }]}
                        onPress={() => { setShowCityPicker(!showCityPicker); setShowRegionPicker(false); }}
                      >
                        <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                          <Home size={20} color="#94a3b8" />
                          <Text style={[styles.input, { color: city ? '#000' : '#94a3b8' }]}>
                            {city || 'Select City / Delegation'}
                          </Text>
                        </View>
                        <ChevronDown size={18} color="#94a3b8" />
                      </TouchableOpacity>
                      {showCityPicker && (
                        <ScrollView style={styles.dropdownList} nestedScrollEnabled>
                          {(REGIONS[region] || []).map(c => (
                            <TouchableOpacity
                              key={c}
                              style={[styles.dropdownItem, city === c && styles.dropdownItemActive]}
                              onPress={() => { setCity(c); setShowCityPicker(false); }}
                            >
                              <Text style={[styles.dropdownItemText, city === c && { color: '#2563eb', fontWeight: '700' }]}>{c}</Text>
                            </TouchableOpacity>
                          ))}
                        </ScrollView>
                      )}
                    </>
                  )}
                </>
              )}
              <View style={styles.inputWrapper}>
                <Mail size={20} color="#94a3b8" />
                <TextInput placeholder="Email Address" style={styles.input} keyboardType="email-address" autoCapitalize="none" placeholderTextColor="#94a3b8" value={email} onChangeText={setEmail} />
              </View>
              <View style={styles.inputWrapper}>
                <Lock size={20} color="#94a3b8" />
                <TextInput 
                  placeholder="Password" 
                  style={styles.input} 
                  secureTextEntry={!showPassword} 
                  placeholderTextColor="#94a3b8" 
                  value={password} 
                  onChangeText={setPassword} 
                />
                <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 10 }}>
                  {showPassword ? <EyeOff size={20} color="#94a3b8" /> : <Eye size={20} color="#94a3b8" />}
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.mainButton} onPress={handleAuth} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <>
                    <Text style={styles.buttonText}>{isLogin ? 'Sign In' : 'Sign Up'}</Text>
                    <View style={styles.buttonIcon}><ArrowRight size={20} color="#3b82f6" /></View>
                  </>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.footer}>
               <Text style={styles.orText}>Or continue with</Text>
               <View style={styles.socialRow}>
                 <TouchableOpacity style={styles.socialBtn}><Chrome size={24} color="#1e293b" /></TouchableOpacity>
                 <TouchableOpacity style={styles.socialBtn}><Github size={24} color="#1e293b" /></TouchableOpacity>
               </View>
               <TouchableOpacity style={styles.toggleBtn} onPress={() => setIsLogin(!isLogin)}>
                 <Text style={styles.toggleText}>
                   {isLogin ? "Don't have an account? " : "Already have an account? "}
                   <Text style={styles.toggleLink}>{isLogin ? 'Sign Up' : 'Sign In'}</Text>
                 </Text>
               </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContainer: { flexGrow: 1 },
  circleDecor: { position: 'absolute', top: -width * 0.2, right: -width * 0.2, width: width * 0.8, height: width * 0.8, borderRadius: width * 0.4, backgroundColor: '#dbeafe' },
  inner: { flex: 1, padding: 30, justifyContent: 'center', marginTop: 20 },
  header: { marginBottom: 30 },
  title: { fontSize: 42, fontWeight: 'bold', color: '#1e293b', lineHeight: 50 },
  underline: { width: 60, height: 6, backgroundColor: '#3b82f6', marginTop: 10, borderRadius: 3 },
  inputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', paddingHorizontal: 15, height: 60, borderRadius: 16, marginBottom: 16, borderWidth: 1, borderColor: '#e2e8f0', elevation: 2 },
  input: { flex: 1, marginLeft: 12, fontSize: 16, color: '#000' },
  mainButton: { backgroundColor: '#3b82f6', height: 60, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', elevation: 4, marginTop: 10 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginRight: 10 },
  buttonIcon: { backgroundColor: '#fff', padding: 6, borderRadius: 10 },
  footer: { alignItems: 'center', paddingBottom: 30 },
  orText: { color: '#94a3b8', marginBottom: 20 },
  socialRow: { flexDirection: 'row', gap: 20, marginBottom: 30 },
  socialBtn: { backgroundColor: '#fff', padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#e2e8f0' },
  toggleBtn: { marginTop: 10 },
  toggleText: { color: '#64748b', fontSize: 15 },
  toggleLink: { color: '#3b82f6', fontWeight: 'bold' },
  dropdownList: { maxHeight: 200, backgroundColor: '#fff', borderRadius: 16, borderWidth: 1, borderColor: '#e2e8f0', marginBottom: 16, marginTop: -8 },
  dropdownItem: { paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: '#f1f5f9' },
  dropdownItemActive: { backgroundColor: '#eff6ff' },
  dropdownItemText: { fontSize: 15, color: '#334155' },
});

export default AuthScreen;