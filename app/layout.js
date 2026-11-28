import './globals.css';
import Nav from './Nav';
export const metadata = {
  title: 'My Library', description: 'A cozy shelf for the books you finish', robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: 'My Library', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};
export const viewport = { themeColor: '#5a3219', viewportFit: 'cover' };
export default function RootLayout({ children }) {
  return (<html lang="en"><body><Nav />{children}</body></html>);
}
