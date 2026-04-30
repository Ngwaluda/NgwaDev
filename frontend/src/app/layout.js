import './globals.css';
import { AppQueryClientProvider } from '../QueryClientProvider';

export const metadata = {
  title: { default: 'Denison', template: '%s | Denison' },
  description: 'AI-Powered Observability & Deployment Platform',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AppQueryClientProvider>
          {children}
        </AppQueryClientProvider>
      </body>
    </html>
  );
}
