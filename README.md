# Gestión de predio

Sistema web para un predio de vehículos usados en Guatemala. Tiene un **catálogo público**, que se comparte por WhatsApp, y un **panel** donde el dueño lleva inventario, gastos, ventas, clientes y ganancia por carro.

<!-- Al publicar, pon aquí la dirección:
**Demostración:** https://gestion-predio.TU-CUENTA.workers.dev (en `/panel` se entra como visita, sin cuenta)
-->

<!-- Capturas: guárdalas en docs/capturas con estos nombres y quita este comentario.
| Catálogo | Resumen | Carro |
| --- | --- | --- |
| ![Catálogo](docs/capturas/catalogo.png) | ![Resumen](docs/capturas/resumen.png) | ![Detalle de un carro](docs/capturas/carro.png) |
-->

## Qué hace

- Lleva cada carro desde que entra hasta que se vende, con todo lo que se le gastó y lo que dejó.
- Distingue los carros propios de los que están en consignación: lo acordado con el dueño no cuenta como dinero del predio hasta que el carro se vende.
- Corrige o anula ventas y gastos sin borrar nada: queda el motivo, quién lo hizo y cuándo.
- Separa al dueño del vendedor. A un vendedor no se le envían costos ni ganancia.
- Muestra resumen y reportes por período, listos para guardar en PDF.
- Publica cada carro con su enlace, así WhatsApp enseña la foto y el precio.
- Valida DPI, NIT y VIN con su dígito verificador o sus reglas, y acepta empresas y extranjeros.

## Tecnologías

| Parte | Con qué |
| --- | --- |
| Pantallas | React 19, TypeScript, Vite, TanStack Router y Query, Tailwind CSS, ECharts |
| Servidor | Cloudflare Workers |
| Datos | PostgreSQL (Neon) con las reglas en PL/pgSQL; fotos y catálogo publicado en Cloudflare KV |
| Pruebas | Vitest contra PostgreSQL (PGlite), sin simular la base, en cada push |

```mermaid
flowchart LR
  P[Público] --> W[Worker]
  E[Dueño y vendedores] --> W
  W -->|catálogo publicado y fotos| K[(Cloudflare KV)]
  W -->|solo funciones| D[(PostgreSQL)]
```

## Decisiones

**Las reglas viven en la base.** El servidor entra con un usuario que no puede leer ni escribir tablas; solo ejecuta funciones. Una pantalla con errores o un vendedor curioso no pueden saltarse una regla.

**Un carro se vende una sola vez.** Lo garantiza un índice único parcial sobre las ventas vigentes, no una consulta previa: dos personas pueden presionar «Registrar venta» en el mismo segundo.

**El público nunca llega a la base.** Cada cambio publica una copia del catálogo en KV. La base se puede dormir y el catálogo sigue abierto.

**La clave se verifica en PostgreSQL.** El plan gratis de Workers permite 10 ms de procesador por petición y calcular una huella segura toma más que eso, así que lo hace la base con `pgcrypto`.

**La demostración es de solo lectura.** Una visita entra con una cuenta pública y recorre todo. Su transacción se marca como de solo lectura, así que PostgreSQL rechaza cualquier cambio sin importar qué función se llame.

**Las fechas son de Guatemala.** Un mes empieza a medianoche de aquí, no a medianoche UTC.

## Correrlo en tu computadora

Necesitas Node 22.18 o más nuevo. No hace falta instalar PostgreSQL ni abrir cuentas.

```
npm install
npm run demo
```

Abre http://localhost:8787 para el catálogo y http://localhost:8787/panel para el panel. Los datos son inventados y quedan en la carpeta `.datos`.

| Cuenta local | Correo | Clave |
| --- | --- | --- |
| Dueño | `dueno@ejemplo.com` | `ejemplo2027` |
| Vendedora | `andrea@ejemplo.com` | `ejemplo2027` |

## Comandos

| Comando | Para qué |
| --- | --- |
| `npm run demo` | El sistema completo en tu computadora |
| `npm run dev` | Ver los cambios al instante, con `npm run demo` abierto en otra terminal |
| `npm run verificar` | Tipos, compilación, estilo y pruebas |
| `npm run desplegar` | Publicar en Cloudflare y Neon ([guía](docs/DESPLIEGUE.md)) |
| `npm run migrar` | Aplicar en la base publicada los cambios de `base/` |
| `npm run dueno` | Crear la cuenta del dueño o ponerle una clave nueva |
| `npm run importar carros.csv` | Cargar carros o clientes desde Excel (`plantilla-carros.csv`, `plantilla-clientes.csv`) |
| `npm run respaldar` / `restaurar` | Bajar una copia de la base o cargarla en una nueva |

## Estructura

```
base/        tablas, reglas (funciones.sql) y permisos
servidor/    API, fotos y vista previa para WhatsApp
src/panel/   panel de administración
src/catalogo/ catálogo público
scripts/     demostración local, despliegue, importación y copias
pruebas/     reglas del negocio, validaciones e importación
```

## Autor

Brandon Chajón · [github.com/rchajon](https://github.com/rchajon)

El código se publica como muestra de trabajo. Todos los derechos reservados.
