'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { DICTIONARY, Language } from './i18n';

interface LanguageContextValue {
  language: Language;
  direction: 'rtl' | 'ltr';
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => void;
  t: (key: keyof typeof DICTIONARY['ar']) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function writeLanguageCookie(lang: Language) {
  if (typeof document !== 'undefined') {
    document.cookie = `scouts_language=${lang}; path=/; max-age=31536000; SameSite=Lax`;
  }
}

export function LanguageProvider({
  children,
  initialLanguage = 'ar',
}: {
  children: React.ReactNode;
  initialLanguage?: Language;
}) {
  // Strictly locked to Arabic ('ar', 'rtl') for now
  void initialLanguage;
  const language: Language = 'ar';
  const direction: 'rtl' | 'ltr' = 'rtl';

  useEffect(() => {
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    writeLanguageCookie('ar');
    try {
      localStorage.setItem('scouts_language', 'ar');
    } catch {
      // ignore
    }
  }, []);

  const setLanguage = (_lang: Language) => {
    // Locked to Arabic
  };

  const toggleLanguage = () => {
    // Locked to Arabic
  };

  const t = (key: keyof typeof DICTIONARY['ar']): string => {
    return (DICTIONARY['ar'] as any)[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, direction, setLanguage, toggleLanguage, t }}>
      <div dir={direction} className="font-arabic">
        {children}
      </div>
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}
