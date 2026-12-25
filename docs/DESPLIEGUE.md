# Despliegue a costo cero

Usa los planes gratis de Neon (base de datos) y Cloudflare (sitio, API y fotos). Ninguno pide tarjeta. Si se llega a un límite el servicio se detiene; no cobra.

## La primera vez

1. Abre una cuenta en [Neon](https://neon.com), crea un proyecto en la región del este de Estados Unidos y copia la dirección que aparece en **Connect**. Empieza con `postgresql://`.
2. Abre una cuenta en [Cloudflare](https://dash.cloudflare.com/sign-up) y confirma el correo.
3. En esta carpeta corre:

```
npm install
npm run desplegar
```

El programa pide la dirección de Neon, pregunta si cargas el predio inventado y abre el navegador para que autorices a Cloudflare. Si es tu primera publicación, Cloudflare también pide elegir el nombre de tu subdominio `workers.dev`. Al final muestra la dirección del sitio.

Cloudflare agrega el `id` del almacén de fotos a `wrangler.jsonc`. No es un secreto: guárdalo en el repositorio.

El archivo `.env` sí tiene claves. No se sube (`.gitignore` ya lo excluye) ni se comparte.

## Publicar un cambio

- Si cambiaste pantallas o servidor: `npm run desplegar`.
- Si solo cambiaste algo en `base/`: `npm run migrar`. `desplegar` también lo hace.

## Revisión después de publicar

- [ ] El catálogo abre en un celular.
- [ ] En `/panel` se puede entrar como visita, y al guardar algo avisa que no se puede.
- [ ] Al mandar el enlace de un carro con foto por WhatsApp se ven la foto y el precio.
- [ ] En Cloudflare, en las métricas del Worker, el tiempo de procesador está debajo de 10 ms.
- [ ] Al día siguiente existe la primera copia en KV: `copia/AAAA-MM-DD.json`.

## Límites de los planes gratis

| Recurso | Límite |
| --- | --- |
| Peticiones a Cloudflare | 100,000 al día |
| Procesador | 10 ms por petición |
| Cloudflare KV | 1 GB y 1,000 escrituras al día |
| Neon | 1 GB por proyecto. La base se duerme sola, y la primera pantalla después de un rato tarda un poco más |

Cada madrugada, a las 2:00, el sistema guarda una copia de la base en KV y conserva las últimas 14. No incluye claves ni fotos.
