import React, { useContext, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated, Dimensions } from 'react-native';
import { Home, Briefcase, MessageSquare, User } from 'lucide-react-native';
import { AppContext } from '../context/AppContext';
import { auth, db } from '../config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

const { width } = Dimensions.get('window');

const BottomTabs = ({ state, descriptors, navigation, position }) => {
  const { t, colors } = useContext(AppContext);
  const [globalUnread, setGlobalUnread] = useState(0);

  // Global unread badge listener
  useEffect(() => {
    const currentUser = auth.currentUser;
    if (!currentUser) return;

    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', currentUser.uid)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      let unreadSum = 0;
      snapshot.forEach(doc => {
        const data = doc.data();
        unreadSum += data.unreadCounts?.[currentUser.uid] || 0;
      });
      setGlobalUnread(unreadSum);
    });

    return unsub;
  }, []);

  // To support legacy direct usage, fallback if state isn't provided
  if (!state) return null;

  // The number of tabs
  const tabCount = state.routes.length || 4;
  
  // Container padding ensures visual gap at edges
  const containerPadding = 20; 
  // Actual width of the tab bar internals
  const barWidth = width - (containerPadding * 2);
  
  // Width per tab
  const tabWidth = barWidth / tabCount;
  // Let the indicator be slightly smaller than the tab for design
  const indicatorWidth = tabWidth * 0.7;
  const indicatorMargin = (tabWidth - indicatorWidth) / 2;

  // Calculate the sliding translation based on continuous `position`
  const translateX = position.interpolate({
    inputRange: state.routes.map((_, i) => i),
    outputRange: state.routes.map((_, i) => i * tabWidth + indicatorMargin),
  });

  const getIcon = (routeName, isFocused) => {
    const color = isFocused ? '#2563eb' : '#94a3b8';
    switch (routeName) {
      case 'Home': return <Home size={24} color={color} />;
      case 'ManageService': return <Briefcase size={24} color={color} />;
      case 'ChatList': return (
        <View style={styles.iconWrapper}>
          <MessageSquare size={24} color={color} />
          {globalUnread > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{globalUnread > 99 ? '99+' : globalUnread}</Text>
            </View>
          )}
        </View>
      );
      case 'UserProfile': return <User size={24} color={color} />;
      default: return <Home size={24} color={color} />;
    }
  };

  const getLabel = (routeName) => {
    switch (routeName) {
      case 'Home': return t('Home', 'Accueil', 'الرئيسية');
      case 'ManageService': return t('Manage', 'Gérer', 'إدارة');
      case 'ChatList': return t('Chat', 'Discuter', 'دردشة');
      case 'UserProfile': return t('Profile', 'Profil', 'حسابي');
      default: return routeName;
    }
  };

  return (
    <View style={styles.bottomTabContainer}>
      <View style={[styles.bottomTabContent, { backgroundColor: colors.tabBar || '#ffffff' }]}>
        
        {/* Animated Sliding Background Indicator */}
        <Animated.View
          style={[
            styles.animatedIndicator,
            { width: indicatorWidth, transform: [{ translateX }] }
          ]}
        />

        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              // The `merge: true` option makes sure that the params inside the tab screen are preserved
              navigation.navigate({ name: route.name, merge: true });
            }
          };

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarTestID}
              onPress={onPress}
              style={styles.tabItem}
            >
              {getIcon(route.name, isFocused)}
              <Text style={[styles.tabLabel, { color: isFocused ? '#2563eb' : '#94a3b8' }]}>
                {getLabel(route.name)}
              </Text>
            </TouchableOpacity>
          );
        })}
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
    backgroundColor: 'transparent',
  },
  bottomTabContent: {
    flexDirection: 'row',
    height: 75,
    borderRadius: 30,
    alignItems: 'center',
    position: 'relative',
    elevation: 20,
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  animatedIndicator: {
    position: 'absolute',
    height: 55, // fill the internal vertical space
    backgroundColor: '#eff6ff', // Light blue background indicating active
    borderRadius: 20,
    zIndex: 0, // behind the icons
  },
  tabItem: { 
    alignItems: 'center', 
    justifyContent: 'center', 
    flex: 1, 
    zIndex: 1, // in front of the animated indicator
    height: '100%'
  },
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
