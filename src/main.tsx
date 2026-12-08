import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { OpenAPI } from './api/core/OpenAPI'
import { runtimeConfig } from './config/env'
import { AuthProvider } from './context/auth/AuthProvider'
import { getAccessToken, getTenantId } from './context/auth/session'
import { redirectPathDeepLink } from './config/deepLinkRedirect'
import { captureAndPersistUtm } from './landing/utmPersistence'
import { registrarServiceWorker } from './pwa/atualizacao'

// Identidade da build em execução, lida pelo E2E de atualização. Antes do desvio de deep link e do
// render: é o que prova qual bundle esta aba carregou. Sem a variável (produção inclusive) fica `local`.
document.documentElement.dataset.build = import.meta.env.VITE_BUILD_ID ?? 'local'

// Sobrescreve o BASE gerado pelo openapi-typescript-codegen ANTES do React renderizar.
// OpenAPI é um objeto mutável — compatível com regeneração via npm run generate:api.
OpenAPI.BASE = runtimeConfig.apiBaseUrl
OpenAPI.TOKEN = getAccessToken

// X-Tenant-ID vem da MESMA fonte que o Authorization (ver `context/auth/session`). Eram duas
// leituras independentes do storage: numa renovação, o header podia sair sem tenant enquanto o
// Authorization já era o novo, e o backend responderia 403 sem o login parecer quebrado.
OpenAPI.HEADERS = async (): Promise<Record<string, string>> => {
  const tenantId = getTenantId()
  return tenantId ? { 'X-Tenant-ID': tenantId } : {}
}

// Deep link de PATH (link de bio/marketing, ex.: /waitlist?utm=…) → rota de hash, antes do React.
// Quando redireciona, o replace() dispara o reload e não montamos o app nesta passada — a captura
// de UTM roda na passada seguinte, já com a URL normalizada.
if (!redirectPathDeepLink()) {
  // Lê a UTM da carga atual e persiste em sessionStorage (se ainda não capturada nesta sessão),
  // para sobreviver à navegação entre `/` e `/waitlist` (FE-03 da spec de conversão do Instagram).
  captureAndPersistUtm()

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <AuthProvider>
        <App />
      </AuthProvider>
    </StrictMode>,
  )

  // Service worker só em produção: em dev quebraria o HMR e deixaria cache fantasma. O registro é
  // nativo (`src/pwa/atualizacao.ts`), não o cliente do plugin: a versão nova fica em espera até um
  // clique em "Atualizar" (`AvisoNovaVersao`) em alguma aba, e cada aba só recarrega pelo próprio
  // clique — nunca no meio do fluxo PKCE.
  if (import.meta.env.PROD) {
    registrarServiceWorker()
  }
}
