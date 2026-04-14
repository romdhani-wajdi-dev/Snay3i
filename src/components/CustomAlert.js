import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import { CheckCircle2, XCircle, AlertTriangle, Info } from 'lucide-react-native';

/**
 * CustomAlert — drop-in replacement for Alert.alert
 *
 * Usage (hook-based, from any screen):
 *   const { showAlert, AlertComponent } = useCustomAlert();
 *   showAlert({ type:'success'|'error'|'warning'|'info', title, message, buttons });
 *   ...return ( <> ... {AlertComponent} </> );
 */

export const useCustomAlert = () => {
  const [alertConfig, setAlertConfig] = React.useState(null);

  const showAlert = React.useCallback((config) => {
    setAlertConfig(config);
  }, []);

  const hideAlert = React.useCallback(() => {
    setAlertConfig(null);
  }, []);

  const AlertComponent = alertConfig ? (
    <CustomAlert
      visible={!!alertConfig}
      type={alertConfig.type || 'info'}
      title={alertConfig.title}
      message={alertConfig.message}
      buttons={alertConfig.buttons || [{ text: 'OK' }]}
      onClose={hideAlert}
    />
  ) : null;

  return { showAlert, AlertComponent, hideAlert };
};

const TYPES = {
  success: {
    icon: CheckCircle2,
    color: '#10b981',
    bg: '#ecfdf5',
    titleColor: '#065f46',
    gradient: '#d1fae5',
  },
  error: {
    icon: XCircle,
    color: '#ef4444',
    bg: '#fef2f2',
    titleColor: '#7f1d1d',
    gradient: '#fee2e2',
  },
  warning: {
    icon: AlertTriangle,
    color: '#f59e0b',
    bg: '#fffbeb',
    titleColor: '#78350f',
    gradient: '#fef3c7',
  },
  info: {
    icon: Info,
    color: '#3b82f6',
    bg: '#eff6ff',
    titleColor: '#1e3a5f',
    gradient: '#dbeafe',
  },
};

const CustomAlert = ({ visible, type = 'info', title, message, buttons, onClose }) => {
  const config = TYPES[type] || TYPES.info;
  const Icon = config.icon;

  const handleButton = (btn) => {
    onClose();
    if (btn.onPress) btn.onPress();
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Icon circle */}
          <View style={[styles.iconCircle, { backgroundColor: config.gradient }]}>
            <Icon size={40} color={config.color} />
          </View>

          {/* Title */}
          <Text style={[styles.title, { color: config.titleColor }]}>{title}</Text>

          {/* Message */}
          {!!message && (
            <Text style={styles.message}>{message}</Text>
          )}

          {/* Divider */}
          <View style={styles.divider} />

          {/* Buttons */}
          <View style={[
            styles.buttonsRow,
            buttons.length === 1 && { justifyContent: 'center' }
          ]}>
            {buttons.map((btn, idx) => {
              const isDestructive = btn.style === 'destructive';
              const isCancel = btn.style === 'cancel';
              const isPrimary = !isDestructive && !isCancel;

              let btnBg = config.color;
              let btnText = '#fff';

              if (isCancel) { btnBg = '#f1f5f9'; btnText = '#64748b'; }
              if (isDestructive) { btnBg = '#ef4444'; btnText = '#fff'; }

              return (
                <TouchableOpacity
                  key={idx}
                  style={[
                    styles.button,
                    { backgroundColor: btnBg, flex: buttons.length > 1 ? 1 : 0, minWidth: buttons.length === 1 ? 140 : undefined },
                    idx > 0 && { marginLeft: 10 },
                  ]}
                  onPress={() => handleButton(btn)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.buttonText, { color: btnText }]}>
                    {btn.text}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 30,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 28,
    paddingTop: 10,
    paddingBottom: 25,
    paddingHorizontal: 25,
    alignItems: 'center',
    width: '100%',
    maxWidth: 360,
    elevation: 24,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
  },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    marginTop: 10,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
    letterSpacing: 0.2,
  },
  message: {
    fontSize: 15,
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 4,
  },
  divider: {
    height: 1,
    backgroundColor: '#f1f5f9',
    width: '100%',
    marginVertical: 18,
  },
  buttonsRow: {
    flexDirection: 'row',
    width: '100%',
  },
  button: {
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});

export default CustomAlert;
