'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from './Sidebar';
import { useAuthStore } from '../../store';
import { useSocket } from '../../hooks/useSocket';
import { Providers } from '../../lib/providers';

function Shell({ children }) {
  const { isAuthenticated } = useAuthStore();
  const router = useRouter();
  useSocket(); // initialise global WS connection

  useEffect(() => {
    if (!isAuthenticated) router.replace('/login');
  }, [isAuthenticated, router]);

  if (!isAuthenticated) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-gray-50">
      <Sidebar />
      <main className="flex-1 flex flex-col overflow-hidden">
        {children}
      </main>
    </div>
  );
}

export function AppShell({ children }) {
  return (
    <Providers>
      <Shell>{children}</Shell>
    </Providers>
  );
}
