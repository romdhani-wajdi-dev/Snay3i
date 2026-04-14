import React, { useContext } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Home, Briefcase, MessageSquare, User } from 'lucide-react-native';
import { AppContext } from '../context/AppContext';

const BottomTabs = ({ navigation, activeTab, unreadCount = 0 }) => {
  const { t, colors } = useContext(AppContext);
  return (
    <View style={styles.bottomTabContainer}>
      <View style={[styles.bottomTabContent, { backgroundColor: colors.tabBar }]}>
        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => navigation.navigate('Home')}
        >
          <Home size={24} color={activeTab === 'Home' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.tabLabel, { color: activeTab === 'Home' ? '#2563eb' : '#94a3b8' }]}>{t('Home', 'Accueil', 'الرئيسية')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => navigation.navigate('ManageService')}
        >
          <Briefcase size={24} color={activeTab === 'Manage' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.tabLabel, { color: activeTab === 'Manage' ? '#2563eb' : '#94a3b8' }]}>{t('Manage', 'Gérer', 'إدارة')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => navigation.navigate('ChatList')}
        >
          <View style={styles.iconWrapper}>
            <MessageSquare size={24} color={activeTab === 'Chat' ? '#2563eb' : '#94a3b8'} />
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </Text>
              </View>
            )}
          </View>
          <Text style={[styles.tabLabel, { color: activeTab === 'Chat' ? '#2563eb' : '#94a3b8' }]}>{t('Chat', 'Discuter', 'دردشة')}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.tabItem}
          onPress={() => navigation.navigate('UserProfile')}
        >
          <User size={24} color={activeTab === 'Profile' ? '#2563eb' : '#94a3b8'} />
          <Text style={[styles.tabLabel, { color: activeTab === 'Profile' ? '#2563eb' : '#94a3b8' }]}>{t('Profile', 'Profil', 'حسابي')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bottomTabContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    paddingBottom: 25,
    paddingHorizontal: 20,
  },
  bottomTabContent: {
    flexDirection: 'row',
    backgroundColor: '#ffffff',
    height: 75,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'space-around',
    elevation: 20,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  tabItem: { alignItems: 'center', justifyContent: 'center', width: '25%' },
  tabLabel: { fontSize: 11, fontWeight: '700', marginTop: 4 },
  iconWrapper: { position: 'relative' },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    backgroundColor: '#ef4444',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#fff',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
});

export default BottomTabs;
