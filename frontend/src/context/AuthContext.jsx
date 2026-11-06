
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

import {
  authApi,
  clearToken,
  getToken,
  saveToken
} from "../services/api";

const AuthContext = createContext(null);

function extractUser(result) {
  return result?.user || result?.profile || result?.data?.user || result?.data?.profile || result?.data || result;
}

function extractMembership(userData) {
  return (
    userData?.current_membership ||
    userData?.membership ||
    userData?.currentMembership ||
    userData?.memberships?.find(
      (item) => item.membership_status === "active" && item.is_primary
    ) ||
    userData?.memberships?.find(
      (item) => item.membership_status === "active"
    ) ||
    null
  );
}

function extractRole(userData, membership) {
  if (
    userData?.is_platform_admin === true ||
    userData?.platform_admin === true
  ) {
    return "platform_admin";
  }

  return (
    membership?.role?.code ||
    membership?.role_code ||
    userData?.role?.code ||
    userData?.role_code ||
    ""
  ).toLowerCase();
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [membership, setMembership] = useState(null);
  const [hospital, setHospital] = useState(null);
  const [loading, setLoading] = useState(true);

  const applyUser = useCallback((userData) => {
    const normalizedUser = userData || null;

    const activeMembership = extractMembership(normalizedUser);

    const currentHospital =
      normalizedUser?.current_hospital ||
      normalizedUser?.hospital ||
      activeMembership?.hospital ||
      null;

    setUser(normalizedUser);
    setMembership(activeMembership);
    setHospital(currentHospital);
  }, []);

  const login = useCallback(async (credentials) => {
    const result = await authApi.login(credentials);

    const token =
      result?.access_token ||
      result?.access ||
      result?.token;

    if (!token) {
      throw new Error("The server did not return an access token.");
    }

    saveToken(token);

    try {
      let userData = extractUser(result);

      if (
        !userData ||
        (!userData.id && !userData.profile_id)
      ) {
        const profileResult = await authApi.me();
        userData = extractUser(profileResult);
      }

      if (!userData) {
        throw new Error("Unable to load your account profile.");
      }

      applyUser(userData);

      return userData;
    } catch (error) {
      clearToken();
      setUser(null);
      setMembership(null);
      setHospital(null);
      throw error;
    }
  }, [applyUser]);

  const register = useCallback(async (details) => {
    return authApi.register(details);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      console.error("Server logout failed:", error);
    } finally {
      clearToken();
      setUser(null);
      setMembership(null);
      setHospital(null);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) {
      setUser(null);
      setMembership(null);
      setHospital(null);
      return null;
    }

    try {
      const result = await authApi.me();
      const userData = extractUser(result);

      if (!userData) {
        throw new Error("Unable to load your account profile.");
      }

      applyUser(userData);

      return userData;
    } catch (error) {
      clearToken();
      setUser(null);
      setMembership(null);
      setHospital(null);
      throw error;
    }
  }, [applyUser]);

  useEffect(() => {
    let active = true;

    const initialize = async () => {
      try {
        if (!getToken()) {
          return;
        }

        const result = await authApi.me();
        const userData = extractUser(result);

        if (active && userData) {
          applyUser(userData);
        } else if (active) {
          clearToken();
        }
      } catch (error) {
        clearToken();

        if (active) {
          setUser(null);
          setMembership(null);
          setHospital(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    initialize();

    return () => {
      active = false;
    };
  }, [applyUser]);

  const role = extractRole(user, membership);

  const memberships = useMemo(
    () => user?.memberships || (membership ? [membership] : []),
    [user, membership]
  );

  const isPlatformAdmin =
    role === "platform_admin";

  const isAuthenticated =
    Boolean(user && getToken());

  const value = {
    user,
    membership,
    memberships,
    hospital,
    role,
    loading,
    isAuthenticated,
    isPlatformAdmin,
    login,
    register,
    logout,
    refreshUser,
    setMembership: (nextMembership) => {
      setMembership(nextMembership);
      setHospital(
        nextMembership?.hospital || null
      );
    }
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
    throw new Error(
      "useAuth must be used inside AuthProvider"
    );
  }

  return context;
}
