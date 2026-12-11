# Cross-Site Scripting (XSS)

> Preparação CWES — Web Application Pentesting e AppSec
>
> Escopo: aplicações próprias e laboratórios autorizados. As PoCs deste capítulo demonstram execução local, sem coletar credenciais, cookies ou dados de terceiros.

## 1. Fundamentos

Cross-Site Scripting (CWE-79) ocorre quando dados não confiáveis são interpretados como código ativo no contexto de uma aplicação web. O navegador pode executar esse código com a origem do documento vulnerável.

Uma origem é a combinação de esquema, hostname e porta. `http://localhost:8000` e `http://localhost:8001` são origens diferentes. A Same-Origin Policy (SOP) limita certas interações entre origens, mas não impede que código injetado opere na própria origem vulnerável. CORS regula determinadas leituras cross-origin; não é um controle de prevenção de XSS.

```mermaid
flowchart LR
    A[Entrada não confiável] --> B[Processamento]
    B --> C{Contexto de saída}
    C -->|Dados tratados como texto| D[Renderização segura]
    C -->|Dados interpretados como código| E[Execução no navegador]
    E --> F[Impacto no contexto da aplicação]
```

HTML injection e XSS não são sinônimos: alterar a estrutura HTML demonstra uma falha de interpretação de dados, mas não comprova necessariamente execução de JavaScript.

### 1.1 Classificação

| Tipo | Característica | Exemplo |
|---|---|---|
| Stored (Persistent) | Entrada persiste e é apresentada posteriormente | Comentário, perfil ou feedback |
| Reflected (Non-Persistent) | Entrada retorna na resposta de uma requisição | Resultado de pesquisa |
| DOM-based | JavaScript propaga dados não confiáveis até um sink perigoso | Fragmento da URL atribuído a innerHTML |

Stored e reflected descrevem persistência/entrega; DOM-based descreve o mecanismo de execução. As categorias podem se sobrepor. Dados vindos de uma API ou localStorage podem originar DOM XSS persistente.

```mermaid
sequenceDiagram
    participant U as Usuário
    participant S as Servidor
    participant B as Banco
    participant N as Navegador
    U->>S: Envia conteúdo
    S->>B: Armazena conteúdo
    N->>S: Solicita página posteriormente
    S->>B: Consulta conteúdo
    B-->>S: Conteúdo armazenado
    S-->>N: Resposta com renderização insegura
    Note over N: Possível execução de código
```

```mermaid
sequenceDiagram
    participant N as Navegador
    participant S as Servidor
    N->>S: Requisição com entrada de teste
    S-->>N: Resposta contendo entrada
    Note over N: Parser interpreta a resposta
```

```mermaid
flowchart LR
    A[URL ou armazenamento local] --> B[JavaScript]
    B --> C[Sink que interpreta HTML]
    C --> D[DOM alterado]
    D --> E[Possível execução]
```

## 2. Laboratório local reproduzível

O laboratório abaixo contém versões vulneráveis e corrigidas de três fluxos. Usa exclusivamente a biblioteca padrão do Python. Não possui autenticação, cookies de sessão, coleta de dados ou comunicação externa. O armazenamento é em memória e desaparece ao reiniciar o servidor.

Salve como `lab.py`:

