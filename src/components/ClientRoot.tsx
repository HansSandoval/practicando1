'use client';

import dynamic from 'next/dynamic';

// La app guarda los datos en el navegador, así que se renderiza solo del lado del cliente.
const App = dynamic(
  async () => {
    const [{ StoreProvider }, { default: LukaApp }] = await Promise.all([import('@/state/store'), import('./LukaApp')]);
    return function Root() {
      return (
        <StoreProvider>
          <LukaApp />
        </StoreProvider>
      );
    };
  },
  { ssr: false, loading: () => <div className="empty" style={{ paddingTop: 80 }}>Cargando…</div> },
);

export default function ClientRoot() {
  return <App />;
}
