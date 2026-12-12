import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { User } from 'oidc-client-ts';
import { AuthContext } from './authContext';
import { haConvitePendente } from '../../utils/inviteTokenFragment';
import {
  definirRenovacaoPendente,
  definirUsuario,
  limparTokenLegado,
  limparUsuario,
} from './session';
import {
  CHAVE_DESTINO,
  ehRecusaDeLoginSilencioso,
  ehRetornoDeAutorizacao,
  ehRetornoDeLogout,
  jaTentouRestaurar,
  limparLoginDireto,
  limparParametrosDeAutorizacao,
  limparRetornoDeLogout,
  limparTentativaDeRestauracao,
  marcarTentativaDeRestauracao,
  liberarTrocaDeCodigo,
  trocarCodigoUmaVez,
  userManager,
  guardarRotaDeOrigem,
  lerRotaDeOrigem,
} from './userManager';

/**
 * Ponte entre o `UserManager` (OIDC) e o resto da aplicação.
 *
 * **Este é o único arquivo que sabe que existe OIDC.** O `AuthContext`/`useAuth` continua sendo a
 * interface pública — decisão D1 da change `migrate-login-to-authorization-code-pkce`: adotar o
 * provider da biblioteca traria um segundo `useAuth` ao projeto, e importar o errado é um engano
 * que compila.
 */
/**
 * Prazo máximo que uma requisição espera por uma renovação em curso.
 *
 * Não é o timeout da renovação — esse é da biblioteca (`silentRequestTimeoutInSeconds`). É o
 * cinto de segurança: se nenhum dos dois eventos chegar, as requisições não podem ficar presas
 * para sempre.
 */
