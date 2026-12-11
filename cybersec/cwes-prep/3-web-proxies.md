# Web Proxies — Burp Suite e ZAP

> Preparação para a CWES | Interceptação HTTP, manipulação de mensagens e fuzzing em laboratórios autorizados.

## 1. Conceitos fundamentais

Um **intercepting proxy** atua como intermediário entre o cliente e o servidor. Ele permite observar, interromper, modificar e reenviar mensagens HTTP.

```mermaid
sequenceDiagram
    participant C as Browser / cliente
    participant P as Proxy
    participant S as Web server
    C->>P: HTTP request
    Note over P: Inspecionar ou modificar
    P->>S: HTTP request
    S->>P: HTTP response
    Note over P: Inspecionar ou modificar
    P->>C: HTTP response
```

Burp Suite e ZAP são plataformas de testes de segurança que incorporam proxies. Além da interceptação, oferecem funcionalidades de crawling, mapeamento, fuzzing, análise de configurações e scanning. A disponibilidade de scanners e outros recursos depende da edição e dos add-ons instalados. Code review, por sua vez, é a análise do código-fonte: o proxy pode complementá-la, mas não substituí-la.

| Recurso | Burp Suite | ZAP |
|---|---|---|
| Interceptação | Proxy | Breakpoints / Break |
| Histórico | HTTP history | History |
| Mapeamento | Target / Site map | Sites |
| Reenvio manual | Repeater | Requester / Manual Request Editor |
| Fuzzing | Intruder | Fuzzer |
| Encoding | Decoder | Encoder/Decoder/Hash |
| Scanning | Scanner (Professional) | Passive Scan / Active Scan |

**Passive scanning** analisa tráfego observado; **active scanning** envia requisições adicionais. Limite ambos ao escopo autorizado e considere efeitos colaterais de operações que alteram estado.

## 2. Configuração do ambiente

### 2.1. Browser e proxy listener

O Burp possui um navegador integrado, já configurado para o proxy. O ZAP também permite iniciar navegadores configurados pela interface de exploração manual. Um Firefox com perfil dedicado e FoxyProxy é outra opção, não uma exigência.

Configuração típica do cliente:

- Host: `127.0.0.1`
- Porta: `8080` (verifique a porta real do listener)
- Proxy HTTP e HTTPS: o mesmo listener HTTP pode receber conexões HTTPS por meio do método `CONNECT`.

Não execute Burp e ZAP na mesma porta simultaneamente. Prefira listeners vinculados ao loopback. Configure o escopo do laboratório antes de testar.

### 2.2. Por que instalar uma CA?

HTTPS utiliza TLS para proteger a comunicação e autenticar o servidor. Durante a interceptação, o proxy estabelece uma conexão TLS com o cliente e outra com o servidor. Para que o cliente aceite os certificados gerados pelo proxy, ele deve confiar na CA (Certificate Authority) desse proxy.

```text
Browser <-- TLS 1 --> Proxy <-- TLS 2 --> Servidor
```

A CA do proxy não é a CA do servidor. Instalar a CA não desativa a criptografia: permite que o proxy termine e estabeleça sessões TLS separadas. Certificate pinning pode impedir esse funcionamento mesmo com uma CA confiável.

### 2.3. Burp Suite — exportação

Em versões recentes, procure a opção **Import / export CA certificate** nas configurações do Proxy (Settings > Tools > Proxy). Exporte apenas o certificado público, por exemplo em DER. Outra opção, com o navegador já configurado para usar Burp, é acessar `http://burp` e baixar o CA Certificate.

### 2.4. ZAP — exportação

Procure em `Tools > Options` a seção de certificados de servidor (Server Certificates, geralmente em Network). Exporte o certificado raiz. O caminho `Tools > Options > Network > Server Certificates` das suas anotações corresponde ao ZAP, não ao Burp.

### 2.5. Importação no Firefox

