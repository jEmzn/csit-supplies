"use client";

import { FEEDBACK_TEXT } from "@/constants/feedback";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/api/endpoints";
import { clearToken, getToken, setToken, setUnauthorizedHandler } from "@/api/client";
import type { UpdateProfileRequest, User } from "@/api/types";
import { DRAFT_STORAGE_KEY } from "./DraftProvider";

export type AuthStatus = "loading" | "authed" | "anon";

export interface AuthContextValue {
  user: User | null;
  status: AuthStatus;
  login: (email: string, password: string) => Promise<User>;
  updateProfile: (body: UpdateProfileRequest) => Promise<User>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const reset = useCallback(() => {
    clearToken();
    try {
      sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      /* ignore */
    }
    queryClient.clear();
    setUser(null);
    setStatus("anon");
  }, [queryClient]);

  // Central 401 handling: API client clears the token, then calls this.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      reset();
      router.replace("/login");
    });
    return () => setUnauthorizedHandler(null);
  }, [reset, router]);

  // On page open / refresh: validate the stored token with GET /auth/me.
  useEffect(() => {
    let cancelled = false;
    async function init() {
      if (!getToken()) {
        setStatus("anon");
        return;
      }
      try {
        const u = await api.me();
        if (cancelled) return;
        setUser(u);
        setStatus("authed");
      } catch {
        if (cancelled) return;
        setUser(null);
        setStatus("anon");
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await api.login(email, password);
    setToken(res.token);
    setUser(res.user);
    setStatus("authed");
    return res.user;
  }, []);

  const logout = useCallback(() => {
    reset();
    router.replace("/login");
  }, [reset, router]);

  const updateProfile = useCallback(async (body: UpdateProfileRequest) => {
    const token = getToken();
    const updatedUser = await api.updateProfile(body);
    if (token === getToken()) {
      setUser((current) => current?.id === updatedUser.id ? updatedUser : current);
      void queryClient.invalidateQueries({ queryKey: ["requisitions"] });
      void queryClient.invalidateQueries({ queryKey: ["purchase-requests"] });
    }
    return updatedUser;
  }, [queryClient]);

  const value = useMemo(() => ({ user, status, login, updateProfile, logout }), [user, status, login, updateProfile, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error(FEEDBACK_TEXT.missingAuthProvider);
  return ctx;
}