const TEMPO_MAXIMO_DE_RENOVACAO_MS = 15_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  // Começa carregando: no primeiro render ainda não se sabe se há sessão. Assumir "anônimo" aqui
  // faria o guard de rota redirecionar antes de o callback ser processado.
  const [carregando, setCarregando] = useState(true);

  /**
   * Logout iniciado pelo app em curso. Enquanto ligado, nenhum evento do `UserManager` mexe no
   * estado: a biblioteca remove o usuário (`userUnloaded`) **antes** de navegar ao provedor, e cair
   * para anônimo aí fazia o guard levar ao login — cujo `signinRedirect` competia com o logout e,
   * vencendo, desfazia a saída (`fix-logout-silent-reauth`).
   */
  const saindo = useRef(false);

  const aplicarUsuario = useCallback((user: User | null) => {
    if (saindo.current) return;
    if (user && !user.expired) {
      definirUsuario(user);
      limparLoginDireto();
      setIsAuthenticated(true);
      return;
    }
    limparUsuario();
    setIsAuthenticated(false);
  }, []);

  useEffect(() => {
    let ativo = true;

    async function inicializar() {
      try {
        // Sessão do mecanismo antigo não sobrevive à virada (decisão 0.5 da change).
        limparTokenLegado();

        /**
         * Volta do logout (`post_logout_redirect_uri` com `logout=1`). Primeiro ramo de propósito: o
         * usuário acabou de sair, então não há sessão a restaurar nem código a trocar — perguntar ao
         * Keycloak com `prompt=none` só custava uma ida e volta e terminava na landing pública. Vai
         * direto ao login, salvo convite pendente, que segue na própria rota
         * (fix-logout-redirect-to-login).
         */
        if (ehRetornoDeLogout()) {
          limparRetornoDeLogout();
          if (ativo) {
            aplicarUsuario(null);
            if (!haConvitePendente()) window.location.hash = '#/auth/login';
          }
          return;
        }

        /**
         * O Keycloak recusou a restauração silenciosa: não há sessão no provedor. É resposta
         * esperada, não erro — mas o usuário precisa **chegar a algum lugar**.
         *
         * O retorno cai na raiz (é o `redirect_uri`), e a raiz é a landing pública. Sem mandar para
         * o login explicitamente, quem tentou abrir uma rota protegida termina na página de
         * marketing, sem entender o que houve — bug encontrado pelo E2E de autenticação.
         */
        if (ehRecusaDeLoginSilencioso()) {
          limparParametrosDeAutorizacao();
          if (ativo) {
            aplicarUsuario(null);
            /**
             * Volta para a rota de onde a restauração partiu.
             *
             * Rota pública (ex.: `/#/cadastro`) simplesmente reabre — quem está lá é exatamente quem
             * **não tem conta**. Rota protegida também volta para si: o guard a leva ao login já com
             * o destino, e o login redireciona ao Keycloak. Mandar direto para `#/auth/login` perdia
             * a rota de origem, e o usuário terminava na home da role em vez de onde queria ir.
             */
            const origem = lerRotaDeOrigem();
            window.location.hash = origem || '#/';
          }
          return;
        }

        if (ehRetornoDeAutorizacao()) {
          const user = await trocarCodigoUmaVez();
          limparParametrosDeAutorizacao();
          limparTentativaDeRestauracao();

          const destino = (user?.state as Record<string, unknown> | undefined)?.[CHAVE_DESTINO];
          if (typeof destino === 'string' && destino) {
            // O destino volta como rota de hash: a raiz é só o endereço de retorno do OIDC, não o
            // lugar onde o usuário estava.
            window.location.hash = destino.startsWith('#') ? destino : `#${destino}`;
          }

          if (ativo) aplicarUsuario(user ?? null);
          return;
        }

        const user = await userManager.getUser();
        if (user && !user.expired) {
          if (ativo) aplicarUsuario(user);
          return;
        }

        /**
         * Sem usuário em memória — é o caso de **recarregar a página**, porque o token não é
         * persistido (D2). Antes de concluir "anônimo", pergunta ao Keycloak se ainda há sessão.
         *
         * `prompt=none` **por redirect**, não por iframe: o iframe foi descartado porque o cookie de
         * sessão seria third-party em ambiente cross-site (D6) — mas numa navegação de topo ele é
         * first-party e vai normalmente. Se houver sessão, o Keycloak devolve o code na hora, sem
         * interação; se não houver, devolve `login_required`, tratado acima.
         *
         * A guarda existe porque isto é um redirect: falhar e tentar de novo produziria laço
         * infinito, com a tela piscando sem parar.
         */
        // Sem rede, a restauração é pulada: o redirect abaixo é navegação de página inteira e,
        // offline, terminaria na página de erro do navegador — nenhuma tela do app. Num PWA
        // instalado é o caso comum (reabrir o app sem rede zera o sessionStorage, então a guarda
        // contra laço não segura). Conclui anônimo: a casca renderiza e o guard de rota leva ao
        // login. `onLine === false` é confiável (só sem interface de rede); `true` pode mentir, e
        // nesse caso o fluxo segue como sempre. Não grava a marca: a primeira tentativa continua
        // disponível para quando a rede voltar.
        if (!navigator.onLine) {
          if (ativo) aplicarUsuario(null);
          return;
        }

        // Com convite pendente, a restauração é pulada: quem abre um link de convite não tem
        // sessão para restaurar, e este redirect é navegação de página inteira — o token do
        // fragmento (já movido para a memória pelo useInviteToken) não sobreviveria à volta.
        // Encontrado pelo E2E do convite de atleta; valia igualmente para o convite de coach.
        if (!jaTentouRestaurar() && !haConvitePendente()) {
          marcarTentativaDeRestauracao();
          guardarRotaDeOrigem();
          await userManager.signinRedirect({
            prompt: 'none',
            state: { [CHAVE_DESTINO]: window.location.hash },
          });
          return; // a página navega; nada depois disto executa
        }

        if (ativo) aplicarUsuario(null);
      } catch (erro) {
        // Falha ao restaurar sessão é "não autenticado", não erro fatal: o usuário segue para o
        // login. Propagar aqui deixaria a aplicação sem render nenhum.
        //
        // Mas **não é silencioso**: engolir o motivo transforma qualquer defeito de autenticação em
        // "voltou para o login sem explicação", que é indistinguível de sessão expirada. O log é o
        // único rastro que sobra quando o fluxo falha no navegador de alguém.
        console.error('[auth] falha ao restaurar sessão:', erro);
        if (ativo) aplicarUsuario(null);
      } finally {
        liberarTrocaDeCodigo();
        if (ativo) setCarregando(false);
      }
    }

    void inicializar();

    return () => {
      ativo = false;
    };
  }, [aplicarUsuario]);

  useEffect(() => {
    const aoDescarregarUsuario = () => aplicarUsuario(null);

    /**
     * **O app observa a renovação; não a executa.**
     *
     * Com `automaticSilentRenew`, quem chama `signinSilent()` é o `SilentRenewService` da
     * biblioteca. Se este handler chamasse também, seriam duas renovações concorrentes — e com
     * `revokeRefreshToken` ligado no realm, a segunda reapresenta um refresh token já rotacionado
     * pela primeira. O Keycloak trata como replay e **derruba a sessão**: a proteção contra roubo de
     * token viraria a causa da queda, em toda renovação normal.
     *
     * O que sobra para o app é manter o contrato do `session.ts`, que segura requisições enquanto há
     * renovação em curso (senão uma chamada sai com o token velho e toma 401). Como não há mais
     * promessa de `signinRedirect` para registrar, ela vira um *deferred* resolvido pelos eventos.
     */
    let concluirRenovacao: (() => void) | null = null;

    const encerrarRenovacao = () => {
      concluirRenovacao?.();
      concluirRenovacao = null;
      definirRenovacaoPendente(null);
    };

    const aoExpirar = () => {
      if (concluirRenovacao) return; // renovação já em curso: não empilhar deferred

      const pendente = new Promise<void>((resolve) => {
        concluirRenovacao = resolve;
      });
      definirRenovacaoPendente(pendente);

      /**
       * Rede de segurança: se nem `userLoaded` nem `silentRenewError` chegarem, as requisições
       * ficariam presas para sempre — o app inteiro travaria em silêncio. A lib tem timeout próprio
       * (`silentRequestTimeoutInSeconds`), então este prazo é só o cinto de segurança dele.
       */
      window.setTimeout(encerrarRenovacao, TEMPO_MAXIMO_DE_RENOVACAO_MS);
    };

    const aoRenovar = (user: User) => {
      encerrarRenovacao();
      aplicarUsuario(user);
    };

    /**
     * Erro da renovação **automática** é publicado por `_raiseSilentRenewError` e **não** passa por
     * nenhum `catch` do app — sem assinar este evento, a falha aconteceria e nada reagiria.
     *
     * Cai para não autenticado e o guard leva ao login: uma vez, sem laço, porque `carregando` já é
     * false e o estado é definitivo.
     */
    const aoFalharRenovacao = (erro: unknown) => {
      console.warn('[auth] renovação silenciosa falhou; caindo para o login:', erro);
      encerrarRenovacao();
      aplicarUsuario(null);
    };

    userManager.events.addUserLoaded(aoRenovar);
    userManager.events.addUserUnloaded(aoDescarregarUsuario);
    userManager.events.addAccessTokenExpiring(aoExpirar);
    userManager.events.addSilentRenewError(aoFalharRenovacao);

    return () => {
      encerrarRenovacao();
      userManager.events.removeUserLoaded(aoRenovar);
      userManager.events.removeUserUnloaded(aoDescarregarUsuario);
      userManager.events.removeAccessTokenExpiring(aoExpirar);
      userManager.events.removeSilentRenewError(aoFalharRenovacao);
    };
  }, [aplicarUsuario]);

  const login = useCallback(async (destino?: string) => {
    await userManager.signinRedirect({
      state: { [CHAVE_DESTINO]: destino ?? window.location.hash },
    });
  }, []);

  /**
   * Encerra a sessão **no Keycloak**, não só localmente.
   *
   * Antes, o logout apenas apagava a chave do storage: a sessão no provedor continuava viva e um
   * novo login não pedia credenciais. O usuário achava que tinha saído e não tinha.
   */
  const logout = useCallback(async () => {
    if (saindo.current) return;
    saindo.current = true;
    limparUsuario();
    try {
      await userManager.signoutRedirect();
    } finally {
      // Só chega aqui se a página não navegou: falha, ou retorno pelo histórico (BFCache), em que a
      // biblioteca resolve no `pageshow`. O estado vem do que o `UserManager` ainda guarda; se nem
      // isso der para ler, anônimo — sem mascarar o erro original do logout.
      saindo.current = false;
      aplicarUsuario(await userManager.getUser().catch(() => null));
    }
  }, [aplicarUsuario]);

  return (
    <AuthContext.Provider value={{ isAuthenticated, carregando, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