```python
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit, parse_qs
from html import escape

comments = []

class Handler(BaseHTTPRequestHandler):
    def respond(self, body, status=200):
        data = ('<!doctype html><meta charset="utf-8">'
                '<title>XSS lab</title>' + body).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlsplit(self.path)
        q = parse_qs(url.query).get('q', [''])[0]
        if url.path in ('/reflected', '/reflected-safe'):
            value = escape(q) if url.path.endswith('-safe') else q
            self.respond(f'<h1>Pesquisa</h1><p>{value}</p>')
        elif url.path in ('/stored', '/stored-safe'):
            safe = url.path.endswith('-safe')
            items = ''.join('<li>' + (escape(c) if safe else c) + '</li>'
                            for c in comments)
            self.respond('<form method="post" action="/stored">'
                         '<input name="comment"><button>Adicionar</button>'
                         '</form><ul>' + items + '</ul>')
        elif url.path in ('/dom', '/dom-safe'):
            prop = 'textContent' if url.path.endswith('-safe') else 'innerHTML'
            self.respond('<h1>DOM lab</h1><div id="out"></div>'
                         '<script>const value = decodeURIComponent(location.hash.slice(1));'
                         f'document.getElementById("out").{prop} = value;</script>')
        else:
            self.respond('<a href="/reflected">Reflected</a> | '
                         '<a href="/stored">Stored</a> | <a href="/dom">DOM</a>')

    def do_POST(self):
        if self.path != '/stored':
            self.respond('Not found', 404)
            return
        length = int(self.headers.get('Content-Length', '0'))
        if not 0 <= length <= 4096:
            self.respond('Invalid length', 400)
            return
        data = parse_qs(self.rfile.read(length).decode('utf-8'))
        comments.append(data.get('comment', [''])[0])
        self.send_response(303)
        self.send_header('Location', '/stored')
        self.end_headers()

HTTPServer(('127.0.0.1', 8000), Handler).serve_forever()
```

```bash
python3 lab.py
```

Não exponha esse servidor à rede. Abra `http://127.0.0.1:8000` em um perfil de navegador dedicado ao laboratório.

### 2.1 Reflected XSS

Comece com um marcador simples: `CWES_MARKER_42`. Inspecione a resposta HTTP:

```bash
curl -sG 'http://127.0.0.1:8000/reflected' --data-urlencode 'q=CWES_MARKER_42'
```

Teste a interpretação HTML com `<b>CWES_MARKER_42</b>`. No laboratório, uma PoC de execução pode ser `<script>alert(window.origin)</script>`. O alerta mostra a origem, não a URL completa. Para o exemplo local, construa a URL pelo console usando apenas o valor de demonstração:

```javascript
const url = new URL('http://127.0.0.1:8000/reflected');
url.searchParams.set('q', '<script>alert(window.origin)</script>');
console.log(url.href);
```

Abra a URL gerada. Compare com `/reflected-safe` usando o mesmo parâmetro. Curl demonstra a resposta, mas não executa JavaScript; a confirmação de execução requer um navegador.

### 2.2 Stored XSS

No formulário `/stored`, insira `<script>alert("CWES-LAB")</script>` e abra novamente a página. A execução pode ocorrer em visitas posteriores, sem reenviar o formulário. Compare com `/stored-safe`, onde o conteúdo é apresentado como texto.

```bash
curl -s -X POST 'http://127.0.0.1:8000/stored' \
  --data-urlencode 'comment=<b>CWES_MARKER_42</b>'
curl -s 'http://127.0.0.1:8000/stored-safe'
```

O POST retorna 303; o navegador segue o redirecionamento. O armazenamento em si não executa código: a falha está no modo como a informação é consumida posteriormente.

### 2.3 DOM XSS

No laboratório, visite `/dom#CWES_MARKER_42`. Observe DevTools > Elements e compare com View Source. O fragmento não integra a requisição HTTP normal; scripts podem, entretanto, lê-lo e transmiti-lo posteriormente.

No console do laboratório:

```javascript
location.hash = encodeURIComponent('<b>CWES_MARKER_42</b>');
location.reload();
```

Para confirmar execução local, use a entrada de demonstração `<img src="x" onerror="alert(1)">` no fragmento (codifique com `encodeURIComponent`). O elemento script inserido por innerHTML normalmente não executa, mas event handlers podem executar. Compare com `/dom-safe`.

A ausência de uma nova requisição na aba Network indica processamento client-side, não comprova XSS por si só. Uma mudança apenas de fragmento também pode não provocar nova navegação; neste laboratório é necessário recarregar porque o script roda na inicialização.

## 3. Source, transformação e sink

