import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform, Image, ActivityIndicator, Alert, InteractionManager } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { auth, db } from '../src/config/firebase';
import { collection, addDoc, query, where, orderBy, onSnapshot, doc, updateDoc, serverTimestamp, increment, getDocs } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage } from '../src/config/firebase';
import { launchImageLibrary } from 'react-native-image-picker';
import { ChevronLeft, Send, Lock, ShieldOff, Image as ImageIcon } from 'lucide-react-native';
import notificationService from '../src/services/notificationService';

const ChatScreen = ({ route, navigation }) => {
  const { chatId, otherUser } = route.params || {};
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(true);
  const [chatUnlocked, setChatUnlocked] = useState(false);
  const [chatClosedByRefund, setChatClosedByRefund] = useState(false);
  const [otherUserStatus, setOtherUserStatus] = useState({ online: false, lastSeen: null });

  const [uploadingImage, setUploadingImage] = useState(false);

  const handleAvatarPress = async () => {
    try {
      const q = query(collection(db, 'professionals'), where('userId', '==', otherUser.uid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        const proData = { id: snap.docs[0].id, ...snap.docs[0].data() };
        navigation.navigate('ProfileDetail', { pro: proData });
      } else {
        // Build mock pro for client
        const mockProData = {
           id: otherUser.uid,
           userId: otherUser.uid,
           name: otherUser.name || 'Client',
           job: 'Client',
           isClientOnly: true,
           image: otherUserStatus.avatar || otherUser.avatar
        };
        navigation.navigate('ProfileDetail', { pro: mockProData });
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

  // Monitor other user's presence (lightweight – runs immediately)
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

  // ── Defer heavy Firestore listeners until nav animation completes ──────────
  useEffect(() => {
    if (!currentUser || !otherUser.uid) return;

    let unsubUnlock1, unsubUnlock2, unsubRefund, unsubMessages;

    const interactionPromise = InteractionManager.runAfterInteractions(() => {
      // ── 1. Chat unlock check (booking-based) ─────────────────────────────
      const checkIsUnlocked = (data, otherUid, roleField) => {
        if (data[roleField] === otherUid && data.status === 'accepted') {
          if (!data.date || !data.slot) return true;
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

      const q1 = query(
        collection(db, 'bookings'),
        where('proUserId', '==', currentUser.uid)
      );
      unsubUnlock1 = onSnapshot(q1, (snap1) => {
        unlocked1 = false;
        snap1.forEach(d => {
          if (checkIsUnlocked(d.data(), otherUser.uid, 'userId')) unlocked1 = true;
        });
        setChatUnlocked(unlocked1 || unlocked2);
      }, err => console.log('Chat check error Q1:', err.message));

      const q2 = query(
        collection(db, 'bookings'),
        where('userId', '==', currentUser.uid)
      );
      unsubUnlock2 = onSnapshot(q2, (snap2) => {
        unlocked2 = false;
        snap2.forEach(d => {
          if (checkIsUnlocked(d.data(), otherUser.uid, 'proUserId')) unlocked2 = true;
        });
        setChatUnlocked(unlocked1 || unlocked2);
      }, err => console.log('Chat check error Q2:', err.message));

      // ── 2. Refund-approved listener → auto-close chat ────────────────────
      // A chat is closed if ANY approved refund exists between these two users.
      const refundQ = query(
        collection(db, 'refundRequests'),
        where('status', '==', 'approved')
      );
      unsubRefund = onSnapshot(refundQ, (snap) => {
        let closed = false;
        snap.forEach(d => {
          const data = d.data();
          const isMatch =
            (data.userId === currentUser.uid && data.clientUserId === otherUser.uid) ||
            (data.userId === otherUser.uid && data.clientUserId === currentUser.uid);
          if (isMatch) closed = true;
        });
        setChatClosedByRefund(closed);
      }, err => console.log('Refund check error:', err.message));

      // ── 3. Messages listener ──────────────────────────────────────────────
      const messagesRef = collection(db, 'chats', chatId, 'messages');
      const msgQ = query(messagesRef, orderBy('createdAt', 'asc'));

      unsubMessages = onSnapshot(msgQ, (snapshot) => {
        const msgs = [];
        snapshot.forEach((d) => {
          const data = d.data();
          msgs.push({ id: d.id, ...data });
        });
        setMessages(msgs);
        setLoading(false);
        setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 200);
      }, (error) => {
        console.error('Chat snapshot error:', error.code, error.message);
        setLoading(false);
      });
    });

    return () => {
      interactionPromise.cancel();
      if (unsubUnlock1) unsubUnlock1();
      if (unsubUnlock2) unsubUnlock2();
      if (unsubRefund) unsubRefund();
      if (unsubMessages) unsubMessages();
    };
  }, [chatId, currentUser, otherUser.uid]);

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
      console.error('Error sending message:', error.code, error.message);
      setInputText(messageContent);
    }
  };

  const handlePickImage = () => {
    launchImageLibrary({ mediaType: 'photo', quality: 0.6 }, async (response) => {
      if (response.didCancel) return;
      if (response.errorCode) {
        Alert.alert('Error', response.errorMessage);
        return;
      }
      if (response.assets && response.assets.length > 0) {
        const asset = response.assets[0];
        uploadImageAndSend(asset.uri);
      }
    });
  };

  const uploadImageAndSend = async (fileUri) => {
    try {
      setUploadingImage(true);
      const filename = `${chatId}_${Date.now()}.jpg`;
      const storageRef = ref(storage, `chatImages/${chatId}/${filename}`);
      
      const response = await fetch(fileUri);
      const blob = await response.blob();

      const uploadTask = uploadBytesResumable(storageRef, blob);
      uploadTask.on('state_changed', 
        (snapshot) => {}, 
        (error) => {
           console.error('Upload Error:', error);
           setUploadingImage(false);
           Alert.alert('Error', 'Could not upload image.');
        }, 
        async () => {
          const downloadUrl = await getDownloadURL(uploadTask.snapshot.ref);
          // Send message with image
          const messagesRef = collection(db, 'chats', chatId, 'messages');
          await addDoc(messagesRef, {
            text: '📷 Image', // placeholder text
            imageUrl: downloadUrl,
            senderId: currentUser.uid,
            createdAt: serverTimestamp(),
          });

          const chatDocRef = doc(db, 'chats', chatId);
          await updateDoc(chatDocRef, {
            lastMessage: '📷 Image',
            updatedAt: serverTimestamp(),
            lastSenderId: currentUser.uid,
            [`unreadCounts.${otherUser.uid}`]: increment(1),
          });
          
          await notificationService.sendVercelPush(
            db,
            otherUser.uid,
            currentUser.displayName || 'Snay3i',
            '📷 Image',
            { chatId: chatId }
          );

          setUploadingImage(false);
        }
      );
    } catch (e) {
      console.error(e);
      setUploadingImage(false);
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return '...';
    if (timestamp.toDate) {
      return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    if (typeof timestamp === 'string') {
      return new Date(timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return '...';
  };

  const formatLastSeen = (timestamp) => {
    if (!timestamp) return 'Offline';
    const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp);
    const now = new Date();
    const diff = (now - date) / 1000;
    if (diff < 60) return 'Online';
    if (diff < 3600) return `Last seen ${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `Last seen ${Math.floor(diff / 3600)}h ago`;
    return `Last seen ${date.toLocaleDateString()}`;
  };

  const renderMessage = ({ item }) => {
    const isMine = item.senderId === currentUser.uid;
    return (
      <View style={[styles.messageBubble, isMine ? styles.myMessage : styles.theirMessage]}>
        {item.imageUrl ? (
          <Image source={{ uri: item.imageUrl }} style={styles.messageImage} resizeMode="contain" />
        ) : (
          <Text style={[styles.messageText, isMine ? styles.myMessageText : styles.theirMessageText]}>
            {item.text}
          </Text>
        )}
        <Text style={[styles.messageTime, isMine ? styles.myMessageTime : styles.theirMessageTime]}>
          {formatTime(item.createdAt)}
        </Text>
      </View>
    );
  };

  // Determine what to show in the input area
  const renderInputArea = () => {
    if (chatClosedByRefund) {
      return (
        <View style={styles.refundClosedContainer}>
          <ShieldOff size={20} color="#ef4444" />
          <Text style={styles.refundClosedText}>
            This chat was closed after a refund was approved.
          </Text>
        </View>
      );
    }
    if (!chatUnlocked) {
      return (
        <View style={styles.lockedContainer}>
          <Lock size={20} color="#94a3b8" />
          <Text style={styles.lockedText}>Chat is currently locked</Text>
        </View>
      );
    }
    return (
      <View style={styles.inputContainer}>
        <TouchableOpacity style={styles.attachBtn} onPress={handlePickImage} disabled={uploadingImage}>
          {uploadingImage ? <ActivityIndicator size="small" color="#2563eb" /> : <ImageIcon size={24} color="#94a3b8" />}
        </TouchableOpacity>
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
        {chatClosedByRefund && (
          <View style={styles.refundBadge}>
            <ShieldOff size={14} color="#ef4444" />
          </View>
        )}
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
        {renderInputArea()}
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
  refundBadge: {
    backgroundColor: '#fee2e2',
    padding: 6,
    borderRadius: 10,
  },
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
    padding: 10,
    paddingHorizontal: 15,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0'
  },
  attachBtn: {
    padding: 8,
    marginRight: 6
  },
  input: { flex: 1, backgroundColor: '#f1f5f9', borderRadius: 25, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, marginRight: 10, maxHeight: 100, color: '#000', fontSize: 15 },
  messageImage: {
    width: 200,
    height: 300,
    borderRadius: 12,
    marginBottom: 5,
    backgroundColor: 'rgba(0,0,0,0.05)',
  },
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
  lockedText: { color: '#64748b', fontSize: 15, fontWeight: '500' },
  refundClosedContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: '#fff1f2',
    borderTopWidth: 1,
    borderTopColor: '#fecdd3',
    gap: 10,
  },
  refundClosedText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
});

export default ChatScreen;