1. Abra `about:preferences#privacy`.
2. Localize Certificates e clique em View Certificates.
3. Na aba Authorities, clique em Import e selecione o certificado.
4. Autorize a CA a identificar websites. Não é necessário confiar nela para identificar usuários de e-mail.

![[Pasted image 20261211185755.png]]

![[Pasted image 20261211185914.png]]

![[Pasted image 20261211190018.png]]

> [!warning] Segurança
> Use um perfil isolado, não compartilhe a chave privada da CA e remova a confiança quando o ambiente não for mais necessário. Se gerar uma nova CA, importe o novo certificado e remova o antigo se ele não for mais usado.

## 3. Interceptação de requisições

### Burp Proxy

Na aba `Proxy > Intercept`, alterne Intercept on/off. Com a interceptação ativa, Forward encaminha a mensagem; Drop descarta a mensagem. Desativar Intercept não desativa o proxy: o tráfego ainda pode aparecer no histórico.

![[Pasted image 20261211184316.png]]

![[Pasted image 20261211185548.png]]

### ZAP

Use o controle de Break/Request Interception ou breakpoints específicos. O atalho `Ctrl+B` é mencionado no material original; confirme o mapeamento na sua instalação. Step avança para a próxima etapa interceptável, enquanto Continue libera a execução conforme os breakpoints ativos. A interceptação de respostas depende da configuração e dos controles utilizados.

### 3.1. Estrutura de uma mensagem HTTP

Exemplo adaptado do exercício Ping, com endereço substituído por um hostname de laboratório:

```http
POST /ping HTTP/1.1
Host: lab.local
Content-Type: application/x-www-form-urlencoded
Content-Length: 4

ip=1
```

A primeira linha define método, caminho e versão. Os headers descrevem a mensagem; uma linha vazia separa headers e body. Content-Length representa bytes, não necessariamente caracteres. O proxy geralmente ajusta esse header ao editar o body; confira as configurações.

### 3.2. Validação client-side versus server-side

Restrições HTML e JavaScript não constituem fronteira de segurança. Um cliente HTTP não precisa obedecer às restrições impostas pelo navegador.

No exercício original, a alteração do parâmetro `ip` fez o servidor retornar a saída de um comando do sistema, evidenciando uma possível **OS Command Injection** no laboratório. A conclusão depende de comprovar que a saída foi produzida pelo servidor, não apenas refletida na página.

Para um teste básico de validação, compare o valor original com um valor inválido benigno, como `ip=invalid`, e observe status, corpo e mensagens de erro. A aplicação deve validar o endereço no backend e rejeitar entradas incompatíveis.

Perspectiva de desenvolvimento seguro: evitar construir comandos de shell com dados externos; preferir APIs específicas, validação semântica do endereço e separação entre executável e argumentos quando a execução de processos for necessária.

## 4. Interceptação de respostas

No Burp, procure Response interception rules nas configurações do Proxy. Também é possível solicitar a interceptação da resposta de uma requisição individual. No ZAP, configure breakpoints de resposta ou avance a mensagem conforme os controles de Break.

Uma recarga completa (`Ctrl+Shift+R` em muitos navegadores) pode ajudar quando uma página foi servida do cache.

O Burp oferece regras de modificação de respostas, como Unhide hidden form fields. O ZAP HUD, quando disponível, possui funcionalidades para visualizar ou habilitar elementos ocultos/desabilitados.

**Atenção:** modificar uma resposta local altera o que o navegador vê, não o estado do servidor. Exibir um botão administrativo não demonstra autorização administrativa. É necessário verificar o comportamento do backend com contas de teste e operações autorizadas.

## 5. Reenvio manual: Repeater e Requester

Antes de automatizar testes, capture uma requisição válida, envie-a ao Repeater (Burp) ou Requester/Manual Request Editor (ZAP), reproduza o comportamento original e altere uma variável por vez.

Registre a diferença entre a resposta original e a modificada. Verifique cookies, tokens CSRF, headers, método, Content-Type e estado da sessão. Uma requisição antiga pode falhar porque o token expirou, e não porque o parâmetro foi rejeitado.

