# Gestión de predio

Catálogo público y panel de administración para Vegas Company, un predio de vehículos usados en San Miguel Petapa, Guatemala. El catálogo se comparte por WhatsApp y TikTok; en el panel el dueño lleva inventario, gastos, ventas, clientes y ganancia por carro.

**En línea:** https://vegas-company.vegascompany.workers.dev

## Qué hace

**Catálogo**

- Arranca con el dinero de quien compra: mueve el precio y se encienden los carros para los que le alcanza.
- Busca mientras se escribe y filtra por tipo, caja, combustible, año y precio.
- Dice cómo está cada parte del carro, con sus detalles, antes de que alguien haga el viaje.
- Arma el mensaje de WhatsApp con el carro, su código y cómo lo quiere pagar: efectivo, cuotas, su carro, su moto u oro.
- Enseña la foto y el precio del carro cuando alguien manda su enlace.
- Se pone al día solo: si un carro se vende mientras alguien lo está viendo, pierde el color sin recargar la página.

**Panel**

- Lleva cada carro desde que entra hasta que se vende, con todo lo que se le gastó y lo que dejó. Si pasa por el taller sale del catálogo y conserva su precio.
- Dice cuánto le ha comprado y vendido al predio cada cliente.
- Distingue los carros propios de los que están en consignación: lo acordado con el dueño no cuenta como dinero del predio hasta que el carro se vende.
- Corrige o anula ventas y gastos sin borrar nada: queda el motivo, quién lo hizo y cuándo.
- Separa al dueño del vendedor. A un vendedor no se le envían costos ni ganancia.
- Trae los carros y clientes que el predio ya tenía en Excel. Lee el .xlsx sin librerías y dice qué fila corregir.
- Valida DPI, NIT y VIN con su dígito verificador o sus reglas, y acepta empresas y extranjeros.
- Cierra la sesión al cerrar la página o el navegador.

## Cómo se conectan

El catálogo no tiene datos propios. Cada cambio en el panel publica una copia nueva, y las páginas que ya estaban abiertas la reciben en ese momento:

| En el panel | En el catálogo |
| --- | --- |
| Poner a la venta | Aparece el carro |
| Pasar a preparación o a reparación | Deja de verse. Al volver a la venta trae el precio que tenía |
| Cambiar precio | Cambia el precio, también en la vista previa de WhatsApp |
| Registrar venta | Pierde el color, dice «Vendido» y pasa al final. A los 10 días desaparece |
| Anular venta | Vuelve a color |
| Editar la ficha o cómo se enseña | Cambian las especificaciones, los accesorios, los detalles, el texto y el video |
| Subir la primera foto | Se pasa a anochecer sola y queda de portada |
| Crear la vuelta desde un video | El carro gira a pantalla completa al bajar por la página |
| Ajustes | Cambian teléfonos, horario, dirección, redes y a quién le escriben los botones |

## Las fotos de anochecer y la vuelta

Las hace el navegador de quien sube la foto, sin servicios de pago. Un modelo encuentra el carro, y el resto es arreglo de luz: oscurece el fondo, cambia el cielo y le deja el brillo al carro.

- Una foto tarda de 2 a 4 segundos. La original se guarda siempre: «Volver a la original» la regresa.
- La vuelta sale de un video de 8 a 20 segundos caminando alrededor del carro. Tarda unos minutos y la pestaña tiene que quedar abierta.
- El carro completo en la foto y nadie enfrente: el sistema no borra personas ni tapa placas.

El código está en `src/panel/noche/`. El modelo (4.6 MB) solo se descarga en el panel, la primera vez que se usa; quien abre el catálogo nunca lo baja.

## Tecnologías

| Parte | Con qué |
| --- | --- |
| Catálogo | TypeScript y CSS, sin librerías |
| Panel | React 19, TypeScript, TanStack Router y Query, Tailwind CSS, ECharts, ONNX Runtime |
| Servidor | Cloudflare Workers, y un Durable Object con WebSockets para avisar los cambios |
| Datos | PostgreSQL (Neon) con las reglas en PL/pgSQL; fotos y catálogo publicado en Cloudflare KV |
| Pruebas | Vitest contra PostgreSQL (PGlite), sin simular la base, en cada push |

```mermaid
flowchart LR
  P[Público] --> W[Worker]
  E[Dueño y vendedores] --> W
  W -.->|avisa los cambios| P
  W -.->|avisa los cambios| E
  W -->|catálogo publicado, fotos y vueltas| K[(Cloudflare KV)]
  W -->|solo funciones| D[(PostgreSQL)]
```

## Correrlo en tu computadora

Necesitas Node 22.18 o más nuevo. No hace falta instalar PostgreSQL ni abrir cuentas.

```
npm install
npm run demo
```

