# Luka

Presupuesto personal, en pareja y de la casa. Luka muestra cuánto te queda del mes, reparte los gastos compartidos según lo que gana cada persona, lee la cartola del banco y recomienda dónde ahorrar.

## Versiones

| Versión | Contenido |
|---|---|
| v0.1 | Prototipo del MVP |
| v0.2 | Espacios a elección, importación de cartolas, nuevo diseño |
| v0.3 | Recomendaciones, comparador de supermercados y retos |
| **v0.4** | **Primera versión de la aplicación web (esta rama)** |
| v0.5 | Cuentas y sincronización con Supabase (siguiente) |

Cada versión se desarrolla en su propia rama: `luka-v0.4`, `luka-v0.5`, etc.

## Qué hace la v0.4

- **Bienvenida:** eliges tus espacios (personal, pareja, casa o varios) y cargas los nombres y sueldos. También se puede probar con datos de ejemplo.
- **Inicio:** cuánto queda del mes, plan del sobrante, quién le debe a quién y próximos pagos.
- **Gastos:** registro en dos toques, gastos fijos con pago mensual, navegación por meses.
- **Importar cartola:** Excel (.xlsx) o CSV. Detecta las columnas, deja fuera sueldos y transferencias recibidas y clasifica comercios chilenos conocidos. El archivo se lee en el navegador.
- **Plan:** sueldos, plantillas 20/20/60 y 50/30/20, o porcentajes propios, con el detalle por persona.
- **Ahorra:** recomendaciones del mes, comparador de supermercados, retos (semana sin delivery, redondeo a la luca) y metas.

Los datos se guardan en el navegador. Los precios del comparador son referenciales de ejemplo hasta definir una fuente de precios reales.

## Desarrollo

```bash
npm install
npm run dev        # http://localhost:3000
npm test           # pruebas de la lógica (vitest)
npm run lint
npm run typecheck
npm run build
```

Estructura:

- `app/`: páginas de Next.js, estilos y manifiesto para instalarla en el celular.
- `src/domain/`: lógica pura (cálculos, cartolas, comparador, recomendaciones) con sus pruebas.
- `src/state/`: estado de la app y guardado local.
- `src/components/`: pantallas y componentes.
- `supabase/migrations/`: esquema de la base de datos para la v0.5.
- `mvp/prototipo.html`: prototipo navegable del MVP.

## Publicar en Vercel

Importa el repositorio en Vercel (se detecta Next.js automáticamente) y elige la rama a publicar.
