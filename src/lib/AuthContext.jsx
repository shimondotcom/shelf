import React, { createContext, useState, useContext, useEffect, useCallback, useRef } from 'react';
import { api, supabase } from '@/api/client';
import { rememberFor } from '@/lib/remembered';
import { hasChosenLanguage, isLanguage, lang, setLanguage } from '@/i18n';

const AuthContext = createContext();

// The language is part of the account, so emails can use it. New accounts get the language
// they signed up in. On a device where nobody has picked one, the account's language wins.
let languageSynced = false;
function syncLanguage(user) {
  if (languageSynced || !user) return;
  languageSynced = true;
  if (!user.locale) {
    api.auth.saveLanguage(lang).catch((e) => console.error('Could not save the language:', e));
  } else if (user.locale !== lang && isLanguage(user.locale) && !hasChosenLanguage()) {
    setLanguage(user.locale);
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState(null);

  const loadedAs = useRef(null); // auth id of the person in `user`
  const latestCheck = useRef(0);

  const checkUserAuth = useCallback(async () => {
    // A newer check replaces this one, so the page is drawn once, with the latest answer.
    const check = ++latestCheck.current;
    const replaced = () => check !== latestCheck.current;
    loadedAs.current = null;
    setIsLoadingAuth(true);
    setAuthError(null);
    try {
      const signedIn = await api.auth.isAuthenticated();
      if (replaced()) return;
      if (!signedIn) {
        rememberFor(null);
        setUser(null);
        setIsAuthenticated(false);
        return;
      }
      const currentUser = await api.auth.me();
      if (replaced()) return;
      loadedAs.current = currentUser.auth_user_id;
      rememberFor(currentUser.id);
      setUser(currentUser);
      setIsAuthenticated(true);
      // The login page is about to move on; the page it opens does this instead.
      if (!/^\/(login|watch)(\/|$)/.test(window.location.pathname)) syncLanguage(currentUser);
    } catch (error) {
      if (replaced()) return;
      console.error('User auth check failed:', error);
      setUser(null);
      setIsAuthenticated(false);
      if (error.status === 401 || error.status === 403) {
        setAuthError({ type: 'auth_required', message: error.message });
      }
    } finally {
      if (!replaced()) setIsLoadingAuth(false);
    }
  }, []);

  useEffect(() => {
    checkUserAuth();
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Supabase also sends SIGNED_IN each time the tab is shown again. Checking the same
      // person again would take the whole page down and load it from scratch.
      if (event === 'SIGNED_IN' && loadedAs.current && loadedAs.current === session?.user?.id) return;
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') checkUserAuth();
    });
    return () => data.subscription.unsubscribe();
  }, [checkUserAuth]);

  const logout = (shouldRedirect = true) => {
    loadedAs.current = null;
    setUser(null);
    setIsAuthenticated(false);
    api.auth.logout(shouldRedirect ? '/' : undefined);
  };

  // Changes the language of the site and, when signed in, of the emails too.
  const chooseLanguage = async (next) => {
    if (user) await api.auth.saveLanguage(next).catch((e) => console.error('Could not save the language:', e));
    setLanguage(next);
  };

  // After a change to the account, so every part of the page shows it.
  const updateUser = (changes) => setUser((u) => (u ? { ...u, ...changes } : u));

  const navigateToLogin = () => api.auth.redirectToLogin(window.location.href);

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError,
      appPublicSettings: null,
      logout,
      chooseLanguage,
      updateUser,
      navigateToLogin,
      checkAppState: checkUserAuth,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
