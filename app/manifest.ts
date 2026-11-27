import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Luka',
    short_name: 'Luka',
    description: 'Presupuesto personal, en pareja y de la casa.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f3f5fa',
    theme_color: '#1e40af',
    lang: 'es-CL',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
