import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Modal } from 'react-native';
import { Bell, X } from 'lucide-react-native';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../config/firebase';

const NotificationModal = ({ visible, onClose, notifications, onAction }) => {
  return (
    <Modal
      animationType="slide"
      transparent={true}
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalContent, { maxHeight: '80%' }]}>
          <View style={styles.modalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={styles.modalTitle}>Notifications</Text>
              <View style={styles.activeNotifCount}>
                <Text style={styles.activeNotifCountText}>{notifications.length}</Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose}>
              <X size={24} color="#64748b" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 20 }}>
            {notifications.length === 0 ? (
              <View style={{ alignItems: 'center', marginTop: 40 }}>
                <Bell size={40} color="#e2e8f0" />
                <Text style={{ marginTop: 15, color: '#94a3b8', fontSize: 16 }}>No new notifications.</Text>
              </View>
            ) : (
              notifications.map((notif) => (
                <View key={notif.id} style={styles.notifCard}>
                  <View style={styles.notifIconContainer}>
                    <Bell size={20} color={notif.type === 'booking_request' ? '#3b82f6' : '#ec4899'} />
                  </View>
                  <View style={styles.notifBody}>
                    <Text style={styles.notifMessage}>{notif.message}</Text>
                    <Text style={styles.notifTime}>{notif.createdAt ? new Date(notif.createdAt).toLocaleString() : ''}</Text>
                    
                    {notif.type === 'booking_request' ? (
                      <View style={styles.notifActions}>
                        <TouchableOpacity 
                          style={[styles.actionBtn, { backgroundColor: '#3b82f6' }]} 
                          onPress={() => onAction(notif, 'accepted')}
                        >
                          <Text style={styles.actionBtnText}>Accept</Text>
                        </TouchableOpacity>
                        <TouchableOpacity 
                          style={[styles.actionBtn, { backgroundColor: '#ef4444' }]} 
                          onPress={() => onAction(notif, 'rejected')}
                        >
                          <Text style={styles.actionBtnText}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <TouchableOpacity 
                        style={[styles.actionBtn, { backgroundColor: '#f1f5f9', marginTop: 10 }]} 
                        onPress={() => onAction(notif, 'read')}
                      >
                        <Text style={[styles.actionBtnText, { color: '#64748b' }]}>Mark as Read</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 25 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1e293b' },
  activeNotifCount: {
    backgroundColor: '#ef4444',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10
  },
  activeNotifCountText: { color: '#fff', fontSize: 13, fontWeight: 'bold' },
  notifCard: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#f1f5f9',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5
  },
  notifIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 15
  },
  notifBody: { flex: 1 },
  notifMessage: { fontSize: 15, color: '#334155', lineHeight: 22, fontWeight: '500' },
  notifTime: { fontSize: 12, color: '#94a3b8', marginTop: 5 },
  notifActions: { flexDirection: 'row', gap: 10, marginTop: 15 },
  actionBtn: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  actionBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 }
});

export default NotificationModal;
