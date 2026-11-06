
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

import { supabase } from "../services/supabase";
import {
  authApi,
  hospitalApi
} from "../services/api";

const AuthContext = createContext(null);

function extractPayload(result) {
  return result?.data || result || {};
}

function extractUser(result) {
  const payload = extractPayload(result);

  return (
    payload.user ||
    payload.profile ||
    payload
  );
}

function extractMemberships(result, userData) {
  const payload = extractPayload(result);

  const memberships =
    payload.memberships ||
    userData?.memberships ||
    [];

  return Array.isArray(memberships) ? memberships : [];
}

function extractMembership(result, userData, memberships) {
  const payload = extractPayload(result);

  return (
    payload.current_membership ||
    payload.membership ||
    userData?.current_membership ||
    userData?.membership ||
    memberships.find(
      (membership) =>
        membership.membership_status === "active" &&
        membership.is_primary
    ) ||
    memberships.find(
      (membership) =>
        membership.membership_status === "active"
    ) ||
    null
  );
}

function extractHospital(result, userData, membership) {
  const payload = extractPayload(result);

  return (
    payload.hospital ||
    membership?.hospital ||
    userData?.hospital ||
    null
  );
}

function extractRole(membership, userData) {
  const role =
    membership?.role?.code ||
    membership?.role_code ||
    userData?.role?.code ||
    userData?.role_code ||
    "";

  return String(role).toLowerCase();
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [membership, setMembership] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [hospital, setHospital] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearUser = useCallback(() => {
    setUser(null);
    setMembership(null);
    setMemberships([]);
    setHospital(null);
  }, []);

  const applyUser = useCallback((result) => {
    const userData = extractUser(result);
    const userMemberships = extractMemberships(
      result,
      userData
    );

    const activeMembership = extractMembership(
      result,
      userData,
      userMemberships
    );

    const userHospital = extractHospital(
      result,
      userData,
      activeMembership
    );

    setUser(userData);
    setMemberships(userMemberships);
    setMembership(activeMembership);
    setHospital(userHospital);

    return userData;
  }, []);

  const refreshUser = useCallback(async () => {
    const {
      data: { session: currentSession },
      error
    } = await supabase.auth.getSession();

    if (error) {
      throw error;
    }

    if (!currentSession) {
      setSession(null);
      clearUser();
      return null;
    }

    setSession(currentSession);

    const result = await authApi.me();
    const userData = applyUser(result);

    return userData;
  }, [applyUser, clearUser]);

  const login = useCallback(async (credentials) => {
    const result = await authApi.login(credentials);

    setSession(result.session);

    const profile = await authApi.me();

    return applyUser(profile);
  }, [applyUser]);

  const register = useCallback(async (details) => {
    const result = await authApi.register(details);

    if (result.session) {
      setSession(result.session);

      try {
        const profile = await authApi.me();
        applyUser(profile);
      } catch (error) {
        clearUser();
        throw error;
      }
    }

    return result;
  }, [applyUser, clearUser]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      setSession(null);
      clearUser();
    }
  }, [clearUser]);

  useEffect(() => {
    let active = true;

    const loadProfile = async (currentSession) => {
      if (!currentSession) {
        if (active) {
          clearUser();
        }

        return;
      }

      try {
        const result = await authApi.me();

        if (active) {
          applyUser(result);
        }
      } catch (error) {
        if (active) {
          clearUser();
        }
      }
    };

    const initialize = async () => {
      try {
        const {
          data: { session: currentSession },
          error
        } = await supabase.auth.getSession();

        if (error) {
          throw error;
        }

        if (!active) {
          return;
        }

        setSession(currentSession);

        if (currentSession) {
          await loadProfile(currentSession);
        }
      } catch (error) {
        if (active) {
          setSession(null);
          clearUser();
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(
      (event, currentSession) => {
        if (!active) {
          return;
        }

        setSession(currentSession);

        if (event === "SIGNED_OUT" || !currentSession) {
          clearUser();
          setLoading(false);
          return;
        }

        if (
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED" ||
          event === "USER_UPDATED"
        ) {
          Promise.resolve().then(() =>
            loadProfile(currentSession)
          );
        }
      }
    );

    initialize();

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [applyUser, clearUser]);

  const role = extractRole(membership, user);

  const isPlatformAdmin =
    role === "platform_admin" ||
    user?.is_platform_admin === true ||
    user?.platform_admin === true;

  const isAuthenticated = Boolean(
    session?.access_token
  );

  const value = useMemo(
    () => ({
      session,
      user,
      membership,
      memberships,
      hospital,
      role,
      isPlatformAdmin,
      isAuthenticated,
      loading,
      login,
      register,
      logout,
      refreshUser,
      setMembership
    }),
    [
      session,
      user,
      membership,
      memberships,
      hospital,
      role,
      isPlatformAdmin,
      isAuthenticated,
      loading,
      login,
      register,
      logout,
      refreshUser
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error(
      "useAuth must be used inside AuthProvider."
    );
  }

  return context;
}
