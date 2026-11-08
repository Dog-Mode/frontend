# Superfície HTTP do frontend

O frontend expõe as rotas de servidor abaixo. Tudo o mais é página.

| Rota | Método | Resposta | Observação |
|---|---|---|---|
| `/health` | GET | `200 {"status":"ok"}` | Sem dependência: não lê configuração, gateway nem dados |
| `/api/config` | GET | `200 {"modo":"mock" \| "api"}` | Lida a cada requisição de `FRONTEND_DATA_MODE`; `Cache-Control: no-store` |
| `/api/auth/config` | GET | Configuração pública de login ou `null` | Sem cache; configuração parcial ou inválida retorna 503 |
| `/api/gw/v1/*` | GET, POST, PUT | Resposta do gateway, repassada | Proxy de mesma origem para `GATEWAY_URL` |
| `/api/saneamento/*` | GET, POST | Resposta do saneamento-service, repassada | Proxy de mesma origem para `GATEWAY_URL` |

## Configuração de autenticação

`/api/auth/config` retorna apenas `issuer`, `clientId`, `loginUrl` e `appOrigin`, lidos de
`COGNITO_ISSUER`, `COGNITO_CLIENT_ID`, `COGNITO_LOGIN_URL` e `FRONTEND_PUBLIC_URL`.
Com todas vazias, retorna `null`; configuração incompleta ou URL inválida retorna erro genérico 503,
sem incluir valores recebidos. A origem da aplicação exige HTTPS, exceto localhost/127.0.0.1 explícitos.
Issuer e domínio de login devem pertencer à mesma região Cognito. Não retorna credenciais internas.
O cliente de sessão usa oidc-client-ts 3.5.0, código OAuth + PKCE S256 e nonce explícito. O gateway
continua responsável pela assinatura, emissor, client, expiração, tipo e grupo `User` do access token.
Claims do perfil no navegador servem apenas para apresentação.

Tokens ficam em `sessionStorage` por aba, nunca em localStorage. A sessão resiste a recarga da página;
JavaScript da mesma origem consegue ler esse armazenamento, portanto evitar XSS continua essencial.
Chamadas perto da expiração compartilham um único refresh. Sessão corrompida ou falha no refresh
limpa o estado local, sem repetir mutações e sem retornar dados simulados.

O logout tenta revogar o refresh token, limpa o estado local inclusive se a revogação falhar e
redireciona para `/logout` do Cognito com `client_id` e `logout_uri`. A validação offline do gateway
pode aceitar access tokens já emitidos por até 15 minutos mais 30 segundos de tolerância. Fechar a
aba remove o armazenamento local, mas não encerra por si só o cookie de login do Cognito.
Outras abas mantêm sessões próprias; este logout não é uma operação global em todos os dispositivos.

## Páginas de login

`/auth/callback` consome a resposta OAuth uma única vez, remove code/state da URL antes da troca,
valida o nonce e volta a `/cadastro`. Erros exibem nova tentativa sem criar sessão. As páginas
`/auth/*` enviam `Referrer-Policy: no-referrer`. `/auth/logout` confirma a limpeza da sessão local.
O cabeçalho oferece Entrar/Sair quando a configuração está disponível; sem configuração, o modo
mock continua utilizável. As senhas são digitadas somente no Cognito.

Verificação local: 143 testes unitários, typecheck, lint e build passaram; três testes Chromium
cobrem o fluxo com o servidor OAuth simulado (não substituem a verificação real no Cognito).

## Proxy `/api/saneamento`

A tela de saneamento usa o saneamento-service nos dois modos de dados (não há mock de saneamento).
O proxy acrescenta `/saneamento/api` ao caminho: `/api/saneamento/saude` vai para `${GATEWAY_URL}/saneamento/api/saude`.

| Ação na tela | Chamada (no saneamento-service) |
|---|---|
| Abrir a tela | `GET /api/saude`: versão, provedor padrão e se há chave de API |
| Escolher a base ou a PDM | `POST /api/arquivos` (multipart, campo `arquivo`): devolve o `caminho` no servidor |
| Sanitizar | `POST /api/saneamentos` com `{"entrada", "pdm", "modo"}`: devolve o `id` (202) |
| Acompanhar | `GET /api/saneamentos/{id}` e `GET /api/saneamentos/{id}/eventos` a cada 2 s, até `concluido`, `interrompido` ou `erro` |
| Baixar | `GET /api/saneamentos/{id}/arquivos/{nome}`, só os quatro arquivos de saída |

- Só essas rotas passam (`src/lib/saneamento/rotas.ts`). O `id` precisa ter o formato da sessão do
  agente, e o `nome` é um dos quatro arquivos de saída; o resto volta 404 sem sair do frontend.
