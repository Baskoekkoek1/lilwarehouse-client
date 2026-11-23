import { defineStore } from "pinia";
import { ref, computed } from "vue";
import { useInventoryStore } from "./inventory";
import { useJobsStore } from "./jobs";
import router from "../router";
import apiClient from "../api/client";
import axios from "axios";

interface User {
  id: string;
  username: string;
  scopes: string[];
}

interface JwtPayload {
  exp?: number;
  [key: string]: unknown;
}

interface RefreshResponse {
  token?: string;
}

const isTokenExpiringSoon = (
  jwtToken: string | null,
  bufferSeconds = 120,
): boolean => {
  if (!jwtToken) return true;
  try {
    const payloadBase64 = jwtToken.split(".")[1];
    if (!payloadBase64) return true;
    const decoded = JSON.parse(atob(payloadBase64)) as JwtPayload;
    if (!decoded.exp) return false;
    const expiresAtMs = decoded.exp * 1000;
    return expiresAtMs - Date.now() < bufferSeconds * 1000;
  } catch {
    return true;
  }
};

let refreshPromise: Promise<string | null> | null = null;

export const useAuthStore = defineStore("auth", () => {
  // State
  const token = ref<string | null>(localStorage.getItem("lil_token"));
  const user = ref<User | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  // Getters
  const isAuthenticated = computed(() => !!token.value);

  // Actions
  const setToken = (newToken: string) => {
    token.value = newToken;
    localStorage.setItem("lil_token", newToken);
  };

  const login = async (
    username: string,
    password: string,
  ): Promise<boolean> => {
    loading.value = true;
    error.value = null;

    try {
      const response = await apiClient.post("/login", { username, password });

      const { token: newToken, user: userData } = response.data;

      setToken(newToken);
      user.value = userData;

      return true;
    } catch (err: unknown) {
      if (axios.isAxiosError(err)) {
        error.value = err.response?.data?.message || "Login failed";
      } else if (err instanceof Error) {
        error.value = err.message;
      } else {
        error.value = "Login failed";
      }
      return false;
    } finally {
      loading.value = false;
    }
  };

  const logout = async (): Promise<void> => {
    try {
      const baseUrl = (
        import.meta.env.VITE_API_URL || "http://localhost:3000"
      ).replace(/\/+$/, "");

      await axios.post(`${baseUrl}/auth/logout`, {}, { withCredentials: true });
    } catch {
      // Ignore network/401 errors so local logout always completes
    } finally {
      const inventory = useInventoryStore();
      const jobs = useJobsStore();

      token.value = null;
      user.value = null;
      localStorage.removeItem("lil_token");

      inventory.reset();
      jobs.reset();

      const currentRoute = router.currentRoute.value;
      if (currentRoute.name !== "Login") {
        router.push({
          name: "Login",
          query:
            currentRoute.fullPath !== "/"
              ? { redirect: currentRoute.fullPath }
              : undefined,
        });
      }
    }
  };

  const fetchUserProfile = async (): Promise<void> => {
    if (!token.value) return;

    loading.value = true;
    try {
      const response = await apiClient.get("/me");
      user.value = response.data.user;
    } catch (err: unknown) {
      console.error("Failed to fetch user profile:", err);
      logout();
    } finally {
      loading.value = false;
    }
  };

  const refreshToken = async (): Promise<string | null> => {
    if (refreshPromise) {
      return refreshPromise;
    }

    refreshPromise = (async () => {
      try {
        const { data } = await axios.post<RefreshResponse>(
          `${import.meta.env.VITE_API_URL || "http://localhost:3000"}/auth/refresh`,
          {},
          { withCredentials: true },
        );
        if (data?.token) {
          setToken(data.token);
          return data.token;
        }
        logout();
        return null;
      } catch (err: unknown) {
        logout();
        return null;
      } finally {
        refreshPromise = null;
      }
    })();

    return refreshPromise;
  };

  const checkAndRefreshTokenIfNeeded = async (): Promise<void> => {
    if (isTokenExpiringSoon(token.value)) {
      await refreshToken();
    }
  };

  const initAuth = async (): Promise<boolean> => {
    if (!token.value) return false;

    await checkAndRefreshTokenIfNeeded();

    if (token.value) {
      await fetchUserProfile();
      return !!user.value;
    }

    return false;
  };

  return {
    token,
    user,
    loading,
    error,
    isAuthenticated,
    login,
    logout,
    setToken,
    fetchUserProfile,
    refreshToken,
    checkAndRefreshTokenIfNeeded,
    initAuth,
  };
});
