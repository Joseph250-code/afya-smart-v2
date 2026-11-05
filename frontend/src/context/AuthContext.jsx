
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState
} from "react";

import {
  authApi,
  clearToken,
  getToken,
  saveToken
} from "../services/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [membership, setMembership] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback((userData) => {
    setUser(userData || null);

    const activeMembership =
      userData?.current_membership ||
      userData?.membership ||
      userData?.currentMembership ||
      null;

    setMembership(activeMembership);
  }, []);

  const login = async (credentials) => {
    const result = await authApi.login(credentials);

    const token =
      result.access_token ||
      result.access ||
      result.token;

    if (!token) {
      throw new Error("The server did not return an access token.");
    }

    saveToken(token);

    let userData =
      result.user ||
      result.profile ||
      null;

    if (!userData) {
      const profile = await authApi.me();
      userData = profile.user || profile.profile || profile;
    }

    applyUser(userData);

    return userData;
  };

  const register = async (details) => {
    return authApi.register(details);
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
    }

    clearToken();
    setUser(null);
    setMembership(null);
  };

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setMembership(null);
      return null;
    }

    const result = await authApi.me();
    const userData = result.user || result.profile || result;

    applyUser(userData);

    return userData;
  }, [applyUser]);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      if (!getToken()) {
        if (active) setLoading(false);
        return;
      }

      try {
        const result = await authApi.me();

        if (active) {
          applyUser(result.user || result.profile || result);
        }
      } catch {
        clearToken();

        if (active) {
          setUser(null);
          setMembership(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    initialize();

    return () => {
      active = false;
    };
  }, [applyUser]);

  const role = (
    membership?.role?.code ||
    membership?.role_code ||
    user?.role?.code ||
    user?.role_code ||
    ""
  ).toLowerCase();

  const value = {
    user,
    membership,
    role,
    loading,
    isAuthenticated: Boolean(user),
    login,
    register,
    logout,
    refreshUser
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
