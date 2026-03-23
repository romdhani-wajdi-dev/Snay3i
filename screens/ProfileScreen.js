import React, { useState } from 'react';
import { 
  View, 
  Text, 
  Image, 
  StyleSheet, 
  TouchableOpacity, 
  ScrollView, 
  Modal, 
  TextInput, 
  Alert,
  ActivityIndicator
} from 'react-native';
import { 
  Settings, 
  LogOut, 
  ChevronRight, 
  Bell, 
  User as UserIcon, 
  Shield, 
  PlusCircle, 
  X,
  MapPin 
} from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../src/config/firebase';
import { signOut } from 'firebase/auth';
import { collection, addDoc } from 'firebase/firestore';

const ProfileScreen = ({ navigation }) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [serviceName, setServiceName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [hourlyPrice, setHourlyPrice] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(false);

  const currentUser = auth.currentUser;
  const userName = currentUser?.displayName || 'Guest User';
  const userEmail = currentUser?.email || 'Not logged in';

  const handleLogout = async () => {
    try {
      await signOut(auth);
      navigation.replace('Auth');
    } catch (error) {
      Alert.alert('Error Logout', error.message);
    }
  };

  const handlePublishService = async () => {
    if (!serviceName || !jobTitle || !hourlyPrice || !location) {
      Alert.alert("Error", "Please fill in all fields, including your location.");
      return;
    }
    
    setLoading(true);
    try {
      await addDoc(collection(db, 'professionals'), {
        name: serviceName,
        job: jobTitle,
        price: hourlyPrice,
        location: location,
        rating: "New",
        category: jobTitle,
        userId: currentUser?.uid || "anonymous",
        createdAt: new Date().toISOString()
      });
      
      Alert.alert(
        "Success", 
        `Your service "${jobTitle}" has been published and is now visible on the Home page!`,
        [
          {
            text: "OK",
            onPress: () => {
              setModalVisible(false);
              setServiceName('');
              setJobTitle('');
              setHourlyPrice('');
              setLocation('');
              navigation.navigate('Home');
            }
          }
        ]
      );
    } catch (error) {
      Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        
        {/* HEADER UTILISATEUR */}
        <View style={styles.header}>
          <View style={styles.avatarContainer}>
            <Image 
              source={{ uri: 'https://randomuser.me/api/portraits/men/1.jpg' }} 
              style={styles.avatar} 
            />
            <TouchableOpacity style={styles.editBadge}>
              <Settings size={16} color="#fff" />
            </TouchableOpacity>
          </View>
          <Text style={styles.userName}>{userName}</Text>
          <Text style={styles.userEmail}>{userEmail}</Text>
        </View>

        {/* SECTION : AJOUT DE SERVICE */}
        <View style={styles.menuSection}>
          <Text style={styles.menuTitle}>Service Provider</Text>
          <TouchableOpacity 
            style={[styles.menuItem, { backgroundColor: '#eff6ff', borderColor: '#3b82f6', borderWidth: 1 }]} 
            onPress={() => setModalVisible(true)}
          >
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#3b82f6' }]}>
                <PlusCircle size={22} color="#fff" />
              </View>
              <Text style={[styles.menuText, { color: '#1e40af' }]}>Add Your Service</Text>
            </View>
            <ChevronRight size={20} color="#3b82f6" />
          </TouchableOpacity>
        </View>

        {/* PARAMÈTRES DE COMPTE CLASSIC */}
        <View style={styles.menuSection}>
          <Text style={styles.menuTitle}>Account Settings</Text>
          
          <TouchableOpacity style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#f1f5f9' }]}>
                <UserIcon size={22} color="#64748b" />
              </View>
              <Text style={styles.menuText}>Personal Information</Text>
            </View>
            <ChevronRight size={20} color="#94a3b8" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.menuItem}>
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#fdf2f8' }]}>
                <Bell size={22} color="#ec4899" />
              </View>
              <Text style={styles.menuText}>Notifications</Text>
            </View>
            <ChevronRight size={20} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        {/* DÉCONNEXION */}
        <View style={[styles.menuSection, { marginBottom: 30 }]}>
          <TouchableOpacity style={styles.menuItem} onPress={handleLogout}>
            <View style={styles.menuLeft}>
              <View style={[styles.iconBox, { backgroundColor: '#fef2f2' }]}>
                <LogOut size={22} color="#ef4444" />
              </View>
              <Text style={[styles.menuText, { color: '#ef4444' }]}>Logout</Text>
            </View>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* MODAL : FORMULAIRE D'AJOUT DE SERVICE */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>List Your Service</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <X size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.label}>Full Name / Business Name</Text>
              <TextInput 
                style={styles.input} 
                placeholder="e.g. Alex Plumber" 
                value={serviceName}
                onChangeText={setServiceName}
              />

              <Text style={styles.label}>Job Title (Service Type)</Text>
              <TextInput 
                style={styles.input} 
                placeholder="e.g. Professional Plumber" 
                value={jobTitle}
                onChangeText={setJobTitle}
              />

              <Text style={styles.label}>Hourly Price (€/h)</Text>
              <TextInput 
                style={styles.input} 
                placeholder="e.g. 35" 
                keyboardType="numeric"
                value={hourlyPrice}
                onChangeText={setHourlyPrice}
              />

              <Text style={styles.label}>Location (City or District)</Text>
              <View style={styles.inputWithIconContainer}>
                <MapPin size={20} color="#94a3b8" style={styles.inputIcon} />
                <TextInput 
                  style={[styles.input, { flex: 1, paddingLeft: 45 }]} 
                  placeholder="e.g. Paris, France" 
                  value={location}
                  onChangeText={setLocation}
                />
              </View>

              <TouchableOpacity style={styles.publishBtn} onPress={handlePublishService} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.publishBtnText}>Publish My Service</Text>}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f8fafc' },
  header: { alignItems: 'center', paddingVertical: 40, backgroundColor: '#fff', borderBottomLeftRadius: 30, borderBottomRightRadius: 30, elevation: 2 },
  avatarContainer: { position: 'relative', marginBottom: 15 },
  avatar: { width: 110, height: 110, borderRadius: 55, borderWidth: 4, borderColor: '#f1f5f9' },
  editBadge: { position: 'absolute', bottom: 5, right: 5, backgroundColor: '#3b82f6', padding: 8, borderRadius: 20, borderWidth: 2, borderColor: '#fff' },
  userName: { fontSize: 24, fontWeight: 'bold', color: '#1e293b' },
  userEmail: { fontSize: 14, color: '#94a3b8', marginTop: 4 },
  menuSection: { paddingHorizontal: 25, marginTop: 25 },
  menuTitle: { fontSize: 12, fontWeight: '800', color: '#64748b', textTransform: 'uppercase', marginBottom: 15, letterSpacing: 1 },
  menuItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 16, borderRadius: 20, marginBottom: 12, elevation: 1 },
  menuLeft: { flexDirection: 'row', alignItems: 'center' },
  iconBox: { width: 45, height: 45, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  menuText: { marginLeft: 15, fontSize: 16, fontWeight: '600', color: '#334155' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
  label: { fontSize: 14, fontWeight: '600', color: '#64748b', marginBottom: 8, marginTop: 15 },
  input: { backgroundColor: '#f1f5f9', padding: 15, borderRadius: 12, fontSize: 16, color: '#1e293b' },
  inputWithIconContainer: { flexDirection: 'row', alignItems: 'center', position: 'relative' },
  inputIcon: { position: 'absolute', left: 15, zIndex: 1 },
  publishBtn: { backgroundColor: '#3b82f6', padding: 18, borderRadius: 15, alignItems: 'center', marginTop: 30, marginBottom: 20 },
  publishBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' }
});

export default ProfileScreen;