Abre http://localhost:8787 para el catálogo y http://localhost:8787/panel para el panel.

| Cuenta | Correo | Clave |
| --- | --- | --- |
| Dueño | `dueno@ejemplo.com` | `ejemplo2027` |
| Vendedora | `andrea@ejemplo.com` | `ejemplo2027` |

Estas claves solo sirven en tu computadora. El panel del sitio en línea no es público.

Los carros, sus fotos y sus precios son los que el predio publicó en su TikTok hasta el 25 de diciembre de 2026. **Los costos, las ventas y los clientes son inventados**, y los botones de WhatsApp escriben a un número de prueba (`whatsappPrueba`, en `scripts/vegas.ts`). Todo queda en la carpeta `.datos`; bórrala para empezar de nuevo.

## Comandos

| Comando | Para qué |
| --- | --- |
| `npm run demo` | El sistema completo en tu computadora |
| `npm run dev` | Ver los cambios al instante, con `npm run demo` abierto en otra terminal |
| `npm run verificar` | Tipos, compilación, estilo y pruebas |
| `npm run desplegar` | Publicar en Cloudflare y Neon ([guía](docs/DESPLIEGUE.md)) |
| `npm run migrar` | Aplicar en la base publicada los cambios de `base/` |
| `npm run dueno` | Ponerle una clave nueva a una cuenta del panel, o crear la del dueño |
| `npm run fotos https://…` | Volver a subir las fotos de muestra, si la subida se cortó |
| `npm run importar carros.xlsx` | Lo mismo que «Traer tu lista de Excel» en Ajustes, desde la terminal |
| `npm run suelta` | Una copia del catálogo que se abre sin servidor. No se conecta con el panel |
| `npm run respaldar` / `restaurar` | Bajar una copia de la base o cargarla en una nueva |

## Estructura

```
base/          tablas, reglas (funciones.sql) y permisos
servidor/      API, fotos, avisos en vivo y vista previa para WhatsApp
src/catalogo/  catálogo público
src/panel/     panel de administración
src/letra/     la letra del catálogo y del panel
datos/         fotos y vuelta de la muestra
scripts/       demostración local, despliegue, importación y copias
pruebas/       reglas del negocio, validaciones, catálogo e importación
```

## Decisiones

**Las reglas viven en la base.** El servidor entra con un usuario que no puede leer ni escribir tablas; solo ejecuta funciones. Una pantalla con errores o un vendedor curioso no pueden saltarse una regla.

**Un carro se vende una sola vez.** Lo garantiza un índice único parcial sobre las ventas vigentes, no una consulta previa: dos personas pueden presionar «Registrar venta» en el mismo segundo.

**El público nunca llega a la base.** Cada cambio publica una copia del catálogo en KV, y el servidor la pone adentro de la página. La base se puede dormir y el catálogo sigue abierto.

**Las páginas abiertas se enteran solas.** Cada una deja una conexión con un Durable Object, que Cloudflare duerme entre un aviso y otro sin cortarla. Preguntar cada pocos segundos gastaría el plan gratis justo el día que llega más gente. Si la red no deja conectarse así, la página pregunta de la forma normal.

**Cerrar la página cierra la sesión.** Borrar la cookie al cerrar no alcanza: con «Continuar donde lo dejaste» el navegador la revive junto con las pestañas. El panel distingue recargar de volver a abrir porque, al recargar, la página anterior se va cuando la nueva ya empezó a cargar.

**La clave se verifica en PostgreSQL.** El plan gratis de Workers permite 10 ms de procesador por petición y calcular una huella segura toma más que eso, así que lo hace la base con `pgcrypto`.

**La vuelta es un solo archivo.** Trae los cuadros en un orden que sirve desde el principio: primero uno de cada 16, después uno de cada 8, y así. Con internet lento el carro ya gira, solo que con menos cuadros.

**Lo que no se ha revisado se dice.** Un carro sin revisar no sale en «A toda prueba», y su ficha dice «Pregunta al escribirnos».

**La placa y el VIN no salen en el catálogo.** Con ellos alguien puede falsificar los papeles de un carro. El predio los puede enseñar desde Ajustes, y los de un carro vendido no salen nunca.

**El formulario de contacto escribe por WhatsApp.** No guarda nada: no hay una bandeja que alguien tenga que revisar ni datos de clientes que cuidar.

**Las fechas son de Guatemala.** Un mes empieza a medianoche de aquí, no a medianoche UTC.

## Autor

Brandon Chajón · [github.com/rchajon](https://github.com/rchajon)

El código se publica como muestra de trabajo. Todos los derechos reservados. Las fotos y el nombre son de Vegas Company; las licencias de lo demás están en [docs/LICENCIAS.md](docs/LICENCIAS.md).
