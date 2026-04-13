import React, { createContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const AppContext = createContext();

export const AppProvider = ({ children }) => {
  const [theme, setTheme] = useState('light');
  const [language, setLanguage] = useState('en');

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem('appTheme');
        const savedLanguage = await AsyncStorage.getItem('appLanguage');
        if (savedTheme) setTheme(savedTheme);
        if (savedLanguage) setLanguage(savedLanguage);
      } catch (e) {
        console.error("Failed to load settings", e);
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

  const t = (en, fr, ar) => {
    if (language === 'fr') return fr || en;
    if (language === 'ar') return ar || en;
    return en;
  };

  return (
    <AppContext.Provider value={{ theme, language, toggleTheme, changeLanguage, t }}>
      {children}
    </AppContext.Provider>
  );
};
