'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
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
  initialLanguage = 'en',
}: {
  children: React.ReactNode;
  initialLanguage?: Language;
}) {
  const [language, setLanguageState] = useState<Language>(initialLanguage);

  // One-time migration from localStorage if cookie is not yet set
  useEffect(() => {
    try {
      const hasCookie = document.cookie.split('; ').some((c) => c.startsWith('scouts_language='));
      if (!hasCookie) {
        const savedLang = localStorage.getItem('scouts_language') as Language;
        if (savedLang === 'ar' || savedLang === 'en') {
          setLanguageState(savedLang);
          writeLanguageCookie(savedLang);
        }
      }
    } catch {
      // ignore
    }
  }, []);

  const direction = language === 'ar' ? 'rtl' : 'ltr';

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = direction;
  }, [language, direction]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    writeLanguageCookie(lang);
    try {
      localStorage.setItem('scouts_language', lang);
    } catch {
      // ignore
    }
  };

  const toggleLanguage = () => {
    setLanguage(language === 'ar' ? 'en' : 'ar');
  };

  const t = (key: keyof typeof DICTIONARY['ar']): string => {
    const dict = DICTIONARY[language] || DICTIONARY['en'] || DICTIONARY['ar'];
    return (dict as any)[key] || (DICTIONARY['en'] as any)[key] || (DICTIONARY['ar'] as any)[key] || key;
  };

  return (
    <LanguageContext.Provider value={{ language, direction, setLanguage, toggleLanguage, t }}>
      <div dir={direction} className={language === 'ar' ? 'font-arabic' : 'font-sans'}>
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