Source é a origem do dado controlável; sink é o ponto que o consome. Transformações intermediárias precisam ser consideradas. Decodificar uma string não a sanitiza.

| Sources frequentes | Observações |
|---|---|
| location.search / location.hash | Query e fragmento |
| document.URL / document.referrer | Informações de navegação |
| input.value | Entrada de formulário |
| localStorage / sessionStorage | Dados persistidos no cliente |
| message event | Exige validação de origem e estrutura |
| Respostas JSON | Dados vindos do backend não são automaticamente confiáveis |

| Sink | Risco |
|---|---|
| innerHTML / outerHTML | Interpretação de markup |
| insertAdjacentHTML | Interpretação de markup |
| document.write / writeln | Inserção no parser HTML |
| eval / Function | Interpretação de código JavaScript |
| setTimeout com string | Interpretação de código |
| jQuery .html(), .append(), .after() etc. | Depende do argumento e da versão |
| Atributos de eventos e URLs | Depende do contexto e do elemento |

`document.domain` não é um sink HTML equivalente a innerHTML; é uma API legada relacionada a restrições de origem. `createElement` também não é universalmente seguro se o nome ou comportamento do elemento for controlado pelo usuário.

### 3.1 Exemplo original: lista de tarefas

```javascript
var pos = document.URL.indexOf('task=');
var task = document.URL.substring(pos + 5, document.URL.length);
document.getElementById('todo').innerHTML =
    '<b>Next Task:</b> ' + decodeURIComponent(task);
```

Problemas: parsing frágil, ausência de tratamento quando `task=` não existe, possível URIError e interpretação HTML. Para uma query string, prefira:

```javascript
const task = new URLSearchParams(location.search).get('task') ?? '';
const todo = document.getElementById('todo');
const label = document.createElement('b');
label.textContent = 'Next Task: ';
todo.replaceChildren(label, document.createTextNode(task));
```

Para um fragmento no formato `#task=...`, use `new URLSearchParams(location.hash.slice(1))`. URLSearchParams já decodifica os valores; não aplique decodeURIComponent novamente sem necessidade.

```mermaid
flowchart TD
    A[Source: parâmetro task] --> B[Parsing da URL]
    B --> C{Como renderizar?}
    C -->|innerHTML| D[Parser HTML]
    C -->|createTextNode| E[Nó de texto]
    D --> F[Possível execução]
    E --> G[Conteúdo literal]
```

## 4. Metodologia de descoberta e validação

1. Identifique entradas e superfícies de renderização: formulários, pesquisa, comentários, nomes, feedbacks e componentes dinâmicos.
2. Use um marcador único e observe a resposta HTTP e o DOM final.
3. Determine o contexto: texto HTML, atributo, JavaScript, URL ou CSS.
4. Rastreie transformações: decoding, templates, sanitização, parsing e renderizações subsequentes.
5. Em laboratório, confirme execução com um efeito local inofensivo.
6. Compare com uma versão corrigida e registre as evidências.
7. Avalie alcance, persistência, usuários afetados e controles efetivos.

### 4.1 Burp Suite, ZAP e DevTools

- Proxy: capture a requisição e compare a resposta com o DOM renderizado.
- Repeater/Requester: reproduza um caso por vez e observe mudanças no contexto.
- DevTools Network: examine requests, responses e políticas de segurança.
- DevTools Elements: examine a árvore DOM após execução.
- DevTools Sources/Debugger: acompanhe o fluxo de dados e use breakpoints para localizar a atribuição.
- ZAP passive scan: auxilia na observação de tráfego, mas não confirma todos os casos.

### 4.2 Automated discovery

As anotações originais citavam XSStrike, BruteXSS e XSSer. São ferramentas de apoio à descoberta em escopo autorizado; versões, opções e manutenção variam. Resultados precisam de confirmação manual, e ausência de alertas não prova segurança. Não execute ferramentas de terceiros sem revisar sua procedência e dependências.

