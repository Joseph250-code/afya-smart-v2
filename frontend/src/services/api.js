
import { supabase } from "./supabase";

const API_URL = import.meta.env.VITE_API_URL;

if (!API_URL) {
  throw new Error("Backend API URL is missing.");
}

export async function apiRequest(endpoint, options = {}) {
  const {
    data: { session },
    error: sessionError
  } = await supabase.auth.getSession();

  if (sessionError) {
    throw sessionError;
  }

  const headers = {
    ...options.headers
  };

  if (!(options.body instanceof FormData)) {
    headers["Content-Type"] =
      headers["Content-Type"] || "application/json";
  }

  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const response = await fetch(
    `${API_URL.replace(/\/$/, "")}${endpoint}`,
    {
      ...options,
      headers
    }
  );

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      result.message ||
      result.error ||
      result.detail ||
      "Request failed."
    );
  }

  return result;
}

export const authApi = {
  login: async (credentials) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password
    });

    if (error) {
      throw error;
    }

    return {
      access_token: data.session?.access_token,
      session: data.session,
      user: data.user
    };
  },

  register: async (details) => {
    const { data, error } = await supabase.auth.signUp({
      email: details.email,
      password: details.password,
      options: {
        data: {
          full_name: details.full_name,
          phone: details.phone || null
        }
      }
    });

    if (error) {
      throw error;
    }

    return data;
  },

  me: async () => apiRequest("/api/auth/me"),

  profile: async () => apiRequest("/api/auth/me"),

  logout: async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
      throw error;
    }
  }
};

export const hospitalApi = {
  memberships: () => apiRequest("/api/hospitals/my-memberships")
};
