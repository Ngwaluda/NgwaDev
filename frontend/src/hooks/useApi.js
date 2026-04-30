'use client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';

// ─── Services ─────────────────────────────────────────────────────────────────
export const useServices = (environment) =>
  useQuery({
    queryKey: ['services', environment],
    queryFn: () => api.get('/services', { params: { environment } }).then(r => r.data.data),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

export const useService = (id) =>
  useQuery({
    queryKey: ['service', id],
    queryFn: () => api.get(`/services/${id}`).then(r => r.data.data),
    enabled: !!id,
  });

export const useServiceMetrics = (serviceId, metricType, limit = 120) =>
  useQuery({
    queryKey: ['metrics', serviceId, metricType, limit],
    queryFn: () => api.get(`/services/${serviceId}/metrics`, { params: { metricType, limit } }).then(r => r.data.data),
    enabled: !!serviceId,
    staleTime: 15_000,
    refetchInterval: 15_000,
  });

// ─── Deployments ──────────────────────────────────────────────────────────────
export const useDeployments = (filters = {}) =>
  useQuery({
    queryKey: ['deployments', filters],
    queryFn: () => api.get('/deployments', { params: filters }).then(r => r.data.data),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

export const useDeployment = (id) =>
  useQuery({
    queryKey: ['deployment', id],
    queryFn: () => api.get(`/deployments/${id}`).then(r => r.data.data),
    enabled: !!id,
  });

export const useRollback = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (deploymentId) => api.post(`/deployments/${deploymentId}/rollback`).then(r => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['deployments'] }),
  });
};

// ─── Logs ─────────────────────────────────────────────────────────────────────
export const useLogs = (filters = {}) =>
  useQuery({
    queryKey: ['logs', filters],
    queryFn: () => api.get('/logs', { params: filters }).then(r => r.data.data),
    staleTime: 10_000,
    refetchInterval: 15_000,
    enabled: !!(filters.serviceId || filters.deploymentId),
  });

// ─── Alerts ───────────────────────────────────────────────────────────────────
export const useAlertEvents = (status = 'firing') =>
  useQuery({
    queryKey: ['alerts', 'events', status],
    queryFn: () => api.get('/alerts/events', { params: { status } }).then(r => r.data.data),
    staleTime: 15_000,
    refetchInterval: 30_000,
  });

export const useAlertRules = (serviceId) =>
  useQuery({
    queryKey: ['alerts', 'rules', serviceId],
    queryFn: () => api.get('/alerts/rules', { params: { serviceId } }).then(r => r.data.data),
    staleTime: 60_000,
  });

export const useCreateAlertRule = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data) => api.post('/alerts/rules', data).then(r => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts', 'rules'] }),
  });
};

export const useAcknowledgeAlert = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (eventId) => api.post(`/alerts/events/${eventId}/acknowledge`).then(r => r.data.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['alerts'] }),
  });
};

// ─── Analysis ─────────────────────────────────────────────────────────────────
export const useAnalysis = (deploymentId) =>
  useQuery({
    queryKey: ['analysis', deploymentId],
    queryFn: () => api.get(`/analysis/${deploymentId}`).then(r => r.data.data),
    enabled: !!deploymentId,
    retry: false,
  });

export const useRequestAnalysis = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (deploymentId) => api.post('/analysis/request', { deploymentId }).then(r => r.data.data),
    onSuccess: (_, deploymentId) => qc.invalidateQueries({ queryKey: ['analysis', deploymentId] }),
  });
};

// ─── Users ────────────────────────────────────────────────────────────────────
export const useUsers = () =>
  useQuery({
    queryKey: ['users'],
    queryFn: () => api.get('/users').then(r => r.data.data),
    staleTime: 60_000,
  });

export const useCurrentUser = () =>
  useQuery({
    queryKey: ['users', 'me'],
    queryFn: () => api.get('/users/me').then(r => r.data.data),
  });
