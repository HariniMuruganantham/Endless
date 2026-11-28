export default function manifest() {
  return {
    name: 'My Library', short_name: 'Library', description: 'Your reading list and cozy bookshelf',
    start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#080b0a', theme_color: '#5a3219',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'To be read', url: '/' }, { name: 'Bookshelf', url: '/shelf' }],
  };
}
