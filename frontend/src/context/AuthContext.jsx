
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

import { supabase } from "../services/supabase";
import { authApi } from "../services/api";

const AuthContext = createContext(null);

const PASSWORD_RESET_REDIRECT =
  "https://afya-smart-cg0r.onrender.com/reset-password";

function extractPayload(response) {
  return response?.data || response || {};
}

function extractUser(response) {
  const payload = extractPayload(response);

  return (
    payload.user ||
    payload.profile ||
    payload.data?.user ||
    null
  );
}

function extractMemberships(response) {
  const payload = extractPayload(response);

  if (Array.isArray(payload.memberships)) {
    return payload.memberships;
  }

  if (Array.isArray(payload.data?.memberships)) {
    return payload.data.memberships;
  }

  return [];
}

function extractCurrentMembership(response, memberships) {
  const payload = extractPayload(response);

  return (
    payload.current_membership ||
    payload.currentMembership ||
    memberships.find(
      (item) => item.is_primary
    ) ||
    memberships.find(
      (item) => item.membership_status === "active"
    ) ||
    memberships[0] ||
    null
  );
}

function extractHospital(response, membership) {
  const payload = extractPayload(response);

  return (
    payload.hospital ||
    membership?.hospital ||
    null
  );
}

function extractRole(user, membership) {
  return (
    membership?.role?.code ||
    membership?.role?.name
      ?.toLowerCase()
      ?.replace(/\s+/g, "_") ||
    user?.role ||
    user?.role_code ||
    user?.account_type ||
    user?.user_metadata?.account_type ||
    (user?.is_platform_admin ? "platform_admin" : null)
  );
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [membership, setMembership] = useState(null);
  const [hospital, setHospital] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearAuthState = useCallback(() => {
    setSession(null);
    setUser(null);
    setMemberships([]);
    setMembership(null);
    setHospital(null);
  }, []);

  const applyProfile = useCallback(
    (response, authUser = null) => {
      const payload = extractPayload(response);
      const profile = extractUser(payload);
      const userMemberships = extractMemberships(payload);

      const currentMembership = extractCurrentMembership(
        payload,
        userMemberships
      );

      const hospitalData = extractHospital(
        payload,
        currentMembership
      );

      const accountType =
        profile?.account_type ||
        profile?.user_metadata?.account_type ||
        authUser?.user_metadata?.account_type ||
        payload.account_type ||
        null;

      if (profile) {
        const membershipRole = currentMembership?.role?.code || null;
        const membershipStatus = currentMembership?.membership_status || null;
        const resolvedRole = membershipRole ||
          (accountType === "staff" ? null : accountType) ||
          (profile.is_platform_admin || payload.is_platform_admin ? "platform_admin" : null);

        setUser({
          ...profile,
          role: resolvedRole,
          active_role: membershipStatus === "active" ? membershipRole : null,
          approval_status: membershipStatus && membershipStatus !== "active"
            ? membershipStatus
            : (membershipRole ? "approved" : null),
          account_type: accountType,
          user_metadata:
            profile.user_metadata ||
            authUser?.user_metadata ||
            {},
          is_platform_admin:
            profile.is_platform_admin ??
            payload.is_platform_admin ??
            false
        });
      } else if (authUser) {
        setUser({
          id: authUser.id,
          email: authUser.email,
          full_name:
            authUser.user_metadata?.full_name ||
            authUser.user_metadata?.name ||
            authUser.email,
          account_type: accountType,
          role: accountType === "staff" ? null : accountType,
          user_metadata: authUser.user_metadata || {},
          is_platform_admin: false
        });
      } else {
        setUser(null);
      }

      setMemberships(userMemberships);
      setMembership(currentMembership);
      setHospital(hospitalData);

      return {
        user: profile,
        memberships: userMemberships,
        membership: currentMembership,
        hospital: hospitalData
      };
    },
    []
  );

  const refreshUser = useCallback(async () => {
    const {
      data: { session: currentSession },
      error
    } = await supabase.auth.getSession();

    if (error) {
      throw error;
    }

    if (!currentSession) {
      clearAuthState();
      return null;
    }

    setSession(currentSession);

    const response = await authApi.me();

    return applyProfile(
      response,
      currentSession.user
    );
  }, [applyProfile, clearAuthState]);

  const login = useCallback(
    async (credentials) => {
      const result = await authApi.login(credentials);

      if (!result.session) {
        throw new Error(
          "Login succeeded but no session was returned."
        );
      }

      setSession(result.session);

      const response = await authApi.me();

      const profile = applyProfile(
        response,
        result.user || result.session.user
      );

      return {
        ...result,
        profile
      };
    },
    [applyProfile]
  );

  const registerPatient = useCallback(
    (details) => authApi.registerPatient(details),
    []
  );

  const registerStaff = useCallback(
    (details) => authApi.registerStaff(details),
    []
  );

  const register = useCallback(
    async (details) => {
      return details.account_type === "staff"
        ? registerStaff(details)
        : registerPatient(details);
    },
    [registerPatient, registerStaff]
  );

  // Send a Supabase password recovery email.
  const recoverPassword = useCallback(
    async (email) => {
      const normalizedEmail = email.trim().toLowerCase();

      if (!normalizedEmail) {
        throw new Error(
          "Enter your registered email address."
        );
      }

      const { data, error } =
        await supabase.auth.resetPasswordForEmail(
          normalizedEmail,
          {
            redirectTo: PASSWORD_RESET_REDIRECT
          }
        );

      if (error) {
        throw error;
      }

      return data;
    },
    []
  );

  // Update the password using the active recovery session.
  const resetPassword = useCallback(
    async ({ password }) => {
      if (!password || password.length < 8) {
        throw new Error(
          "Your password must contain at least 8 characters."
        );
      }

      const {
        data: { session: recoverySession },
        error: sessionError
      } = await supabase.auth.getSession();

      if (sessionError) {
        throw sessionError;
      }

      if (!recoverySession) {
        throw new Error(
          "Your recovery session has expired. Request a new password reset link."
        );
      }

      const { data, error } =
        await supabase.auth.updateUser({
          password
        });

      if (error) {
        throw error;
      }

      // End only this device's recovery session.
      const { error: signOutError } =
        await supabase.auth.signOut({
          scope: "local"
        });

      clearAuthState();

      if (signOutError) {
        console.error(
          "Password updated, but local sign-out failed:",
          signOutError
        );
      }

      return data;
    },
    [clearAuthState]
  );

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      clearAuthState();
    }
  }, [clearAuthState]);

  useEffect(() => {
    let mounted = true;

    async function loadInitialSession() {
      try {
        const {
          data: { session: currentSession },
          error
        } = await supabase.auth.getSession();

        if (error) {
          throw error;
        }

        if (!mounted) {
          return;
        }

        if (!currentSession) {
          clearAuthState();
          return;
        }

        setSession(currentSession);

        const response = await authApi.me();

        if (mounted) {
          applyProfile(
            response,
            currentSession.user
          );
        }
      } catch (error) {
        if (mounted) {
          clearAuthState();

          console.error(
            "Authentication initialization failed:",
            error
          );
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    loadInitialSession();

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange(
      (event, newSession) => {
        if (!mounted) {
          return;
        }

        if (event === "SIGNED_OUT" || !newSession) {
          clearAuthState();
          setLoading(false);
          return;
        }

        setSession(newSession);

        if (
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED"
        ) {
          // Load the profile outside the Supabase auth callback.
          Promise.resolve().then(async () => {
            try {
              const response = await authApi.me();

              if (mounted) {
                applyProfile(
                  response,
                  newSession.user
                );
              }
            } catch (error) {
              if (mounted) {
                console.error(
                  "Unable to refresh user profile:",
                  error
                );
              }
            } finally {
              if (mounted) {
                setLoading(false);
              }
            }
          });
        }

        // Password recovery is handled by ResetPassword.jsx.
        if (event === "PASSWORD_RECOVERY") {
          setLoading(false);
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [applyProfile, clearAuthState]);

  const role = useMemo(
    () => extractRole(user, membership),
    [user, membership]
  );

  const isPlatformAdmin = Boolean(
    user?.is_platform_admin ||
    role === "platform_admin"
  );

  const isAuthenticated = Boolean(
    session?.access_token
  );

  const value = {
    session,
    user,
    membership,
    memberships,
    hospital,
    role,
    isPlatformAdmin,
    isAuthenticated,
    loading,
    isLoading: loading,

    login,
    register,
    registerPatient,
    registerStaff,
    logout,
    refreshUser,

    recoverPassword,
    resetPassword,

    setMembership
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
      "useAuth must be used inside an AuthProvider."
    );
  }

  return context;
}