- Encaminha apenas `Authorization`, `Content-Type`, `Accept` e `traceparent`. Na resposta, repassa `Content-Type`,
  `Content-Disposition` (nome do arquivo baixado) e `Content-Length`.
- Timeout de 120 s, corpo de entrada até 51 MiB (o serviço aceita 50 MB por arquivo), não segue
  redirecionamento, resposta com `Cache-Control: no-store`.
- Erros próprios: `503 SANEAMENTO_NAO_CONFIGURADO` (sem `GATEWAY_URL`), `502 SANEAMENTO_INDISPONIVEL`,
  `404 ROTA_INEXISTENTE` e `413 CORPO_GRANDE_DEMAIS`.
- O gateway valida Cognito User; o serviço interno exige X-Internal-Token e a identidade confiável.
  Credenciais internas nunca chegam ao navegador. Downloads usam o mesmo bearer token das demais chamadas.
- A resposta no gateway é limitada a 64 MiB; Cadastro mantém seus limites menores.

## Proxy `/api/gw`

- Só repassa caminhos que começam por `v1/`. `v1/eventos` (outbox, identidade técnica do worker) é
  bloqueado com 404, como no gateway.
- Encaminha apenas `Authorization`, `Content-Type`, `Accept`, `Idempotency-Key` e `traceparent`.
  Nunca acrescenta identidade: quem define `X-User-*` e `X-Internal-Token` é o gateway
  (`contracts/identity.md` no DogMode).
- Timeout de 30 s, corpo de entrada até 1 MiB, não segue redirecionamento, resposta com
  `Cache-Control: no-store` e só `Content-Type` repassado.
- Erros próprios seguem o formato do cadastro-service, `{"erro": {"codigo", "mensagem", "detalhes"}}`:
  `503 GATEWAY_NAO_CONFIGURADO` (sem `GATEWAY_URL`), `502 GATEWAY_INDISPONIVEL`, `404 ROTA_INEXISTENTE`,
  `413 CORPO_GRANDE_DEMAIS`.

## Uso do cadastro-service no modo `api`

| Ação na tela | Chamadas |
|---|---|
| Checagem de duplicidade | `POST /v1/pedidos` (canal `PORTAL`, texto = descrição longa + aplicação, `Idempotency-Key`), depois `GET /v1/pedidos/{id}` a cada 1 s até sair de `RECEBIDO`/`EM_PROCESSAMENTO` (máx. 90 s); candidatos via `GET /v1/materiais/{codigo}` |
| Usar este código (Já existe) | Nenhuma: o pipeline já concluiu o pedido com o código |
| É este (Possível duplicata) | `POST /v1/pedidos/{id}/resolucoes` com `USAR_CODIGO` |
| É diferente: cadastrar | `POST /v1/pedidos/{id}/resolucoes` com `TRATAR_COMO_NOVO` + justificativa, depois `POST /v1/materiais` |
| Cadastrar material (item novo) | `POST /v1/materiais`, depois `GET /v1/materiais/{codigo}` |

## PDM em modo API

`GET /api/gw/v1/pdm` l? o schema do cadastro-service; `GET /api/gw/v1/pdm/classes?q=...&limite=10` recupera hip?teses com BM25 do Rag-Tools. Requer sess?o User do gateway. Scores s?o relev?ncia, n?o probabilidade; nenhum erro retorna mocks. O schema vem do PDM carregado pelo servi?o, sem importar cat?logo sint?tico. `fonte.linha=0` indica que a linha original da planilha n?o foi disponibilizada e `regras=[]` n?o fornece as regras globais do workbook. O login Cognito usa a sessão compartilhada F7; os testes de adapter usam fetch simulado e não provam uma sessão real.

## Preview local PDM

Somente com `NODE_ENV=development` e `PDM_LOCAL_TEST=1`, a URL de loopback `PDM_LOCAL_TEST_URL` e um token ef?mero no servidor permitem testar as duas consultas GET de PDM. Nenhuma credencial chega ao browser. A UI mostra aviso de somente leitura e n?o dispara checagem autom?tica. Todos os demais caminhos/m?todos s?o bloqueados antes do proxy. Produ??o ignora esse perfil. O preview usa o snapshot PDM do desafio exportado no frontend; n?o ? a base PostgreSQL nem uma sess?o Cognito real.

A busca PDM indexa somente substantivo e qualificador. Prefixos alfab?ticos de duas letras s?o aceitos; uma letra isolada ? insuficiente. C?digos PDM completos t?m consulta exata separada. Se nenhum candidato cobrir os termos relevantes, o backend configurado tenta embeddings locais sobre os mesmos dois campos; `metodo=semantic` ? exibido como sugest?o sem?ntica. Score de cosseno n?o ? probabilidade; n?o confirma classe ou identidade.