## 6. Encoding e decoding

Encoding muda a representação de dados; não é criptografia nem hashing.

| Representação | Exemplo | Uso |
|---|---|---|
| Percent-encoding | espaço → `%20` | Componentes de URL |
| Form encoding | espaço → `+` | application/x-www-form-urlencoded |
| Base64 | `hello` → `aGVsbG8=` | Representar bytes em texto |
| HTML entities | `<` → `&lt;` | Contexto HTML |
| Hexadecimal | `A` → `41` | Representação de bytes |
| Unicode escape | `A` → `\u0041` | Sintaxe de linguagens como JSON |

No Burp, use Decoder ou a opção Convert selection no editor. `Ctrl+U` costuma aplicar URL encoding aos caracteres relevantes. No ZAP, use Encoder/Decoder/Hash (atalho `Ctrl+E` nas configurações usuais). Encoding e decoding podem ocorrer tanto em requisições quanto em respostas.

### 6.1. Exemplo: cookie Base64

```text
eyJ1c2VybmFtZSI6Imd1ZXN0IiwgImlzX2FkbWluIjpmYWxzZX0=
```

Decodificado:

```json
{"username":"guest","is_admin":false}
```

A presença de um campo de privilégio em um cookie não prova uma vulnerabilidade. É necessário saber se o servidor confia nesse conteúdo, se existe proteção de integridade e se a autorização é verificada no backend. Base64 por si só não oferece autenticidade, sigilo ou integridade.

### 6.2. Erros comuns

- Aplicar percent-encoding duas vezes involuntariamente (`%20` → `%2520`).
- Aplicar URL encoding em JSON inteiro em vez de respeitar o formato do body.
- Confundir Base64 com Base64URL, que utiliza outro alfabeto e pode omitir padding.
- Confundir hashing, que normalmente não possui operação inversa, com encoding reversível.

## 7. Usando o proxy com ferramentas externas

### cURL

Prefira a configuração nativa da ferramenta quando disponível:

```bash
curl -x http://127.0.0.1:8080 http://lab.local/
curl -x http://127.0.0.1:8080 --cacert proxy-ca.pem https://lab.local/
```

O segundo exemplo pressupõe certificado em PEM, hostname resolvível e listener ativo. Não desative a validação TLS como configuração permanente.

### Proxychains

Proxychains-ng intercepta determinadas chamadas de rede de programas compatíveis e encaminha conexões TCP. Não roteia todo tipo de tráfego: UDP, binários estáticos e alguns runtimes podem não funcionar conforme esperado. Um proxy HTTP de testes também não é um proxy TCP universal.

O arquivo pode ser `/etc/proxychains4.conf` ou `/etc/proxychains.conf`, conforme a instalação. Na seção `[ProxyList]`, o exemplo original usa:

```ini
http 127.0.0.1 8080
```

A opção `-q` reduz mensagens de diagnóstico. Para HTTP, a opção nativa do cURL geralmente é mais simples. A compatibilidade do CONNECT depende do listener e do destino.

### Metasploit

Módulos HTTP compatíveis podem aceitar a opção `Proxies`. O exemplo original utilizava o módulo de leitura de robots.txt. Consulte `show options` e `show advanced` para conferir os parâmetros do módulo, incluindo RHOSTS, RPORT, SSL e Proxies. Nem todos os módulos ou protocolos suportam o encaminhamento por um proxy HTTP.

## 8. Fuzzing com proxies gráficos

Fuzzing consiste em variar entradas e analisar o comportamento resultante. Content discovery é um caso de uso; a descoberta de uma página não implica, por si só, uma falha de segurança.

### 8.1. Burp Intruder

Capture uma requisição de laboratório e envie ao Intruder. Defina a posição a variar, por exemplo:

```http
GET /docs/§page§.html HTTP/1.1
Host: lab.local
```