```mermaid
flowchart TD
    A[Marcador de teste] --> B{Onde aparece?}
    B -->|Resposta HTTP| C[Examinar contexto no servidor]
    B -->|Somente no DOM| D[Examinar JavaScript]
    B -->|Não aparece| E[Investigar outro fluxo]
    C --> F[Validar interpretação]
    D --> F
    F --> G{Execução comprovada?}
    G -->|Sim| H[Documentar XSS]
    G -->|Não| I[Registrar hipótese ou HTML injection]
```

### 4.3 Code review

Exemplo de busca local de pontos de atenção em um repositório próprio:

```bash
rg -n 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|dangerouslySetInnerHTML|\beval\(' src app components
```

Ajuste os diretórios conforme o projeto. Isso é triagem, não uma prova de vulnerabilidade. Rastreie a origem da variável, as chamadas intermediárias, controles de confiança e contexto final. Ferramentas SAST podem produzir falsos positivos e falsos negativos.

## 5. Impacto: defacement, phishing e sessões

### 5.1 Defacement

Uma execução de JavaScript pode modificar a interface sem alterar os arquivos no servidor. Em stored XSS, a alteração pode reaparecer a cada visualização. Para demonstrar impacto visual no laboratório, execute no console da sua própria página:

```javascript
const banner = document.createElement('p');
banner.textContent = 'CWES LAB — demonstração de integridade visual';
banner.style.backgroundColor = '#ffe8a3';
document.body.prepend(banner);
document.title = 'CWES — laboratório';
```

Isso demonstra o efeito visual, não comprova sozinho que existe um vetor de injeção. A prova da vulnerabilidade deve ser vinculada à entrada controlável.

### 5.2 Phishing por manipulação do DOM

A capacidade de modificar uma página confiável pode levar usuários a interagir com controles falsos. Uma simulação de segurança deve utilizar dados fictícios, aprovação formal e não coletar senhas reais. Para ilustrar a possibilidade de inserção de interface, sem imitar uma página de login ou capturar dados:

```javascript
const notice = document.createElement('section');
notice.textContent = 'SIMULAÇÃO: conteúdo não autorizado inserido no DOM';
const button = document.createElement('button');
button.textContent = 'Confirmar demonstração';
button.addEventListener('click', () => console.log('CWES: clique de teste'));
notice.append(button);
document.body.prepend(notice);
```

O exemplo não envia informações nem cria formulários de autenticação. Os trechos originais de captura de credenciais, servidores coletores e redirecionamento dissimulado não foram mantidos. O objetivo pedagógico é entender o risco de quebra de confiança e como mitigá-lo.

### 5.3 Session Hijacking e ações na sessão

Se um identificador de sessão for acessível a código não confiável, sua exposição pode comprometer a sessão. Mesmo com HttpOnly, um script que execute na origem da aplicação pode interagir com funcionalidades disponíveis ao usuário, pois o navegador continua incluindo cookies aplicáveis nas requisições.

```mermaid
flowchart TD
    A[XSS confirmado] --> B{Cookie HttpOnly?}
    B -->|Sim| C[Leitura direta do cookie bloqueada]
    B -->|Não| D[Possibilidade de exposição do cookie]
    C --> E[Outras ações na origem ainda podem ser possíveis]
    D --> E
    E --> F[Avaliar autorização e controles de sessão]
```

| Controle | Protege contra | Não resolve |
|---|---|---|
| HttpOnly | Leitura direta do cookie por JavaScript | Execução XSS e ações autenticadas |
| Secure | Envio do cookie por transporte inseguro (com particularidades locais) | XSS |
| SameSite | Parte dos cenários cross-site | Ações same-origin de XSS |
| Expiração e rotação | Redução da janela de abuso | Injeção de script |
| Reautenticação | Redução de impacto em ações críticas | Toda possibilidade de abuso |

