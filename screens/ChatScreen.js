import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Image, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../src/config/firebase';
import { collection, addDoc, query, where, orderBy, onSnapshot, doc, updateDoc, serverTimestamp, increment, getDocs } from 'firebase/firestore';
import { ChevronLeft, Send, Lock } from 'lucide-react-native';
import notificationService from '../src/services/notificationService';

const ChatScreen = ({ route, navigation }) => {
  const { chatId, otherUser } = route.params || {};
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [chatUnlocked, setChatUnlocked] = useState(false);
  const [otherUserStatus, setOtherUserStatus] = useState({ online: false, lastSeen: null });

  const handleAvatarPress = async () => {
    try {
      const q = query(collection(db, 'professionals'), where('userId', '==', otherUser.uid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const proData = { id: snap.docs[0].id, ...snap.docs[0].data() };
        navigation.navigate('ProfileDetail', { pro: proData });
      } else {
        Alert.alert(
          'Profile',
          'This user is a client and does not have a professional profile.',
          [{ text: 'OK' }]
        );
      }
    } catch (e) {
      console.log('Error fetching user profile:', e);
    }
  };

  const currentUser = auth.currentUser;
  const flatListRef = useRef();

  if (!chatId || !otherUser) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
            <ChevronLeft size={24} color="#1e293b" />
          </TouchableOpacity>
          <Text style={styles.headerName}>Error</Text>
        </View>
        <View style={styles.loadingContainer}>
          <Text style={{ color: '#64748b', fontSize: 16 }}>Chat information is missing.</Text>
        </View>
      </SafeAreaView>
    );
  }

  // Reset MY unread count to 0 when I open this chat
  useEffect(() => {
    if (!chatId || !currentUser) return;
    const chatDocRef = doc(db, 'chats', chatId);
    updateDoc(chatDocRef, {
      [`unreadCounts.${currentUser.uid}`]: 0
    }).catch(() => {});
  }, [chatId]);

  // Set the active chat ID so we don't get push notifications while viewing it
  useEffect(() => {
    if (chatId) {
      notificationService.setActiveChatId(chatId);
    }
    return () => {
      notificationService.setActiveChatId(null);
    };
  }, [chatId]);

  // Monitor other user's presence
  useEffect(() => {
    if (!otherUser.uid) return;
    const unsub = onSnapshot(doc(db, 'users', otherUser.uid), (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setOtherUserStatus({
          online: data.online || false,
          lastSeen: data.lastSeen,
          avatar: data.avatar || null,
        });
      }
    });
    return unsub;
  }, [otherUser.uid]);

  // Check if chat is unlocked (i.e. accepted booking exists)
  useEffect(() => {
    if (!currentUser || !otherUser.uid) return;
    
    // We must check if any booking exists between currentUser and otherUser where chatUnlocked is true.
    // Since firestore doesn't allow OR on different fields, we query all bookings where user is currentUser 
    // or pro is currentUser, and filter locally if it's not scalable, but optimally:
    // A chat is uniquely between two users. It's unlocked if ANY booking between them has chatUnlocked: true.
    // Query where proUserId == currentUser.uid (Provider view)
    const q1 = query(
      collection(db, 'bookings'),
      where('proUserId', '==', currentUser.uid)
    );
    // Query where userId == currentUser.uid (Client view)
    const q2 = query(
      collection(db, 'bookings'),
      where('userId', '==', currentUser.uid)
    );

    const checkIsUnlocked = (data, otherUid, roleField) => {
        if (data[roleField] === otherUid && data.status === 'accepted') {
            if (!data.date || !data.slot) return true; // Fallback
            const parts = data.slot.split(':');
            const hours = parseInt(parts[0], 10) || 0;
            const mins = parseInt(parts[1], 10) || 0;
            const bookingDate = new Date(data.date);
            bookingDate.setHours(hours, mins, 0, 0);
            const diffHours = (new Date() - bookingDate) / (1000 * 60 * 60);
            return diffHours <= 2;
        }
        return false;
    };

    let unlocked1 = false;
    let unlocked2 = false;

    const unsub1 = onSnapshot(q1, (snap1) => {
      unlocked1 = false;
      snap1.forEach(d => {
        if (checkIsUnlocked(d.data(), otherUser.uid, 'userId')) unlocked1 = true;
      });
      setChatUnlocked(unlocked1 || unlocked2);
    }, err => console.log('Chat check error Q1:', err.message));

    const unsub2 = onSnapshot(q2, (snap2) => {
      unlocked2 = false;
      snap2.forEach(d => {
        if (checkIsUnlocked(d.data(), otherUser.uid, 'proUserId')) unlocked2 = true;
      });
      setChatUnlocked(unlocked1 || unlocked2);
    }, err => console.log('Chat check error Q2:', err.message));

    return () => { unsub1(); unsub2(); };
  }, [currentUser, otherUser.uid]);

  useEffect(() => {
    if (!chatId || !currentUser) return;

    const messagesRef = collection(db, 'chats', chatId, 'messages');
    const q = query(messagesRef, orderBy('createdAt', 'asc'));

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = [];
      snapshot.forEach((d) => {
        const data = d.data();
        msgs.push({ id: d.id, ...data });
      });
      setMessages(msgs);
      setLoading(false);

      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 200);
    }, (error) => {
      console.error("Chat snapshot error:", error.code, error.message);
      setLoading(false);
    });

    return unsubscribe;
  }, [chatId, currentUser]);

  const handleSend = async () => {
    if (!inputText.trim()) return;

    const messageContent = inputText.trim();
    setInputText('');

    try {
      // 1. Add the message to the messages sub-collection
      const messagesRef = collection(db, 'chats', chatId, 'messages');
      await addDoc(messagesRef, {
        text: messageContent,
        senderId: currentUser.uid,
        createdAt: serverTimestamp(),
      });

      // 2. Update the parent chat document with last message info
      const chatDocRef = doc(db, 'chats', chatId);
      await updateDoc(chatDocRef, {
        lastMessage: messageContent,
        updatedAt: serverTimestamp(),
        lastSenderId: currentUser.uid,
        [`unreadCounts.${otherUser.uid}`]: increment(1),
      });

      // 3. Trigger Push Notification via Vercel Backend
      await notificationService.sendVercelPush(
        db,
        otherUser.uid,
        currentUser.displayName || 'Snay3i',
        messageContent,
        { chatId: chatId }
      );

    } catch (error) {
      console.error("Error sending message:", error.code, error.message);
      // Put the text back so user doesn't lose it
      setInputText(messageContent);
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '...';
    // Handle Firestore Timestamp objects
    if (timestamp.toDate) {
      return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    // Handle ISO string dates (old messages)
    if (typeof timestamp === 'string') {
      return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return '...';
  };

  const formatLastSeen = (timestamp) => {
    if (!timestamp) return 'Offline';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diff = (now - date) / 1000; // in seconds

    if (diff < 60) return 'Online';
    if (diff < 3600) return `Last seen ${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `Last seen ${Math.floor(diff / 3600)}h ago`;
    return `Last seen ${date.toLocaleDateString()}`;
  };

  const renderMessage = ({ item }) => {
    const isMine = item.senderId === currentUser.uid;
    return (
      <View style={[styles.messageBubble, isMine ? styles.myMessage : styles.theirMessage]}>
        <Text style={[styles.messageText, isMine ? styles.myMessageText : styles.theirMessageText]}>
          {item.text}
        </Text>
        <Text style={[styles.messageTime, isMine ? styles.myMessageTime : styles.theirMessageTime]}>
          {formatTime(item.createdAt)}
        </Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <ChevronLeft size={24} color="#1e293b" />
        </TouchableOpacity>
        <TouchableOpacity onPress={handleAvatarPress}>
          <Image
            source={{ uri: otherUserStatus.avatar || otherUser.avatar || 'https://randomuser.me/api/portraits/men/1.jpg' }}
            style={styles.headerAvatar}
          />
        </TouchableOpacity>
        <View style={styles.headerInfo}>
          <Text style={styles.headerName}>{otherUser.name}</Text>
          <Text style={[styles.headerStatus, !otherUserStatus.online && { color: '#64748b' }]}>
            {otherUserStatus.online ? 'Online' : formatLastSeen(otherUserStatus.lastSeen)}
          </Text>
        </View>
      </View>



      <KeyboardAvoidingView 
        style={{ flex: 1 }} 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
      >
        {/* Messages List */}
        <View style={{ flex: 1 }}>
          {loading ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color="#3b82f6" />
            </View>
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              renderItem={renderMessage}
              keyExtractor={(item) => item.id}
              contentContainerStyle={styles.listContent}
              onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
              ListEmptyComponent={
                <View style={styles.loadingContainer}>
                  <Text style={{ color: '#94a3b8', fontSize: 15 }}>No messages yet. Say hello! 👋</Text>
                </View>
              }
            />
          )}
        </View>

        {/* Input Area */}
        {chatUnlocked ? (
          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Type a message..."
              placeholderTextColor="#94a3b8"
              value={inputText}
              onChangeText={setInputText}
              multiline
            />
            <TouchableOpacity 
              style={[styles.sendButton, !inputText.trim() && styles.sendButtonDisabled]} 
              onPress={handleSend}
              disabled={!inputText.trim()}
            >
              <Send size={20} color="#fff" />
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.lockedContainer}>
            <Lock size={20} color="#94a3b8" />
            <Text style={styles.lockedText}>Chat is currently locked</Text>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  header: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    padding: 15, 
    backgroundColor: '#fff', 
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 }
  },
  backButton: { padding: 5, marginRight: 10 },
  headerAvatar: { width: 40, height: 40, borderRadius: 20, marginRight: 12 },
  headerInfo: { flex: 1 },
  headerName: { fontSize: 16, fontWeight: 'bold', color: '#1e293b' },
  headerStatus: { fontSize: 12, color: '#22c55e' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  listContent: { padding: 20, paddingBottom: 10, flexGrow: 1 },
  messageBubble: { 
    maxWidth: '80%', 
    paddingHorizontal: 15, 
    paddingVertical: 10, 
    borderRadius: 18, 
    marginBottom: 10,
    elevation: 1
  },
  myMessage: { 
    alignSelf: 'flex-end', 
    backgroundColor: '#2563eb', 
    borderBottomRightRadius: 2 
  },
  theirMessage: { 
    alignSelf: 'flex-start', 
    backgroundColor: '#fff', 
    borderBottomLeftRadius: 2 
  },
  messageText: { fontSize: 15 },
  myMessageText: { color: '#fff' },
  theirMessageText: { color: '#334155' },
  messageTime: { fontSize: 10, marginTop: 4, alignSelf: 'flex-end' },
  myMessageTime: { color: 'rgba(255,255,255,0.7)' },
  theirMessageTime: { color: '#94a3b8' },
  inputContainer: { 
    flexDirection: 'row', 
    alignItems: 'center', 
    padding: 15, 
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0'
  },
  input: { flex: 1, backgroundColor: '#f1f5f9', borderRadius: 25, paddingHorizontal: 20, paddingVertical: 10, marginRight: 10, maxHeight: 100, color: '#000', fontSize: 15 },
  sendButton: { 
    width: 45, 
    height: 45, 
    borderRadius: 22.5, 
    backgroundColor: '#2563eb', 
    alignItems: 'center', 
    justifyContent: 'center', 
    marginLeft: 10 
  },
  sendButtonDisabled: { backgroundColor: '#e2e8f0' },
  lockedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#f8fafc',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    gap: 10
  },
  lockedText: { color: '#64748b', fontSize: 15, fontWeight: '500' }
});

export default ChatScreen;