Os marcadores `§` representam posições de payload na interface; não são enviados literalmente. Use Add § e Clear § conforme necessário.

Tipos de ataque:

| Tipo | Comportamento |
|---|---|
| Sniper | Varia uma posição por vez usando um conjunto de payloads |
| Battering ram | Aplica o mesmo payload a todas as posições selecionadas |
| Pitchfork | Combina listas em paralelo, linha a linha |
| Cluster bomb | Testa o produto cartesiano dos conjuntos de payloads |

Com uma única posição, Sniper é suficiente. Para duas listas de 10 e 20 itens, o produto cartesiano teria 200 combinações; considere o custo antes de iniciar.

Payload types:

- Simple list: valores fornecidos manualmente ou carregados de arquivo.
- Runtime file: leitura de valores de arquivo durante o processamento.
- Character substitution: gera variações com substituições configuradas.

As opções disponíveis variam conforme edição e versão. A edição Community tem limitações de desempenho no Intruder; não é correto afirmar que a ferramenta é sempre mais lenta que qualquer fuzzer CLI.

Payload Processing permite acrescentar prefixos/sufixos, transformar valores ou ignorar entradas. Exemplo original de regra `Skip if matches regex`: `^\..*$` ignora entradas iniciadas por ponto. Use essa regra apenas quando fizer sentido para o objetivo do teste. Se a extensão `.html` já estiver no caminho, não a acrescente novamente ao payload.

Em Settings e Resource pool, configure limites apropriados, redirecionamentos e análise de resultados conforme a versão instalada.

### 8.2. ZAP Fuzzer

Capture uma requisição de exemplo, como `http://lab.local/test/`. Na requisição, selecione somente `test`. Abra o Fuzzer pelo menu contextual Attack > Fuzz… (em alguns editores, Fuzz… aparece diretamente).

| Configuração | Responsabilidade |
|---|---|
| Fuzz locations | Delimita os trechos a substituir |
| Payload generators | Produz os valores de entrada, por exemplo a partir de um arquivo |
| Payload processors | Transforma valores de um gerador específico |
| Fuzz location processors | Aplica transformação aos valores daquela posição |
| Message processors | Processa a mensagem HTTP ou aspectos da execução |
| Options | Controla opções da execução, como threads e estratégia de combinação |

Selecione um conjunto pequeno de valores de teste, confira a mensagem gerada e inicie o Fuzzer dentro do ambiente autorizado. A aba Fuzzer mostra as mensagens e resultados para análise. Se a opção não estiver disponível, verifique se o add-on Fuzzer está instalado.

### 8.3. Metodologia de análise (aplicável a ambos)

1. Defina a hipótese e o comportamento esperado.
2. Capture uma resposta válida e uma resposta para uma entrada inválida (baseline).
3. Escolha uma posição e um conjunto de valores representativo.
4. Comece com baixa concorrência; acompanhe erros e efeitos colaterais.
5. Compare status HTTP, tamanho, conteúdo e latência.
6. Reproduza resultados interessantes manualmente antes de concluir.

| Resultado | Interpretação possível |
|---|---|
| 200 | Sucesso, página genérica ou erro tratado |
| 301/302 | Redirecionamento; examine Location |
| 400/422 | Entrada inválida ou falha de validação |
| 401/403 | Autenticação ou autorização recusada |
| 404 | Recurso não encontrado ou resposta deliberadamente genérica |
| 429 | Rate limit; reduza o ritmo ou interrompa |
| 500 | Erro interno; investigue de forma controlada, sem presumir vulnerabilidade |

Respostas dinâmicas podem conter timestamps, tokens e identificadores variáveis. Tamanho e tempo são indicadores, não provas. Uma resposta idêntica ao baseline pode ser irrelevante, mas também pode ocultar mudanças de estado.

## 9. Troubleshooting