Para verificar flags, inspecione `Set-Cookie` no proxy e o painel Application/Storage do navegador usando apenas contas de teste. Não registre valores de tokens no relatório. Os exemplos originais de exfiltração de cookies e carregamento remoto de scripts foram substituídos por análise defensiva e PoCs locais.

## 6. Prevenção e desenvolvimento seguro

### 6.1 Context-aware output encoding

A defesa depende do contexto de interpretação, não apenas de remover caracteres da entrada.

| Contexto | Abordagem recomendada |
|---|---|
| Texto HTML | Autoescaping do template ou textContent |
| Atributo HTML comum | Valor entre aspas e escaping contextual; nome fixo e seguro |
| URL | Parsing, allowlist de esquemas/destinos e escaping apropriado |
| JavaScript | Evitar interpolação direta; usar dados serializados com mecanismo adequado ao contexto |
| CSS | Evitar CSS arbitrário; selecionar valores de uma allowlist |
| HTML rico | Sanitizador HTML mantido e configurado conforme necessidade |

Não aplique encoding indiscriminado em todos os pontos: isso pode gerar double encoding e corromper dados. Valide o domínio da entrada no backend e proteja a saída quando o dado for renderizado.

### 6.2 Python e templates

```python
from html import escape

comment = '<b>Exemplo</b>'
print(f'<p>{escape(comment)}</p>')
# <p>&lt;b&gt;Exemplo&lt;/b&gt;</p>
```

Em Jinja2, configure autoescape para templates HTML. Evite `|safe` para entrada não confiável. `html.escape` não é uma solução universal para interpolação em JavaScript, CSS ou URLs.

FastAPI e Pydantic validam contratos e tipos, mas uma string válida não é necessariamente segura para renderização HTML. Uma resposta JSON não elimina o risco se o frontend a atribuir a innerHTML.

### 6.3 React e Next.js

```tsx
// Renderização de texto: React trata a string como dado.
export function Feedback({ content }: { content: string }) {
  return <p>{content}</p>;
}
```

```tsx
// Ponto de atenção: interpretação direta de HTML.
export function UnsafeFeedback({ content }: { content: string }) {
  return <div dangerouslySetInnerHTML={{ __html: content }} />;
}
```

Se o requisito exigir rich text, empregue sanitização específica. Exemplo para componente client-side com DOMPurify instalado:

```tsx
'use client';
import DOMPurify from 'dompurify';

export function RichText({ content }: { content: string }) {
  const clean = DOMPurify.sanitize(content, {
    ALLOWED_TAGS: ['p', 'b', 'strong', 'i', 'em', 'ul', 'li'],
    ALLOWED_ATTR: [],
  });
  return <div dangerouslySetInnerHTML={{ __html: clean }} />;
}
```

A integração com SSR exige atenção: DOMPurify precisa de um ambiente DOM adequado; um Client Component do Next.js ainda pode ser pré-renderizado no servidor. Use uma integração SSR compatível e mantida ou renderize o componente exclusivamente no cliente conforme a arquitetura. A amostra acima pressupõe execução no navegador. Não modifique o HTML sanitizado com concatenações inseguras posteriormente.

### 6.4 URLs e mensagens cross-origin

```javascript
function safeLink(raw) {
  const url = new URL(raw, location.origin);
  if (url.protocol !== 'https:' || url.origin !== 'https://docs.example.com') {
    throw new Error('URL não permitida');
  }
  return url.href;
}
```

```javascript
window.addEventListener('message', (event) => {
  if (event.origin !== 'https://trusted.example.com') return;
  if (event.source !== expectedFrame.contentWindow) return;
  if (typeof event.data?.label !== 'string') return;
  document.getElementById('label').textContent = event.data.label;
});
```

No segundo exemplo, `expectedFrame` representa uma referência previamente obtida para o iframe confiável. Em uma implementação real, também valide a estrutura completa da mensagem e o protocolo da aplicação.

### 6.5 Content Security Policy (CSP)

