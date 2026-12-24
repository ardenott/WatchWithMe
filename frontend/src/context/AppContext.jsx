import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { account as accountApi, auth, admin } from '../api/index.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [plexConfigured, setPlexConfigured] = useState(false);
  const [serverName, setServerName] = useState(null);
  const [statusFailed, setStatusFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState(null); // { isAdmin, name } once signed in
  const [hasAdminPassword, setHasAdminPassword] = useState(false);
  const [toasts, setToasts] = useState([]);

  const checkStatus = useCallback(async () => {
    try {
      const [plexData, adminData, accountData] = await Promise.all([auth.status(), admin.status(), accountApi.get()]);
      setPlexConfigured(plexData.configured);
      setServerName(plexData.serverName);
      setAccount(accountData.account);
      setHasAdminPassword(adminData.hasPassword);
      setStatusFailed(false);
    } catch {
      setPlexConfigured(false);
      setAccount(null);
      setHasAdminPassword(false);
      setStatusFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { checkStatus(); }, [checkStatus]);

  const handleLogout = useCallback(async () => {
    await Promise.all([admin.logout(), accountApi.logout()]);
    setAccount(null);
  }, []);

  const showToast = useCallback((message) => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts(t => [...t, { id, message }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 3000);
  }, []);

  return (
    <AppContext.Provider value={{
      plexConfigured,
      serverName,
      statusFailed,
      loading,
      account,
      adminLoggedIn: !!account?.isAdmin,
      hasAdminPassword,
      checkStatus,
      handleLogout,
      showToast,
      toasts,
    }}>
      {children}
      <div className="toast-container">
        {toasts.map(t => (
          <div key={t.id} className="toast">{t.message}</div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
