# Superfície HTTP do frontend

API-mode individual requests now use the assisted fixed pipeline: free text/attachment, status,
same-request clarification, per-attribute evidence/comparison and explicit review before create.
See [integration and actual browser verification](integracao-cadastro.md). The existing structured
form remains in mock/read-only-PDM-preview modes. No new HTTP route or authentication bypass was
added; browser Cognito login is still F7. The previous structured-adapter table below describes the
legacy adapter, not an automatic write from assisted-request analysis.

O frontend expõe quatro rotas de servidor. Tudo o mais é página.

| Rota | Método | Resposta | Observação |
|---|---|---|---|
| `/health` | GET | `200 {"status":"ok"}` | Sem dependência: não lê configuração, gateway nem dados |
| `/api/config` | GET | `200 {"modo":"mock" \| "api"}` | Lida a cada requisição de `FRONTEND_DATA_MODE`; `Cache-Control: no-store` |
| `/api/gw/v1/*` | GET, POST, PUT | Resposta do gateway, repassada | Proxy de mesma origem para `GATEWAY_URL` |
| `/api/saneamento/*` | GET, POST | Resposta do saneamento-service, repassada | Proxy de mesma origem para `SANEAMENTO_URL` |

## Proxy `/api/saneamento`

A tela de saneamento usa o saneamento-service nos dois modos de dados (não há mock de saneamento).
O proxy acrescenta `/api` ao caminho: `/api/saneamento/saude` vai para `${SANEAMENTO_URL}/api/saude`.

| Ação na tela | Chamada (no saneamento-service) |
|---|---|
| Abrir a tela | `GET /api/saude`: versão, provedor padrão e se há chave de API |
| Escolher a base ou a PDM | `POST /api/arquivos` (multipart, campo `arquivo`): devolve o `caminho` no servidor |
| Sanitizar | `POST /api/saneamentos` com `{"entrada", "pdm", "modo"}`: devolve o `id` (202) |
| Acompanhar | `GET /api/saneamentos/{id}` e `GET /api/saneamentos/{id}/eventos` a cada 2 s, até `concluido`, `interrompido` ou `erro` |
| Baixar | `GET /api/saneamentos/{id}/arquivos/{nome}`, só os quatro arquivos de saída |

- Só essas rotas passam (`src/lib/saneamento/rotas.ts`). O `id` precisa ter o formato da sessão do
  agente, e o `nome` é um dos quatro arquivos de saída; o resto volta 404 sem sair do frontend.
- Encaminha apenas `Content-Type` e `Accept`. Na resposta, repassa `Content-Type`,
  `Content-Disposition` (nome do arquivo baixado) e `Content-Length`.
- Timeout de 120 s, corpo de entrada até 51 MiB (o serviço aceita 50 MB por arquivo), não segue
  redirecionamento, resposta com `Cache-Control: no-store`.
- Erros próprios: `503 SANEAMENTO_NAO_CONFIGURADO` (sem `SANEAMENTO_URL`), `502 SANEAMENTO_INDISPONIVEL`,
  `404 ROTA_INEXISTENTE` e `413 CORPO_GRANDE_DEMAIS`.
- A API do saneamento-service ainda não tem autenticação. Ela deve ficar numa rede interna, alcançável
  só pelo servidor do frontend.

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

`GET /api/gw/v1/pdm` l? o schema do cadastro-service; `GET /api/gw/v1/pdm/classes?q=...&limite=10` recupera hip?teses com BM25 do Rag-Tools. Requer sess?o User do gateway. Scores s?o relev?ncia, n?o probabilidade; nenhum erro retorna mocks. O schema vem do PDM carregado pelo servi?o, sem importar cat?logo sint?tico. `fonte.linha=0` indica que a linha original da planilha n?o foi disponibilizada e `regras=[]` n?o fornece as regras globais do workbook. O login Cognito no navegador continua depend?ncia F7; os testes de adapter usam fetch simulado e n?o provam uma sess?o real.

## Preview local PDM

Somente com `NODE_ENV=development` e `PDM_LOCAL_TEST=1`, a URL de loopback `PDM_LOCAL_TEST_URL` e um token ef?mero no servidor permitem testar as duas consultas GET de PDM. Nenhuma credencial chega ao browser. A UI mostra aviso de somente leitura e n?o dispara checagem autom?tica. Todos os demais caminhos/m?todos s?o bloqueados antes do proxy. Produ??o ignora esse perfil. O preview usa o snapshot PDM do desafio exportado no frontend; n?o ? a base PostgreSQL nem uma sess?o Cognito real.

A busca PDM indexa somente substantivo e qualificador. Prefixos alfab?ticos de duas letras s?o aceitos; uma letra isolada ? insuficiente. C?digos PDM completos t?m consulta exata separada. Se nenhum candidato cobrir os termos relevantes, o backend configurado tenta embeddings locais sobre os mesmos dois campos; `metodo=semantic` ? exibido como sugest?o sem?ntica. Score de cosseno n?o ? probabilidade; n?o confirma classe ou identidade.
