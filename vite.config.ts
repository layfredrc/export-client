import path from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// En développement, sert les routes /api/* avec les mêmes fichiers que Vercel (api/*.js),
// pour lancer toute l'appli avec `npm run dev` (DATABASE_URL et APP_PASSWORD dans l'environnement).
function apiRoutes(): Plugin {
  return {
    name: 'local-api-routes',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const m = req.url?.match(/^\/api\/([a-z]+)(?:\?|$)/)
        if (!m) return next()
        try {
          const mod = await server.ssrLoadModule(path.resolve(import.meta.dirname, 'api', `${m[1]}.js`))
          await mod.default(req, res)
        } catch (e) {
          res.statusCode = 404
          res.end(JSON.stringify({ error: `Route /api/${m[1]} introuvable` }))
          console.error(e)
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), apiRoutes()],
  define: { __APP_VERSION__: JSON.stringify((process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7)) },
  resolve: { alias: { '@': path.resolve(import.meta.dirname, 'src') } },
})
