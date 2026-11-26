import { create } from "zustand";
import type { Role } from "@parcelshield/shared";

export interface WorkspaceSummary {
  tenantId: string;
  name: string;
  slug: string;
  role: Role;
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isTotpEnabled: boolean;
}

interface AuthState {
  accessToken: string | null;
  user: AuthUser | null;
  workspaces: WorkspaceSummary[];
  activeTenantId: string | null;
  darkMode: boolean;
  setSession: (payload: {
    accessToken: string;
    user: AuthUser;
    workspaces: WorkspaceSummary[];
  }) => void;
  setAccessToken: (token: string) => void;
  setActiveTenant: (tenantId: string) => void;
  toggleDarkMode: () => void;
  clearSession: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  user: null,
  workspaces: [],
  activeTenantId: null,
  darkMode: false,
  setSession: ({ accessToken, user, workspaces }) =>
    set({
      accessToken,
      user,
      workspaces,
      activeTenantId: workspaces[0]?.tenantId ?? null,
    }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setActiveTenant: (activeTenantId) => set({ activeTenantId }),
  toggleDarkMode: () =>
    set((state) => {
      const next = !state.darkMode;
      if (typeof document !== "undefined") {
        document.documentElement.classList.toggle("dark", next);
      }
      return { darkMode: next };
    }),
  clearSession: () =>
    set({ accessToken: null, user: null, workspaces: [], activeTenantId: null }),
}));
