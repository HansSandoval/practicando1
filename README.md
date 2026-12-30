# Luka

Presupuesto personal, en pareja y de la casa. Luka muestra cuánto te queda del mes, reparte los gastos compartidos según lo que gana cada persona, lee la cartola del banco y recomienda dónde ahorrar.

## Versiones

| Versión | Contenido |
|---|---|
| v0.1 | Prototipo del MVP |
| v0.2 | Espacios a elección, importación de cartolas, nuevo diseño |
| v0.3 | Recomendaciones, comparador de supermercados y retos |
| v0.4 | Primera versión de la aplicación web |
| **v0.5** | **Cuentas, sincronización en tiempo real e invitaciones (Supabase)** |

Cada versión se desarrolla en su propia rama (`luka-v0.4`, `luka-v0.5`, …) y `main` tiene la última versión publicada.

## Novedades de la v0.5

- **Cuenta con correo y contraseña.** Con cuenta, los datos se guardan en Supabase y se sincronizan entre dispositivos y personas en tiempo real.
- **Invitaciones.** En Plan, junto a cada persona del espacio, "Invitar" crea un enlace (copiar o WhatsApp). Quien lo abre crea su cuenta y entra al mismo espacio.
- **Sin cuenta sigue funcionando** (datos en el navegador y modo de ejemplo). Si después creas una cuenta, lo ingresado se sube automáticamente.
- Seguridad en la base de datos: cada persona solo ve y edita los espacios a los que pertenece.

## Configurar Supabase (una vez)

1. En el panel de Supabase, abre **SQL Editor**, pega el contenido de `supabase/instalar.sql` y ejecútalo. Se puede correr más de una vez: borra lo que exista de Luka y lo crea de nuevo.
2. En **Authentication → URL Configuration**, pon la dirección de la app publicada en **Site URL** y agrégala en **Redirect URLs**. Así el enlace del correo de confirmación vuelve a la app.

La URL del proyecto y la clave publicable están en `src/sync/cloud.ts` (son públicas por diseño) y se pueden cambiar con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Qué hace la app

- **Bienvenida:** eliges tus espacios (personal, pareja, casa o varios) y cargas los nombres y sueldos. También se puede probar con datos de ejemplo.
- **Inicio:** cuánto queda del mes, plan del sobrante, quién le debe a quién y próximos pagos.
- **Gastos:** registro en dos toques, gastos fijos con pago mensual, navegación por meses.
- **Importar cartola:** Excel (.xlsx) o CSV. Detecta las columnas, deja fuera sueldos y transferencias recibidas y clasifica comercios chilenos conocidos. El archivo se lee en el navegador.
- **Plan:** sueldos, plantillas 20/20/60 y 50/30/20, o porcentajes propios, con el detalle por persona.
- **Ahorra:** recomendaciones del mes, comparador de supermercados, retos (semana sin delivery, redondeo a la luca) y metas.

Los precios del comparador son referenciales de ejemplo hasta definir una fuente de precios reales.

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
- `src/state/`: estado de la app (local o en la nube).
- `src/sync/`: sincronización con Supabase (traducción de cambios a tablas, lectura y tiempo real) con sus pruebas.
- `src/components/`: pantallas y componentes.
- `supabase/migrations/`: esquema de la base de datos y reglas de acceso.
- `mvp/prototipo.html`: prototipo navegable del MVP.

## Publicar en Vercel

Importa el repositorio en Vercel (se detecta Next.js automáticamente). Vercel publica la rama `main`.