| Sintoma | Verificação |
|---|---|
| Nenhum tráfego no histórico | Listener, porta, proxy do navegador, exceções de proxy |
| Erro de certificado | CA correta, perfil do navegador, validade, pinning |
| Browser fica carregando | Mensagem aguardando Forward/Continue |
| Repeater retorna 401/403 | Sessão, expiração do token, escopo e autorização |
| Respostas inconsistentes | Cache, estado da aplicação, tokens, rate limit |
| Fuzzer não aparece no ZAP | Add-on instalado e menu contextual correto |
| Body rejeitado | Content-Type, encoding e Content-Length |

## 10. Perspectiva AppSec

- Validação de entrada deve acontecer no servidor, independentemente da interface.
- Autorização deve ser aplicada a cada operação e objeto, não aos botões do frontend.
- Cookies com informações sensíveis precisam de controles apropriados de integridade e confidencialidade, conforme o desenho da sessão.
- Mensagens de erro não devem divulgar detalhes internos desnecessários.
- Testes de integração e regressão devem reproduzir falhas confirmadas com dados de teste.
- Logs de segurança devem permitir investigação sem registrar tokens ou segredos desnecessariamente.

## 11. Cheat sheet

| Objetivo | Burp | ZAP |
|---|---|---|
| Capturar tráfego | Proxy / HTTP history | History |
| Pausar mensagens | Intercept | Break |
| Editar e reenviar | Repeater | Requester |
| Transformar dados | Decoder | Encoder/Decoder/Hash |
| Variar entradas | Intruder | Fuzzer |
| Organizar escopo | Target scope | Contexts / Scope |

## 12. Questões de revisão

1. Por que uma CA é necessária para interceptar HTTPS? **Para o cliente confiar nos certificados apresentados pelo proxy na sessão TLS intermediada.**
2. Intercept off significa que o proxy não registra tráfego? **Não.**
3. Alterar HTML local comprova bypass de autorização? **Não; é necessário avaliar a decisão do backend.**
4. Base64 protege a integridade de um cookie? **Não.**
5. Qual a diferença entre Pitchfork e Cluster bomb? **Pareamento por posição versus combinações cartesianas.**
6. Qual a diferença entre um payload processor e um message processor? **O primeiro transforma valores; o segundo atua sobre a mensagem ou execução.**
7. Por que manter um baseline? **Para distinguir variação normal de comportamento relevante.**

## 13. Referências e notas editoriais

Material consolidado a partir de `3-web-proxies.md` e `5-zap(1).md`. Explicações complementares foram acrescentadas nesta revisão. Os endereços de laboratório foram generalizados. As cinco referências de imagens do Obsidian foram preservadas; os arquivos PNG não foram fornecidos, portanto seu conteúdo não foi inspecionado. Os comandos não foram executados; menus e atalhos podem variar por versão.

- [PortSwigger — Managing CA certificates](https://portswigger.net/burp/documentation/desktop/tools/proxy/manage-certificates)
- [PortSwigger — Installing Burp's CA certificate](https://portswigger.net/burp/documentation/desktop/external-browser-config/certificate)
- [PortSwigger — Intruder attack types](https://portswigger.net/burp/documentation/desktop/tools/intruder/configure-attack/attack-types)
- [PortSwigger — Payload processing](https://portswigger.net/burp/documentation/desktop/tools/intruder/configure-attack/processing)
- [PortSwigger — Intruder payload types](https://portswigger.net/burp/documentation/desktop/tools/intruder/configure-attack/payload-types)
- [ZAP — Fuzzing](https://www.zaproxy.org/docs/desktop/addons/fuzzer/)
- [ZAP — Fuzzer dialog](https://www.zaproxy.org/docs/desktop/addons/fuzzer/dialogue/)
- [ZAP — Payload processors](https://www.zaproxy.org/docs/desktop/addons/fuzzer/processors/)
- [ZAP — Fuzz location processors](https://www.zaproxy.org/docs/desktop/addons/fuzzer/locations/)
- [ZAP — HTTP message processors](https://www.zaproxy.org/docs/desktop/addons/fuzzer/httpmessageprocessors/)