CSP é defesa em profundidade. Prefira políticas restritivas adaptadas à aplicação, com nonces únicos por resposta ou hashes de scripts confiáveis quando necessário. Exemplo ilustrativo para uma página simples:

```http
Content-Security-Policy: default-src 'none'; script-src 'nonce-VALOR_ALEATORIO_POR_RESPOSTA'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'
```

```html
<script nonce="VALOR_ALEATORIO_POR_RESPOSTA" src="/app.js"></script>
```

O valor acima é apenas um placeholder. Gere um nonce criptograficamente aleatório no servidor a cada resposta e aplique-o somente aos scripts autorizados. Não copie essa política diretamente para uma aplicação Next.js sem avaliar SSR, assets e integrações. `script-src 'self'` isoladamente pode ser insuficiente. Evite `unsafe-inline` e `unsafe-eval` quando possível. Use Report-Only para avaliar compatibilidade antes da aplicação efetiva; esse modo não bloqueia execução.

Trusted Types pode restringir atribuições a determinados sinks DOM em navegadores compatíveis. Exemplo de diretiva: `require-trusted-types-for 'script'`. Uma política Trusted Types precisa transformar dados de maneira realmente segura; não basta encapsular strings arbitrárias.

### 6.6 Cabeçalhos e cookies

```http
Content-Type: text/html; charset=utf-8
X-Content-Type-Options: nosniff
Set-Cookie: session=EXEMPLO_FICTICIO; Path=/; Secure; HttpOnly; SameSite=Lax
```

`Content-Type` descreve a representação; `nosniff` é outro cabeçalho. HTTPS e cookies seguros reduzem riscos específicos, mas não corrigem XSS. O antigo `X-XSS-Protection` é obsoleto e não deve ser tratado como defesa moderna.

```mermaid
flowchart LR
    A[Validação de entrada] --> B[Processamento e armazenamento]
    B --> C[Encoding contextual ou sanitização]
    C --> D[Safe sink]
    D --> E[Navegador]
    F[CSP e Trusted Types] -.-> E
    G[Cookies e autorização] -.-> E
```

## 7. Testes de regressão

Um teste útil confirma que conteúdo controlado aparece como texto e não cria elementos inesperados. Exemplo com Playwright, apontando para o laboratório local em execução:

```typescript
import { test, expect } from '@playwright/test';

test('reflected safe renderiza texto literal', async ({ page }) => {
  const url = new URL('http://127.0.0.1:8000/reflected-safe');
  url.searchParams.set('q', '<b>CWES_MARKER_42</b>');
  await page.goto(url.href);
  await expect(page.locator('p')).toHaveText('<b>CWES_MARKER_42</b>');
  await expect(page.locator('p b')).toHaveCount(0);
});

test('DOM safe não interpreta markup', async ({ page }) => {
  const input = '<img src="x" onerror="alert(1)">';
  await page.goto('http://127.0.0.1:8000/dom-safe#' + encodeURIComponent(input));
  await expect(page.locator('#out')).toHaveText(input);
  await expect(page.locator('#out img')).toHaveCount(0);
});
```

Inclua regressões específicas para cada fluxo corrigido, inclusive conteúdo persistente, renderizações após navegação client-side e diferentes componentes que consomem a mesma API.

## 8. Troubleshooting

| Sintoma | Hipótese a verificar |
|---|---|
| Marcador não aparece no HTML inicial | Renderização dinâmica ou outra rota |
| Marcador aparece como texto literal | Output encoding ou safe sink |
| HTML muda, mas alerta não executa | HTML injection, contexto inadequado ou política de segurança |
| Script inserido com innerHTML não executa | Comportamento do parser; não implica segurança do sink |
| Console informa violação de CSP | Política de segurança bloqueou determinada execução |
| Não há nova request HTTP | Alteração local do DOM ou fragmento |
| Scanner reporta XSS sem demonstração | Verificar contexto e execução; possível falso positivo |
| Página apresenta URIError | Decoding inválido ou duplicado |
| Cookie não aparece em document.cookie | Possível HttpOnly, escopo ou ausência do cookie |

