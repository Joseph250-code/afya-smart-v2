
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
    "Content-Type": "application/json",
    ...options.headers
  };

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
      result.message || result.error || "Request failed."
    );
  }

  return result;
}

export const authApi = {
  profile: () => apiRequest("/api/auth/me")
};

export const hospitalApi = {
  memberships: () => apiRequest("/api/hospitals/my-memberships")
};
