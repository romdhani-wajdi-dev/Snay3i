import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../src/config/firebase';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { MessageSquare, ChevronRight } from 'lucide-react-native';
import BottomTabs from '../src/components/BottomTabs';
import { AppContext } from '../src/context/AppContext';
import { useContext } from 'react';

const ChatListScreen = ({ navigation }) => {
  const { colors, t } = useContext(AppContext);
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [totalUnread, setTotalUnread] = useState(0);

  const currentUser = auth.currentUser;

  useEffect(() => {
    if (!currentUser) return;

    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', currentUser.uid)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const chatList = [];
      let unreadSum = 0;

      snapshot.forEach((doc) => {
        const data = doc.data();
        const myUnread = data.unreadCounts?.[currentUser.uid] || 0;
        unreadSum += myUnread;
        chatList.push({ id: doc.id, ...data, myUnread });
      });

      // Sort by updatedAt descending (newest first)
      chatList.sort((a, b) => {
        const timeA = a.updatedAt?.toDate ? a.updatedAt.toDate().getTime() : (a.updatedAt ? new Date(a.updatedAt).getTime() : 0);
        const timeB = b.updatedAt?.toDate ? b.updatedAt.toDate().getTime() : (b.updatedAt ? new Date(b.updatedAt).getTime() : 0);
        return timeB - timeA;
      });

      setChats(chatList);
      setTotalUnread(unreadSum);
      setLoading(false);

    }, (err) => {
      console.error("Error fetching chats:", err.code, err.message);
      setLoading(false);
    });

    return unsubscribe;
  }, [currentUser]);

  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    if (timestamp.toDate) {
      return timestamp.toDate().toLocaleDateString();
    }
    if (typeof timestamp === 'string') {
      return new Date(timestamp).toLocaleDateString();
    }
    return '';
  };

  const renderChatItem = ({ item }) => {
    const otherUid = Object.keys(item.participantNames || {}).find(uid => uid !== currentUser.uid);
    const otherParticipantName = item.participantNames?.[otherUid] || 'User';
    const otherParticipantAvatar = item.participantAvatars?.[otherUid] || 'https://randomuser.me/api/portraits/lego/1.jpg';
    const hasUnread = item.myUnread > 0;

    return (
      <TouchableOpacity
        style={[styles.chatCard, hasUnread && styles.chatCardUnread]}
        onPress={() => navigation.navigate('Chat', {
          chatId: item.id,
          otherUser: {
            uid: otherUid,
            name: otherParticipantName,
            avatar: otherParticipantAvatar
          }
        })}
      >
        {/* Avatar with online dot */}
        <View style={styles.avatarContainer}>
          <Image source={{ uri: otherParticipantAvatar }} style={styles.avatar} />
        </View>

        <View style={styles.chatInfo}>
          <View style={styles.chatHeader}>
            <Text style={[styles.userName, hasUnread && styles.userNameUnread]}>
              {otherParticipantName}
            </Text>
            <Text style={[styles.time, hasUnread && styles.timeUnread]}>
              {formatTime(item.updatedAt)}
            </Text>
          </View>
          <View style={styles.lastMsgRow}>
            <Text
              style={[styles.lastMessage, hasUnread && styles.lastMessageUnread]}
              numberOfLines={1}
            >
              {item.lastMessage || 'No messages yet'}
            </Text>
            {hasUnread && (
              <View style={styles.unreadBadge}>
                <Text style={styles.unreadBadgeText}>
                  {item.myUnread > 99 ? '99+' : item.myUnread}
                </Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{t('Messages', 'Messages', 'الرسائل')}</Text>
        {totalUnread > 0 && (
          <View style={styles.headerBadge}>
            <Text style={styles.headerBadgeText}>{totalUnread}</Text>
          </View>
        )}
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : chats.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconBox}>
            <MessageSquare size={48} color="#cbd5e1" />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>{t('No messages yet', 'Aucun message', 'لا توجد رسائل')}</Text>
          <Text style={[styles.emptyText, { color: colors.textMuted }]}>{t('Start a conversation with a service provider to see it here.', 'Démarrez une conversation avec un prestataire de services pour la voir ici.', 'ابدأ محادثة مع مزود خدمة لتراه هنا.')}</Text>
        </View>
      ) : (
        <FlatList
          data={chats}
          renderItem={renderChatItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
        />
      )}

      <BottomTabs navigation={navigation} activeTab="Chat" unreadCount={totalUnread} />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    padding: 20,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: { fontSize: 24, fontWeight: 'bold', color: '#1e293b' },
  headerBadge: {
    marginLeft: 10,
    backgroundColor: '#ef4444',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  headerBadgeText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  listContent: { padding: 20, paddingBottom: 100 },

  chatCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 20,
    marginBottom: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
  },
  chatCardUnread: {
    backgroundColor: '#eff6ff',
    borderLeftWidth: 3,
    borderLeftColor: '#2563eb',
    elevation: 3,
  },
  avatarContainer: { position: 'relative', marginRight: 15 },
  avatar: { width: 55, height: 55, borderRadius: 27.5 },
  chatInfo: { flex: 1 },
  chatHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 5,
  },
  userName: { fontSize: 16, fontWeight: '600', color: '#1e293b' },
  userNameUnread: { fontWeight: 'bold', color: '#1e293b' },
  time: { fontSize: 12, color: '#94a3b8' },
  timeUnread: { color: '#2563eb', fontWeight: '600' },
  lastMsgRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lastMessage: { fontSize: 14, color: '#94a3b8', flex: 1 },
  lastMessageUnread: { color: '#334155', fontWeight: '600' },
  unreadBadge: {
    backgroundColor: '#2563eb',
    borderRadius: 12,
    minWidth: 22,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginLeft: 8,
  },
  unreadBadgeText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },

  emptyContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 },
  emptyIconBox: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', marginBottom: 20, elevation: 2 },
  emptyTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b', marginBottom: 10 },
  emptyText: { fontSize: 14, color: '#94a3b8', textAlign: 'center', lineHeight: 22 },
});

export default ChatListScreen;
