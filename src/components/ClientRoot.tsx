'use client';

import dynamic from 'next/dynamic';

// La sesión y los datos viven en el navegador, así que la app se renderiza solo del lado del cliente.
const App = dynamic(() => import('./AuthGate'), {
  ssr: false,
  loading: () => <div className="empty" style={{ paddingTop: 80 }}>Cargando…</div>,
});

export default function ClientRoot() {
  return <App />;
}
