import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

const raiz = import.meta.dirname

/** Con `npm run dev`, cualquier dirección de /panel o /carro abre su página (en Cloudflare lo hace el servidor). */
const paginas: Plugin = {
  name: 'paginas',
  configureServer(servidor) {
    servidor.middlewares.use((req, _res, sigue) => {
      const esPagina = req.headers.accept?.includes('text/html')
      if (esPagina && req.url?.startsWith('/panel')) req.url = '/panel/index.html'
      else if (esPagina && req.url?.startsWith('/carro/')) req.url = '/index.html'
      sigue()
    })
  },
}

export default defineConfig({
  plugins: [
    paginas,
    // El plugin de TanStack Router debe ir antes de @vitejs/plugin-react
    tanstackRouter({
      target: 'react',
      autoCodeSplitting: true,
      routesDirectory: './src/panel/routes',
      generatedRouteTree: './src/panel/routeTree.gen.ts',
    }),
    react(),
    tailwindcss(),
  ],
  resolve: { alias: { '@': path.resolve(raiz, './src/panel') } },
  build: {
    rollupOptions: { input: { catalogo: path.resolve(raiz, 'index.html'), panel: path.resolve(raiz, 'panel/index.html') } },
    // ECharts pesa unos 550 kB y solo se descarga en el resumen.
    chunkSizeWarningLimit: 600,
  },
  // Para programar: `npm run demo` en una terminal (la API) y `npm run dev` en otra.
  server: { proxy: { '/api': { target: 'http://localhost:8787', ws: true }, '/fotos': 'http://localhost:8787' } },
})
