
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";

import { authService } from "../services/authService.js";

const AuthContext = createContext(null);

function extractUser(response) {
  if (!response) {
    return null;
  }

  return response.user || response.profile || response;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState(null);

  const updateAuthenticatedUser = useCallback((userData) => {
    if (!userData || typeof userData !== "object") {
      setUser(null);
      setIsAuthenticated(false);
      return null;
    }

    setUser(userData);
    setIsAuthenticated(true);

    return userData;
  }, []);

  const clearAuthentication = useCallback(() => {
    authService.logout();
    setUser(null);
    setIsAuthenticated(false);
    setAuthError(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const response = await authService.getCurrentUser();
    const authenticatedUser = extractUser(response);

    if (!authenticatedUser || !authenticatedUser.id) {
      throw new Error("Your account information could not be verified.");
    }

    updateAuthenticatedUser(authenticatedUser);

    return authenticatedUser;
  }, [updateAuthenticatedUser]);

  const restoreSession = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);

    if (!authService.getAccessToken()) {
      clearAuthentication();
      setIsLoading(false);
      return null;
    }

    try {
      return await refreshUser();
    } catch {
      try {
        await authService.refreshSession();
        return await refreshUser();
      } catch {
        clearAuthentication();
        return null;
      }
    } finally {
      setIsLoading(false);
    }
  }, [clearAuthentication, refreshUser]);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = useCallback(async (credentials) => {
    setIsLoading(true);
    setAuthError(null);

    try {
      const response = await authService.login(credentials);

      let authenticatedUser = extractUser(response);

      if (!authenticatedUser || !authenticatedUser.id) {
        authenticatedUser = await refreshUser();
      } else {
        updateAuthenticatedUser(authenticatedUser);
      }

      return {
        success: true,
        user: authenticatedUser,
        response
      };
    } catch (error) {
      clearAuthentication();
      setAuthError(error.message || "Login failed. Please try again.");
      throw error;
    } finally {
      setIsLoading(false);
    }
  }, [clearAuthentication, refreshUser, updateAuthenticatedUser]);

  const registerPatient = useCallback(async (patientData) => {
    setAuthError(null);

    try {
      return await authService.registerPatient(patientData);
    } catch (error) {
      setAuthError(error.message || "Patient registration failed.");
      throw error;
    }
  }, []);

  const registerStaff = useCallback(async (staffData) => {
    setAuthError(null);

    try {
      return await authService.registerStaff(staffData);
    } catch (error) {
      setAuthError(error.message || "Staff registration failed.");
      throw error;
    }
  }, []);

  const recoverPassword = useCallback(async (email) => {
    setAuthError(null);

    try {
      return await authService.recoverPassword(email);
    } catch (error) {
      setAuthError(error.message || "Password recovery could not be completed.");
      throw error;
    }
  }, []);

  const resetPassword = useCallback(async (data) => {
    setAuthError(null);

    try {
      return await authService.resetPassword(data);
    } catch (error) {
      setAuthError(error.message || "Password reset failed.");
      throw error;
    }
  }, []);

  const logout = useCallback(async () => {
    clearAuthentication();
  }, [clearAuthentication]);

  const hasRole = useCallback((allowedRoles) => {
    if (!user) {
      return false;
    }

    const roles = Array.isArray(user.roles)
      ? user.roles
      : user.role
        ? [user.role]
        : [];

    const allowed = Array.isArray(allowedRoles)
      ? allowedRoles
      : [allowedRoles];

    return roles.some(role => allowed.includes(role));
  }, [user]);

  const hasPermission = useCallback((permission) => {
    if (!user || !Array.isArray(user.permissions)) {
      return false;
    }

    return user.permissions.includes(permission);
  }, [user]);

  const value = useMemo(() => ({
    user,
    token: authService.getAccessToken(),
    isLoading,
    isAuthenticated,
    authError,
    login,
    logout,
    registerPatient,
    registerStaff,
    recoverPassword,
    resetPassword,
    refreshUser,
    restoreSession,
    hasRole,
    hasPermission,
    clearAuthentication
  }), [
    user,
    isLoading,
    isAuthenticated,
    authError,
    login,
    logout,
    registerPatient,
    registerStaff,
    recoverPassword,
    resetPassword,
    refreshUser,
    restoreSession,
    hasRole,
    hasPermission,
    clearAuthentication
  ]);

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider.");
  }

  return context;
}
