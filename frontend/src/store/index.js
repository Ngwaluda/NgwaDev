import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import api from '../services/api';

// ─── Auth Store ───────────────────────────────────────────────────────────────
export const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      isAuthenticated: false,

      login: async (email, password) => {
        const { data } = await api.post('/auth/login', { email, password });
        if (typeof window !== 'undefined') {
          sessionStorage.setItem('accessToken', data.accessToken);
        }
        set({ user: data.user, isAuthenticated: true });
        return data.user;
      },

      logout: async () => {
        try { await api.delete('/auth/logout'); } catch {}
        if (typeof window !== 'undefined') sessionStorage.removeItem('accessToken');
        set({ user: null, isAuthenticated: false });
      },

      setUser: (user) => set({ user, isAuthenticated: !!user }),
    }),
    {
      name: 'denison-auth',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? sessionStorage : { getItem: () => null, setItem: () => {}, removeItem: () => {} }
      ),
      partialize: (state) => ({ user: state.user, isAuthenticated: state.isAuthenticated }),
    },
  ),
);

// ─── App UI Store ─────────────────────────────────────────────────────────────
export const useAppStore = create((set) => ({
  environment: 'prod',
  sidebarOpen: true,
  activeAlerts: [],
  liveMetrics: {},   // { [serviceId]: { cpu_usage, memory_usage, ... } }
  notifications: [],

  setEnvironment: (env) => set({ environment: env }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),

  addAlert: (alert) =>
    set((s) => ({ activeAlerts: [alert, ...s.activeAlerts.slice(0, 49)] })),
  resolveAlert: (alertId) =>
    set((s) => ({ activeAlerts: s.activeAlerts.filter((a) => a.id !== alertId) })),

  updateLiveMetrics: (serviceId, metrics) =>
    set((s) => ({ liveMetrics: { ...s.liveMetrics, [serviceId]: metrics } })),

  addNotification: (n) =>
    set((s) => ({ notifications: [{ ...n, id: Date.now(), read: false }, ...s.notifications.slice(0, 19)] })),
  markNotificationsRead: () =>
    set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
}));
