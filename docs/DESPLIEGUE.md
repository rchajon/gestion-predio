# Despliegue a costo cero

Usa los planes gratis de Neon (base de datos) y Cloudflare (sitio, API y fotos). Ninguno pide tarjeta. Si se llega a un límite el servicio se detiene; no cobra.

## Antes de publicar

El predio tiene que dar permiso para usar sus fotos, sus precios y su nombre. Mientras lo da, se le puede enseñar la muestra con `npm run demo`, que solo abre en tu computadora.

## La primera vez

1. Abre una cuenta en [Neon](https://neon.com), crea un proyecto en la región del este de Estados Unidos y copia la dirección que aparece en **Connect**. Empieza con `postgresql://`.
2. Abre una cuenta en [Cloudflare](https://dash.cloudflare.com/sign-up) y confirma el correo.
3. En esta carpeta corre lo siguiente. En Windows usa PowerShell: en Git Bash no se pueden responder las preguntas de Cloudflare.

```
npm install
npm run desplegar
```

El programa hace esto, en orden:

1. Pide la dirección de Neon y crea las tablas. Pégala solo ahí: trae la clave de la base.
2. Pregunta si cargas los carros de muestra y si cualquiera puede entrar al panel a mirar. Los costos de la muestra son inventados, pero van junto a carros de verdad: si la vas a enseñar en público, lo prudente es responder que no a lo segundo.
3. Abre el navegador para que autorices a Cloudflare. Tienes 2 minutos; si no alcanzan, vuelve a intentarlo.
4. Publica, sube las fotos de muestra y enseña la dirección del sitio.

La primera vez, Cloudflare pregunta en inglés por el nombre de tu cuenta en internet:

| Pregunta | Respuesta |
| --- | --- |
| Would you like to register a workers.dev subdomain now? | Enter |
| What would you like your workers.dev subdomain to be? | Una palabra sin espacios. Va en la dirección que ve el público: `vegas-company.ESA-PALABRA.workers.dev` |
| Ok to proceed? | Enter |

Mientras los datos sean de muestra, el sitio le pide a Google que no lo enseñe.

La primera publicación agrega el `id` del almacén de fotos a `wrangler.jsonc`. No es un secreto: guárdalo en el repositorio.

El archivo `.env` sí tiene claves. No se sube (`.gitignore` ya lo excluye) ni se comparte.

## Entrar al panel

El panel está en `/panel`. Las claves del README no sirven ahí, porque cualquiera las puede leer en GitHub: al publicar se creó una al azar para `dueno@ejemplo.com` y quedó en `.env`, en `CLAVE_MUESTRA`. Para poner la tuya:

```
npm run dueno
```

El programa enseña las cuentas que hay, pide la clave nueva y la borra de la pantalla. Sirve también si alguien falló ocho veces: puede entrar de una vez, sin esperar los 15 minutos.

## De la muestra al trabajo de verdad

Con la muestra cargada, los botones de WhatsApp no le escriben al predio y el pie del catálogo dice «Sitio de muestra». En Ajustes hay un «Número de prueba» para recibir esos mensajes; quien abra la página lo puede ver. Para empezar de verdad:

1. Usa una base vacía: un proyecto nuevo en Neon, y su dirección en `.env`.
2. Corre `npm run desplegar` y responde `n` cuando pregunte por la muestra.
3. Corre `npm run dueno` para crear la cuenta del dueño.
4. Entra a `/panel` y, en Ajustes, escribe los datos del predio (teléfonos, horario, dirección, redes) y trae su lista de Excel. Después sube las fotos.

## Publicar un cambio

- Si cambiaste pantallas o servidor: `npm run desplegar`.
- Si solo cambiaste algo en `base/`: `npm run migrar`. `desplegar` también lo hace.

## Revisión después de publicar

- [ ] El catálogo abre en un celular, con datos móviles.
- [ ] Al mandar el enlace de un carro por WhatsApp se ven la foto y el precio.
- [ ] Los botones de WhatsApp le escriben al número del predio, y el horario se ve arriba.
- [ ] La primera foto de un carro pasa a anochecer desde un celular del predio.
- [ ] Al registrar una venta, el carro pierde el color en el catálogo.
- [ ] Un vendedor no ve costos ni ganancia.
- [ ] En Cloudflare, en las métricas del Worker, el tiempo de procesador está debajo de 10 ms.
- [ ] Al día siguiente existe la primera copia en KV: `copia/AAAA-MM-DD.json`.

## Límites de los planes gratis

| Recurso | Límite |
| --- | --- |
| Peticiones a Cloudflare | 100,000 al día |
| Procesador | 10 ms por petición |
| Cloudflare KV | 1 GB y 1,000 escrituras al día |
| Avisos en vivo (Durable Objects) | 100,000 conexiones y avisos al día. Si se acaban, el catálogo se sigue viendo, pero hay que recargar para enterarse de un cambio |
| Neon | 1 GB por proyecto. La base se duerme sola, y la primera pantalla después de un rato tarda un poco más |

Una foto con su versión de anochecer pesa cerca de 0.3 MB; una vuelta, de 3 a 5 MB. En 800 MB caben unos 200 carros a la vez con 10 fotos cada uno.

Cada madrugada, a las 2:00, el sistema guarda una copia de la base en KV y conserva las últimas 14. No incluye claves ni fotos.

El almacén de 1 GB es por cuenta de Cloudflare, no por predio. Cuando las fotos pasan de `MB_FOTOS` (800, en `wrangler.jsonc`), esa misma tarea quita las vueltas y las fotos de carros vendidos hace más de un mes y deja la portada. Si publicas varios predios en una cuenta, reparte ese número entre ellos.
