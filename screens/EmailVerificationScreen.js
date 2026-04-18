import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  ActivityIndicator, StatusBar, Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mail, CheckCircle, RefreshCw, LogOut } from 'lucide-react-native';
import { auth, db } from '../src/config/firebase';
import { sendEmailVerification, reload, signOut } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCustomAlert } from '../src/components/CustomAlert';

const EmailVerificationScreen = ({ navigation }) => {
  const { showAlert, AlertComponent } = useCustomAlert();
  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [verified, setVerified] = useState(false);
  const [countdown, setCountdown] = useState(0);
  const [lang, setLang] = useState('en');
  const [hasPushedPhoneVerify, setHasPushedPhoneVerify] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const intervalRef = useRef(null);

  useEffect(() => {
    AsyncStorage.getItem('appLanguage').then(l => { if (l) setLang(l); }).catch(() => {});
  }, []);

  const t_ = (en, fr, ar) => {
    if (lang === 'fr') return fr;
    if (lang === 'ar') return ar;
    return en;
  };

  // Pulse animation for the mail icon
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.12, duration: 900, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [pulseAnim]);

  // Auto-poll every 5 seconds for Email Verification
  useEffect(() => {
    intervalRef.current = setInterval(async () => {
      try {
        const user = auth.currentUser;
        if (user) {
          await reload(user);
          if (user.emailVerified) {
            clearInterval(intervalRef.current);
            setVerified(true);
          }
        }
      } catch (_) {}
    }, 5000);
    return () => clearInterval(intervalRef.current);
  }, []);

  // Countdown for resend cooldown
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown(c => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleCheckNow = async () => {
    setChecking(true);
    try {
      const user = auth.currentUser;
      if (user) {
        await reload(user);
        if (user.emailVerified) {
          setVerified(true);
        } else {
          showAlert({
            type: 'info',
            title: t_('Not Yet Verified', 'Pas encore vérifié', 'لم يتم التحقق بعد'),
            message: t_(
              'Please click the link in your email and try again.',
              'Veuillez cliquer sur le lien dans votre e-mail et réessayer.',
              'يرجى النقر على الرابط في بريدك الإلكتروني والمحاولة مرة أخرى.'
            ),
            buttons: [{ text: 'OK' }],
          });
        }
      }
    } catch (err) {
      console.log('Reload error:', err);
    } finally {
      setChecking(false);
    }
  };

  const handleResend = async () => {
    if (countdown > 0 || resending) return;
    setResending(true);
    try {
      const user = auth.currentUser;
      if (user) {
        await sendEmailVerification(user);
        setCountdown(60);
        showAlert({
          type: 'success',
          title: t_('Email Sent', 'E-mail envoyé', 'تم إرسال البريد'),
          message: t_(
            'Verification email resent. Check your inbox.',
            'E-mail de vérification renvoyé. Vérifiez votre boîte de réception.',
            'تم إعادة إرسال بريد التحقق. تحقق من صندوق الوارد الخاص بك.'
          ),
          buttons: [{ text: 'OK' }],
        });
      }
    } catch (err) {
      showAlert({
        type: 'error',
        title: t_('Failed to Resend', 'Échec de renvoi', 'فشل إعادة الإرسال'),
        message: t_('Please wait a moment before trying again.', 'Veuillez patienter avant de réessayer.', 'يرجى الانتظار قليلاً قبل المحاولة مرة أخرى.'),
        buttons: [{ text: 'OK' }],
      });
    } finally {
      setResending(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (verified) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="light-content" backgroundColor="#2563eb" />
        <View style={styles.successContainer}>
          <CheckCircle size={80} color="#22c55e" />
          <Text style={styles.successTitle}>
            {t_('Email Verified!', 'E-mail vérifié !', 'تم التحقق من البريد!')}
          </Text>
          <Text style={styles.successSub}>
            {t_('Redirecting you to the app…', 'Redirection vers l\'application…', 'جارٍ توجيهك إلى التطبيق…')}
          </Text>
          <ActivityIndicator color="#2563eb" style={{ marginTop: 20 }} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      {AlertComponent}
      <StatusBar barStyle="dark-content" backgroundColor="#f8fafc" />

      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.title}>
            {t_('Verify your\nEmail', 'Vérifiez votre\nE-mail', 'تحقق من\nبريدك الإلكتروني')}
          </Text>
          <View style={styles.underline} />
        </View>

        {/* Icon */}
        <Animated.View style={[styles.iconWrapper, { transform: [{ scale: pulseAnim }] }]}>
          <View style={styles.iconCircle}>
            <Mail size={48} color="#2563eb" />
          </View>
        </Animated.View>

        {/* Description */}
        <Text style={styles.desc}>
          {t_(
            `We've sent a verification link to:\n${auth.currentUser?.email || ''}\n\nPlease check your inbox and click the link to activate your account.`,
            `Nous avons envoyé un lien de vérification à :\n${auth.currentUser?.email || ''}\n\nVeuillez vérifier votre boîte de réception et cliquer sur le lien.`,
            `لقد أرسلنا رابط التحقق إلى:\n${auth.currentUser?.email || ''}\n\nيرجى التحقق من صندوق الوارد والنقر على الرابط لتفعيل حسابك.`
          )}
        </Text>

        {/* Check Now Button */}
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={handleCheckNow}
          disabled={checking}
        >
          {checking ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <CheckCircle size={20} color="#fff" />
              <Text style={styles.primaryBtnText}>
                {t_("I've verified, continue", "J'ai vérifié, continuer", "لقد تحققت، متابعة")}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {/* Resend Button */}
        <TouchableOpacity
          style={[styles.secondaryBtn, (countdown > 0 || resending) && styles.disabledBtn]}
          onPress={handleResend}
          disabled={countdown > 0 || resending}
        >
          {resending ? (
            <ActivityIndicator color="#2563eb" size="small" />
          ) : (
            <>
              <RefreshCw size={18} color={countdown > 0 ? '#94a3b8' : '#2563eb'} />
              <Text style={[styles.secondaryBtnText, countdown > 0 && styles.disabledText]}>
                {countdown > 0
                  ? t_(`Resend in ${countdown}s`, `Renvoyer dans ${countdown}s`, `إعادة الإرسال خلال ${countdown}ث`)
                  : t_('Resend Email', 'Renvoyer l\'e-mail', 'إعادة إرسال البريد')}
              </Text>
            </>
          )}
        </TouchableOpacity>

        {/* Sign Out */}
        <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
          <LogOut size={16} color="#ef4444" />
          <Text style={styles.signOutText}>
            {t_('Use different account', 'Utiliser un autre compte', 'استخدام حساب آخر')}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f8fafc' },
  container: { flex: 1, padding: 30, justifyContent: 'center', alignItems: 'center' },
  header: { width: '100%', marginBottom: 30 },
  title: { fontSize: 38, fontWeight: 'bold', color: '#1e293b', lineHeight: 46 },
  underline: { width: 60, height: 6, backgroundColor: '#2563eb', marginTop: 10, borderRadius: 3 },
  iconWrapper: { marginVertical: 30 },
  iconCircle: {
    width: 110, height: 110, borderRadius: 55,
    backgroundColor: '#dbeafe', justifyContent: 'center', alignItems: 'center',
    elevation: 4, shadowColor: '#2563eb', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8,
  },
  desc: { fontSize: 15, color: '#64748b', textAlign: 'center', lineHeight: 24, marginBottom: 30 },
  primaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#2563eb', height: 58, borderRadius: 16,
    width: '100%', gap: 10, elevation: 4, marginBottom: 14,
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondaryBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#fff', height: 52, borderRadius: 16,
    width: '100%', gap: 8, borderWidth: 1.5, borderColor: '#2563eb', marginBottom: 20,
  },
  secondaryBtnText: { color: '#2563eb', fontSize: 15, fontWeight: '600' },
  disabledBtn: { borderColor: '#e2e8f0' },
  disabledText: { color: '#94a3b8' },
  signOutBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  signOutText: { color: '#ef4444', fontSize: 14, fontWeight: '500' },
  successContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
  successTitle: { fontSize: 32, fontWeight: 'bold', color: '#22c55e', marginTop: 20 },
  successSub: { fontSize: 15, color: '#64748b', marginTop: 12, textAlign: 'center' },
});

export default EmailVerificationScreen;
