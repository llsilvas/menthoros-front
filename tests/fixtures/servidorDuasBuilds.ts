import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

/**
 * Servidor estático que troca de build em memória: "deploy" é mudar qual pasta ele serve.
 *
 * Porta própria, fora da do `webServer` (5175): o service worker da build B fica nesta origem e os
 * outros specs nunca o veem. As duas pastas são geradas pelo `webServer` do `playwright.config`.
 */
export const ORIGEM_DUAS_BUILDS = 'http://localhost:5176'

const BUILDS = { A: path.resolve('dist'), B: path.resolve('dist-e2e-b') }
export type Build = keyof typeof BUILDS

const TIPOS: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
}

export async function subirServidorDuasBuilds() {
  let atual: Build = 'A'

  const servidor = http.createServer((req, res) => {
    const raiz = BUILDS[atual]
    const caminho = decodeURIComponent(new URL(req.url!, ORIGEM_DUAS_BUILDS).pathname)
    let arquivo = path.join(raiz, caminho)
    const existe = arquivo.startsWith(raiz) && fs.existsSync(arquivo) && fs.statSync(arquivo).isFile()
    if (!existe) {
      // Chunk de outra build não existe: 404, como o nginx de produção. O resto cai na casca.
      if (caminho.startsWith('/assets/')) {
        res.writeHead(404).end()
        return
      }
      arquivo = path.join(raiz, 'index.html')
    }
    // `no-cache` em tudo: o que o teste vê depende só da build servida, nunca do cache HTTP.
    res.writeHead(200, {
      'Content-Type': TIPOS[path.extname(arquivo)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    })
    fs.createReadStream(arquivo).pipe(res)
  })

  await new Promise<void>((ok, falhou) => {
    servidor.once('error', falhou)
    servidor.listen(new URL(ORIGEM_DUAS_BUILDS).port, ok)
  })

  return {
    servir(build: Build) {
      atual = build
    },
    async fechar() {
      // Sem derrubar as conexões keep-alive do navegador, o `close` não termina.
      servidor.closeAllConnections()
      await new Promise((ok) => servidor.close(ok))
    },
  }
}
