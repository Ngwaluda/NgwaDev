'use client';
import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAppStore } from '../store';

let socketInstance = null;

export function useSocket() {
  const updateLiveMetrics = useAppStore((s) => s.updateLiveMetrics);
  const addAlert = useAppStore((s) => s.addAlert);
  const resolveAlert = useAppStore((s) => s.resolveAlert);
  const addNotification = useAppStore((s) => s.addNotification);
  const initialised = useRef(false);

  useEffect(() => {
    if (initialised.current) return;
    initialised.current = true;

    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:4000';
    socketInstance = io(wsUrl, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionDelay: 2000,
      reconnectionAttempts: 10,
    });

    socketInstance.on('connect', () => {
      socketInstance.emit('subscribe:service', { serviceId: 'all' });
    });

    // Live metric ticks → update store
    socketInstance.on('metrics:summary', ({ services }) => {
      services.forEach(({ serviceId, metrics }) => {
        updateLiveMetrics(serviceId, metrics);
      });
    });

    socketInstance.on('metrics:tick', ({ serviceId, metrics }) => {
      updateLiveMetrics(serviceId, metrics);
    });

    // Alert events
    socketInstance.on('alert:fired', (alert) => {
      addAlert(alert);
      addNotification({
        title: `Alert: ${alert.ruleName}`,
        body: `${alert.serviceName} — ${alert.metricType} is ${alert.value}`,
        type: 'alert',
        severity: alert.severity,
      });
    });

    socketInstance.on('alert:resolved', ({ alertId }) => {
      resolveAlert(alertId);
    });

    // Deployment updates
    socketInstance.on('deployment:update', (deployment) => {
      addNotification({
        title: `Deployment ${deployment.status}`,
        body: `${deployment.serviceName} ${deployment.version}`,
        type: 'deployment',
      });
    });

    return () => {
      socketInstance?.disconnect();
      socketInstance = null;
      initialised.current = false;
    };
  }, []);

  return socketInstance;
}

export function subscribeToService(serviceId) {
  socketInstance?.emit('subscribe:service', { serviceId });
}
