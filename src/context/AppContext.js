import React, { createContext, useState, useEffect, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const AppContext = createContext();

// ─── Theme Palettes ────────────────────────────────────────────────────────────
const LIGHT_THEME = {
  mode: 'light',
  bg: '#f1f5f9',
  card: '#ffffff',
  surface: '#f8fafc',
  border: '#e2e8f0',
  divider: '#f1f5f9',
  text: '#1e293b',
  textSecondary: '#64748b',
  textMuted: '#94a3b8',
  headerBg: '#2563eb',
  headerText: '#ffffff',
  tabBar: '#ffffff',
  input: '#f8fafc',
  inputBorder: '#e2e8f0',
  statusBar: 'light-content',
  shadow: '#000',
  accent: '#2563eb',
  accentLight: '#eff6ff',
};

const DARK_THEME = {
  mode: 'dark',
  bg: '#0f172a',
  card: '#1e293b',
  surface: '#1e293b',
  border: '#334155',
  divider: '#1e293b',
  text: '#f1f5f9',
  textSecondary: '#94a3b8',
  textMuted: '#64748b',
  headerBg: '#1e3a5f',
  headerText: '#f1f5f9',
  tabBar: '#1e293b',
  input: '#0f172a',
  inputBorder: '#334155',
  statusBar: 'light-content',
  shadow: '#000',
  accent: '#3b82f6',
  accentLight: '#1e3a5f',
};

export const AppProvider = ({ children }) => {
  const [theme, setTheme] = useState('light');
  const [language, setLanguage] = useState('en');

  useEffect(() => {
    const loadSettings = async () => {
      try {
        // Theme button removed — always force light mode and clear any saved dark preference
        await AsyncStorage.setItem('appTheme', 'light');
        setTheme('light');

        const savedLanguage = await AsyncStorage.getItem('appLanguage');
        if (savedLanguage) setLanguage(savedLanguage);
      } catch (e) {
        console.error('Failed to load settings', e);
      }
    };
    loadSettings();
  }, []);

  const toggleTheme = async (newTheme) => {
    setTheme(newTheme);
    await AsyncStorage.setItem('appTheme', newTheme);
  };

  const changeLanguage = async (newLanguage) => {
    setLanguage(newLanguage);
    await AsyncStorage.setItem('appLanguage', newLanguage);
  };

  const t = useCallback((en, fr, ar) => {
    if (language === 'fr') return fr || en;
    if (language === 'ar') return ar || en;
    return en;
  }, [language]);

  const colors = useMemo(() => theme === 'dark' ? DARK_THEME : LIGHT_THEME, [theme]);

  return (
    <AppContext.Provider value={{ theme, language, toggleTheme, changeLanguage, t, colors }}>
      {children}
    </AppContext.Provider>
  );
};
