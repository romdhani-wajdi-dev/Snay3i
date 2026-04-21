import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Dimensions, StatusBar, ScrollView, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { User, Mail, Lock, ArrowRight, Github, Chrome, Phone, Eye, EyeOff, MapPin, ChevronDown, Home } from 'lucide-react-native';
import { auth, db } from '../src/config/firebase';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile, sendEmailVerification } from 'firebase/auth';
import { doc, setDoc, getDocs, collection, query, where } from 'firebase/firestore';
import REGIONS from '../src/data/regions';
import { useCustomAlert } from '../src/components/CustomAlert';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width } = Dimensions.get('window');

const AuthScreen = ({ navigation }) => {
  const { showAlert, AlertComponent } = useCustomAlert();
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
  const [lang, setLang] = useState('en');

  // Load saved language preference on mount
  useEffect(() => {
    AsyncStorage.getItem('appLanguage').then(savedLang => {
      if (savedLang) setLang(savedLang);
    }).catch(() => {});
  }, []);

  // Note: onAuthStateChanged is now handled in App.tsx for better splash screen integration.
  
  // Language-aware translation helper for AuthScreen
  const t_ = (en, fr, ar) => {
    if (lang === 'fr') return fr;
    if (lang === 'ar') return ar;
    return en;
  };

  // Convert raw Firebase error codes to user-friendly messages
  const getFirebaseErrorMessage = (error) => {
    // Extract error code from messages like "Firebase: Error (auth/invalid-email)."
    const code = error.code || (error.message?.match(/\(auth\/([^)]+)\)/)?.[1] ? 'auth/' + error.message.match(/\(auth\/([^)]+)\)/)[1] : '');
    
    switch (code) {
      case 'auth/invalid-email':
        return t_('Invalid email address. Please check and try again.', 'Adresse e-mail invalide. Veuillez vérifier et réessayer.', 'عنوان البريد الإلكتروني غير صالح. يرجى التحقق والمحاولة مرة أخرى.');
      case 'auth/user-not-found':
        return t_('No account found with this email.', 'Aucun compte trouvé avec cet e-mail.', 'لم يتم العثور على حساب بهذا البريد الإلكتروني.');
      case 'auth/wrong-password':
        return t_('Incorrect password. Please try again.', 'Mot de passe incorrect. Veuillez réessayer.', 'كلمة المرور غير صحيحة. يرجى المحاولة مرة أخرى.');
      case 'auth/invalid-credential':
        return t_('Invalid email or password. Please check your credentials.', 'E-mail ou mot de passe invalide. Veuillez vérifier vos identifiants.', 'البريد الإلكتروني أو كلمة المرور غير صالحة. يرجى التحقق من بياناتك.');
      case 'auth/email-already-in-use':
        return t_('This email is already registered. Try signing in instead.', 'Cet e-mail est déjà utilisé. Essayez de vous connecter.', 'هذا البريد الإلكتروني مستخدم بالفعل. حاول تسجيل الدخول بدلاً من ذلك.');
      case 'auth/weak-password':
        return t_('Password is too weak. Use at least 6 characters.', 'Le mot de passe est trop faible. Utilisez au moins 6 caractères.', 'كلمة المرور ضعيفة جداً. استخدم 6 أحرف على الأقل.');
      case 'auth/too-many-requests':
        return t_('Too many attempts. Please wait a moment and try again.', 'Trop de tentatives. Veuillez patienter et réessayer.', 'محاولات كثيرة جداً. يرجى الانتظار والمحاولة مرة أخرى.');
      case 'auth/network-request-failed':
        return t_('Network error. Please check your internet connection.', 'Erreur réseau. Vérifiez votre connexion Internet.', 'خطأ في الشبكة. يرجى التحقق من اتصالك بالإنترنت.');
      case 'auth/user-disabled':
        return t_('This account has been disabled. Contact support.', 'Ce compte a été désactivé. Contactez le support.', 'تم تعطيل هذا الحساب. اتصل بالدعم.');
      case 'auth/operation-not-allowed':
        return t_('This sign-in method is not enabled.', 'Cette méthode de connexion n\'est pas activée.', 'طريقة تسجيل الدخول هذه غير مفعلة.');
      default:
        return t_('Something went wrong. Please try again.', 'Une erreur est survenue. Veuillez réessayer.', 'حدث خطأ ما. يرجى المحاولة مرة أخرى.');
    }
  };

  // Validate phone format (Tunisian 8-digit or international +xxx)
  const isValidPhone = (raw) => {
    const cleaned = raw.replace(/\s/g, '').replace(/-/g, '');
    if (cleaned.startsWith('+') && cleaned.length >= 10) return true;
    if (/^[2-9]\d{7}$/.test(cleaned)) return true;
    return false;
  };

  const handleAuth = async () => {
    if (!email || !password) {
      showAlert({ type: 'warning', title: t_('Validation Error', 'Erreur de validation', 'خطأ في التحقق'), message: t_('Email and password are required to proceed.', 'L\'e-mail et le mot de passe sont requis pour continuer.', 'البريد الإلكتروني وكلمة المرور مطلوبان للمتابعة.'), buttons: [{ text: 'OK' }] });
      return;
    }
    setLoading(true);
    try {
      if (isLogin) {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        // Check if user is blacklisted (permanently banned)
        const blSnap = await getDocs(query(collection(db, 'blacklist'), where('email', '==', email.toLowerCase().trim())));
        if (!blSnap.empty) {
          const { signOut } = await import('firebase/auth');
          await signOut(auth);
          showAlert({
            type: 'error',
            title: t_('Account Banned', 'Compte banni', 'الحساب محظور'),
            message: t_(
              'Your account has been permanently banned. Contact support if you believe this is a mistake.',
              'Votre compte a été banni définitivement. Contactez le support si vous pensez que c\'est une erreur.',
              'تم حظر حسابك نهائياً. تواصل مع الدعم إذا كنت تعتقد أن هذا خطأ.'
            ),
            buttons: [{ text: 'OK' }]
          });
          setLoading(false);
          return;
        }
        // Navigation handled globally in App.tsx
      } else {
        if (!fullName || !phoneNumber) {
          showAlert({ type: 'warning', title: t_('Incomplete Information', 'Informations incomplètes', 'معلومات غير مكتملة'), message: t_('Please ensure all required fields are completed before proceeding.', 'Veuillez vous assurer que tous les champs obligatoires sont remplis avant de continuer.', 'يرجى التأكد من اكتمال جميع الحقول المطلوبة قبل المتابعة.'), buttons: [{ text: 'OK' }] });
          setLoading(false);
          return;
        }
        if (!isValidPhone(phoneNumber)) {
          showAlert({ type: 'warning', title: t_('Invalid Phone', 'Téléphone invalide', 'هاتف غير صالح'), message: t_('Please enter a valid phone number before signing up.', 'Veuillez entrer un numéro de téléphone valide avant de vous inscrire.', 'يرجى إدخال رقم هاتف صالح قبل التسجيل.'), buttons: [{ text: 'OK' }] });
          setLoading(false);
          return;
        }
        if (!region || !city) {
          showAlert({ type: 'warning', title: t_('Location Required', 'Localisation requise', 'الموقع مطلوب'), message: t_('Region and City selection is mandatory for account creation.', 'La sélection de la région et de la ville est obligatoire pour la création du compte.', 'اختيار المنطقة والمدينة إلزامي لإنشاء الحساب.'), buttons: [{ text: 'OK' }] });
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
            emailVerified: false,
            online: true,
            coins: 0,
            hasReceivedProviderBonus: false,
            clientRating: 0,
            clientRatingCount: 0,
            clientRatingTotal: 0,
            isBanned: false,
            createdAt: new Date().toISOString()
          });
        } catch (dbError) {
          console.log('Firestore error (likely missing rules), but user was created:', dbError);
        }

        // Send email verification
        try {
          await sendEmailVerification(user);
        } catch (evErr) {
          console.log('sendEmailVerification error:', evErr);
        }

        // Navigation to EmailVerification handled by App.tsx (emailVerified check)
      }
    } catch (error) {
      showAlert({ type: 'error', title: t_('Authentication Failed', 'Échec de l\'authentification', 'فشلت المصادقة'), message: getFirebaseErrorMessage(error), buttons: [{ text: 'OK' }] });
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#f8fafc' }}>
      {AlertComponent}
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
                    <TextInput
                      placeholder={t_('Phone Number', 'Numéro de téléphone', 'رقم الهاتف')}
                      style={styles.input}
                      placeholderTextColor="#94a3b8"
                      keyboardType="phone-pad"
                      value={phoneNumber}
                      onChangeText={setPhoneNumber}
                    />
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
  inputWrapperVerified: { borderColor: '#22c55e', borderWidth: 1.5 },
  verifyBadge: { backgroundColor: '#eff6ff', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: '#2563eb' },
  verifyBadgeText: { color: '#2563eb', fontSize: 12, fontWeight: '700' },
  verifyBadgeSuccess: { backgroundColor: '#f0fdf4', borderColor: '#22c55e' },
  verifyBadgeTextSuccess: { color: '#22c55e' },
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