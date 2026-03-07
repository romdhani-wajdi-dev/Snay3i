import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Dimensions, StatusBar, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { User, Mail, Lock, ArrowRight, Github, Chrome, Phone } from 'lucide-react-native';

const { width } = Dimensions.get('window');

const AuthScreen = ({ navigation }) => {
  const [isLogin, setIsLogin] = useState(true);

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
                    <TextInput placeholder="Full Name" style={styles.input} placeholderTextColor="#94a3b8" />
                  </View>
                  <View style={styles.inputWrapper}>
                    <Phone size={20} color="#94a3b8" />
                    <TextInput placeholder="Phone Number" style={styles.input} placeholderTextColor="#94a3b8" keyboardType="phone-pad" />
                  </View>
                </>
              )}
              <View style={styles.inputWrapper}>
                <Mail size={20} color="#94a3b8" />
                <TextInput placeholder="Email Address" style={styles.input} keyboardType="email-address" autoCapitalize="none" placeholderTextColor="#94a3b8" />
              </View>
              <View style={styles.inputWrapper}>
                <Lock size={20} color="#94a3b8" />
                <TextInput placeholder="Password" style={styles.input} secureTextEntry placeholderTextColor="#94a3b8" />
              </View>

              <TouchableOpacity style={styles.mainButton} onPress={() => navigation.replace('Home')}>
                <Text style={styles.buttonText}>{isLogin ? 'Sign In' : 'Sign Up'}</Text>
                <View style={styles.buttonIcon}><ArrowRight size={20} color="#3b82f6" /></View>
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
  input: { flex: 1, marginLeft: 12, fontSize: 16, color: '#1e293b' },
  mainButton: { backgroundColor: '#3b82f6', height: 60, borderRadius: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', elevation: 4, marginTop: 10 },
  buttonText: { color: '#fff', fontSize: 18, fontWeight: 'bold', marginRight: 10 },
  buttonIcon: { backgroundColor: '#fff', padding: 6, borderRadius: 10 },
  footer: { alignItems: 'center', paddingBottom: 30 },
  orText: { color: '#94a3b8', marginBottom: 20 },
  socialRow: { flexDirection: 'row', gap: 20, marginBottom: 30 },
  socialBtn: { backgroundColor: '#fff', padding: 15, borderRadius: 15, borderWidth: 1, borderColor: '#e2e8f0' },
  toggleBtn: { marginTop: 10 },
  toggleText: { color: '#64748b', fontSize: 15 },
  toggleLink: { color: '#3b82f6', fontWeight: 'bold' }
});

export default AuthScreen;