## 9. Relatório de vulnerabilidade

Modelo para um achado confirmado no laboratório:

- Título: DOM-based XSS no componente de tarefas.
- CWE: CWE-79.
- Componente: renderização da tarefa.
- Source: parâmetro `task`.
- Sink: atribuição a `innerHTML`.
- Evidência: trecho do código, entrada de teste e efeito local no navegador.
- Impacto: execução no contexto da origem, condicionada aos controles existentes.
- Correção: parsing apropriado e uso de textContent/createTextNode.
- Reteste: mesma entrada aparece literalmente, sem novos elementos interpretados.

Não atribua automaticamente criticidade alta a todo stored XSS. Considere privilégios, exposição, necessidade de interação e consequências demonstráveis; use a metodologia de severidade definida pelo projeto.

## 10. Cheat sheet

| Objetivo | Recurso |
|---|---|
| Identificar fluxo | Source → transformação → sink |
| Comparar resposta e DOM | Proxy, View Source, DevTools Elements |
| Testar texto | `CWES_MARKER_42` |
| Testar HTML no lab | `<b>CWES_MARKER_42</b>` |
| Confirmar execução local | `alert(1)` |
| Renderizar texto | `element.textContent = value` |
| Construir texto e elementos | `createTextNode`, `createElement` com nomes fixos |
| Ler query | `new URLSearchParams(location.search)` |
| Ler fragmento | `location.hash.slice(1)` |
| Sanitizar HTML rico | DOMPurify com configuração adequada |
| Identificar sink React | `dangerouslySetInnerHTML` |
| Inspecionar proteção de sessão | `Set-Cookie`, flags, escopo |

## 11. Questões de revisão

1. Por que stored e DOM-based podem coexistir?
2. Um retorno HTTP 200 contendo o marcador comprova XSS?
3. Por que uma tag script inserida via innerHTML pode não executar?
4. Por que o fragmento da URL não aparece normalmente no proxy?
5. Qual é a diferença entre encoding e sanitização?
6. Pydantic impede XSS em strings válidas?
7. React impede todos os tipos de XSS?
8. HttpOnly impede ações autenticadas iniciadas por XSS?
9. Qual é a diferença entre CSP Report-Only e CSP efetiva?
10. O que um teste de regressão deve verificar além do texto exibido?

### Gabarito

1. Persistência descreve entrega; DOM-based descreve processamento no cliente.
2. Não. É necessário avaliar o contexto e confirmar interpretação/execução.
3. O parser de fragmentos HTML não executa normalmente esses elementos; outros mecanismos ainda podem executar código.
4. Fragmentos são tratados pelo cliente, embora código possa transmiti-los posteriormente.
5. Encoding representa dados de forma apropriada a um contexto; sanitização remove ou transforma construções não permitidas.
6. Não. Validação de tipos não substitui proteção de saída.
7. Não. Escape hatches, URLs e outras APIs podem introduzir risco.
8. Não. O navegador ainda pode enviar cookies aplicáveis.
9. Report-Only observa e reporta violações; a política efetiva pode bloqueá-las.
10. Que o valor não se transforma em markup ativo e que o fluxo legítimo continua funcionando.

## 12. Referências

- [OWASP — Cross Site Scripting Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html)
- [OWASP — DOM based XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)
- [MDN — innerHTML](https://developer.mozilla.org/en-US/docs/Web/API/Element/innerHTML)
- [MDN — Cross-site scripting](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/XSS)
- [MDN — CSP implementation](https://developer.mozilla.org/en-US/docs/Web/Security/Practical_implementation_guides/CSP)

> Revisão editorial: os tópicos de classificação, fontes e sinks, descoberta, defacement, phishing, sessões e prevenção derivam das anotações originais. A estrutura, laboratório, exemplos de correção, diagramas e exercícios são complementos desta revisão. Os exemplos não reproduzem as máquinas HTB originais.
