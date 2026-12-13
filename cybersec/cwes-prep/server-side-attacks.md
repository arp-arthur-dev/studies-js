# Server-Side Attacks — CWES

> Material de estudo para Obsidian. Revisão expandida das anotações de `12-server-side-attacks.md`. Os laboratórios usam dados fictícios e serviços locais deliberadamente vulneráveis; não devem ser publicados. As referências externas fundamentam os conceitos, não são reproduções de exploits históricos.

## 1. Introdução: onde está a fronteira de confiança?

Quando estudamos XSS, acompanhamos dados até o navegador, onde o HTML ou JavaScript pode ser interpretado. Neste capítulo, acompanharemos dados até componentes executados no servidor. Isso não significa que todo ataque server-side ocorra no processo do webserver: frequentemente a API encaminha uma tarefa para um worker, um conversor ou um serviço de integração que possui sua própria identidade e permissões.

O elemento comum aos quatro assuntos deste capítulo é a delegação de uma capacidade. Uma aplicação permite ao usuário escolher uma imagem, preencher um e-mail ou personalizar um relatório. Para implementar essa funcionalidade, o servidor usa um cliente HTTP, uma linguagem de template ou um processador XML. O problema aparece quando o controle sobre o dado permite interferir nas decisões que deveriam pertencer exclusivamente à aplicação.

```mermaid
flowchart TD
    A[Entrada não confiável] --> B[Aplicação]
    B --> C[Cliente HTTP]
    B --> D[Template engine]
    B --> E[Processador SSI]
    B --> F[Processador XSLT]
    C --> G[Destino não autorizado]
    D --> H[Expressão não prevista]
    E --> I[Diretiva não prevista]
    F --> J[Transformação não prevista]
```

| Classe | O que passa a ser controlável | CWE relacionada |
|---|---|---|
| SSRF | Destino ou características de uma requisição originada pelo servidor | CWE-918 |
| SSTI | Código-fonte de uma linguagem de templates | CWE-1336 |
| SSI Injection | Diretivas interpretadas pelo servidor HTTP | CWE-97 |
| XSLT Injection | Instruções da transformação ou expressões XPath construídas dinamicamente | CWE-91, dependendo da causa |

A classificação CWE deve representar a causa concreta; não use automaticamente um único identificador para qualquer comportamento relacionado a XML.

## 2. Server-Side Request Forgery (SSRF)

### 2.1 Por que a aplicação faz requisições em nome do usuário?

Imagine uma plataforma que permite cadastrar a URL de um logotipo para compor relatórios. Em vez de deixar o navegador buscar a imagem, a API baixa o arquivo e entrega os bytes ao gerador de PDF. Isso permite armazenar uma cópia, controlar dimensões e gerar documentos mesmo quando o cliente está desconectado.

Mas há uma diferença importante entre buscar uma imagem no navegador e buscá-la pelo backend. O backend pode estar em uma rede privada, possuir conectividade com serviços inacessíveis ao cliente e usar uma identidade de serviço. O destino verá a conexão originada pelo backend, não pelo navegador que iniciou a operação. Uma regra de firewall que permite acesso apenas a partir daquela rede pode, portanto, não distinguir uma requisição legítima de uma requisição induzida por um usuário.

SSRF não é sinônimo de proxy HTTP. Um proxy autorizado existe justamente para buscar recursos segundo uma política. A vulnerabilidade é a possibilidade de usar essa capacidade fora da política prevista.

```mermaid
sequenceDiagram
    participant U as Usuário
    participant A as API de relatórios
    participant P as Provedor permitido
    participant I as Serviço interno fictício
    U->>A: Solicita imagem
    A->>P: Requisição legítima
    P-->>A: Conteúdo da imagem
    U->>A: Fornece outro destino
    A->>I: Requisição fora da política
    I-->>A: Resposta interna
    A-->>U: Resultado ou mensagem genérica
```

### 2.2 Anatomia de uma URL

Considere `https://assets.example.com:443/images/logo.png?size=small#preview`. O esquema indica o tipo de recurso e o protocolo esperado; o hostname identifica o destino lógico; a porta seleciona um serviço; path e query identificam o recurso dentro desse serviço. O fragmento normalmente é tratado pelo cliente e não integra o request target HTTP.

O hostname não é o endereço IP. A resolução DNS ocorre em uma etapa separada e pode retornar múltiplos endereços IPv4 e IPv6. Além disso, o cliente HTTP pode utilizar um proxy, reutilizar conexões ou seguir redirecionamentos. Por isso, validar uma string URL não equivale a validar a conexão efetivamente realizada.

```mermaid
flowchart LR
    U[URL] --> P[Parsing e normalização]
    P --> D[Resolução DNS]
    D --> C[Conexão TCP e TLS]
    C --> H[HTTP]
    H --> R{Redirect?}
    R -->|Sim| P
    R -->|Não| O[Resposta]
```

Um erro comum durante code review é olhar apenas para uma expressão regular aplicada ao hostname. Mesmo quando o parser extrai corretamente o hostname, é necessário decidir quais endereços podem ser conectados e o que acontece quando o servidor remoto responde com um redirect. A validação precisa acompanhar o destino efetivo, não só a representação textual inicial.

### 2.3 Esquemas e capacidades do cliente

| Esquema | Semântica | Consideração de segurança |
|---|---|---|
| `http`, `https` | Requisições HTTP | Método, headers, destino e redirects dependem do código |
| `file` | Referência ao sistema de arquivos | Somente clientes que implementam esse esquema podem abrir arquivos |
| `gopher` | Protocolo legado de acesso a recursos por seletores | Algumas implementações permitem envio de dados ao serviço TCP; desabilitar se desnecessário |

O protocolo HTTP suporta POST, PUT e outros métodos. Se uma aplicação implementa somente `client.get(url)`, o usuário normalmente não consegue trocar o método apenas alterando a URL; essa é uma limitação da implementação, não do protocolo HTTP.

As notas originais apresentam Gopherus e exemplos de comunicação com SMTP, Redis, FastCGI e outros protocolos. A relevância técnica está na diferença entre um cliente limitado a HTTP e um cliente multiprotocolo. A possibilidade de comunicação não implica autenticação bem-sucedida ou capacidade de executar comandos: cada serviço tem gramática, permissões e pré-condições próprias. Gopherus é uma ferramenta legada de construção de URLs; seu runtime e compatibilidade devem ser verificados antes de qualquer uso. Este capítulo não reproduz cadeias de acesso a serviços internos reais.

### 2.4 Encoding em camadas

No exemplo original, uma URL é transportada dentro de um formulário `application/x-www-form-urlencoded`. Existem dois níveis de interpretação: primeiro o parser do formulário recupera o valor do parâmetro; depois o cliente de URL interpreta esse valor. Se uma representação com `%` for tratada no nível incorreto, o valor recebido pode diferir do que o desenvolvedor esperava.

Uma demonstração exclusivamente textual:

```python
from urllib.parse import urlencode, parse_qs

url = 'https://example.com/search?q=hello%20world'
body = urlencode({'url': url})
print(body)
assert parse_qs(body)['url'][0] == url
```

O `%` da URL interna é representado como `%25` no formulário externo. Isso não é uma transformação arbitrária: cada nível tem regras de codificação próprias. De modo semelhante, `Content-Length` de uma mensagem HTTP representa o número de bytes do corpo transmitido, não necessariamente o número de caracteres Unicode.

## 3. SSRF: laboratório HTTP local completo

### 3.1 Contexto e implementação

Vamos simular um serviço de preview que aceita uma URL. Para tornar a PoC segura e determinística, o laboratório disponibiliza apenas dois destinos fictícios em loopback, com portas escolhidas pelo sistema. O cliente vulnerável está deliberadamente autorizado pelo simulador a acessar ambos, embora a regra de negócio permita somente o primeiro. Não existe conexão para outros endereços.

Salve o código abaixo como `lab_ssrf.py`. Execute com Python 3. O exemplo usa somente a biblioteca padrão.

```python
# lab_ssrf.py
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from urllib.request import build_opener, ProxyHandler, HTTPRedirectHandler
from urllib.error import HTTPError

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

@contextmanager
def fixture(message):
    hits = []
    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            hits.append(self.path)
            self.send_response(200)
            self.end_headers()
            self.wfile.write(message.encode())
        def log_message(self, *args):
            pass
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f'http://127.0.0.1:{server.server_port}/preview', hits
    finally:
        server.shutdown()
        server.server_close()
        thread.join()

class Preview:
    def __init__(self, public, internal):
        self.public = public
        # Restrição externa do laboratório, não a política de negócio.
        self.fixtures = {public, internal}
        self.client = build_opener(ProxyHandler({}), NoRedirect())

    def vulnerable(self, url, blind=False):
        if url not in self.fixtures:
            raise ValueError('Destino fora do laboratório')
        with self.client.open(url, timeout=2) as response:
            content = response.read(1024).decode()
        return 'Processado' if blind else content

    def safe(self, source):
        allowed = {'catalog': self.public}
        if source not in allowed:
            raise ValueError('Origem não autorizada')
        return self.vulnerable(allowed[source])

def main():
    with fixture('PUBLIC_LOGO') as (public, public_hits):
        with fixture('INTERNAL_DEMO_ONLY') as (internal, internal_hits):
            service = Preview(public, internal)
            assert service.vulnerable(public) == 'PUBLIC_LOGO'
            print('Normal:', service.vulnerable(public))
            print('PoC:', service.vulnerable(internal))
            print('Blind:', service.vulnerable(internal, blind=True))
            print('Requisições internas observadas:', len(internal_hits))
            assert len(internal_hits) == 2
            before = len(internal_hits)
            try:
                service.safe(internal)
            except ValueError:
                print('Reteste: destino rejeitado')
            else:
                raise AssertionError('Destino interno foi aceito')
            assert len(internal_hits) == before
            assert service.safe('catalog') == 'PUBLIC_LOGO'

if __name__ == '__main__':
    main()
```

Saída esperada:

```text
Normal: PUBLIC_LOGO
PoC: INTERNAL_DEMO_ONLY
Blind: Processado
Requisições internas observadas: 2
Reteste: destino rejeitado
```

### 3.2 Por que a PoC funciona?

A operação de preview deveria selecionar o catálogo público. Entretanto, `vulnerable()` recebe uma URL e a fornece ao cliente HTTP. O destino privado fictício está dentro do conjunto de fixtures permitido pelo ambiente de teste, mas fora da política funcional. Quando alteramos o argumento, a aplicação passa a fazer outra conexão TCP e envia uma requisição GET ao segundo servidor. Este retorna um marcador que não pertence ao catálogo. Esse marcador confirma tanto a requisição quanto a recuperação de conteúdo.

Observe a diferença para uma simples reflexão da URL. Se a aplicação devolvesse a URL original, isso não demonstraria que uma conexão ocorreu. Aqui existem duas evidências independentes: a resposta contém dados exclusivos da fixture interna e o servidor registra a visita.

Na versão corrigida, o cliente fornece um identificador de negócio (`catalog`), e não uma URL arbitrária. A aplicação controla o mapeamento. O teste não se limita a verificar uma mensagem de erro: também verifica que o serviço privado não recebeu nenhuma conexão adicional. Isso é importante porque uma aplicação poderia executar a requisição indevida e somente depois retornar um erro.

### 3.3 Blind SSRF e evidência fora da resposta

No segundo teste, o cliente recebe apenas `Processado`. O conteúdo privado não é devolvido, mas o servidor registra a visita. Esse é o ponto central do Blind SSRF: ausência de conteúdo refletido não significa ausência de efeitos.

Um sistema pode processar uma requisição em uma fila, iniciar uma tarefa ou alterar dados sem retornar conteúdo. Portanto, a criticidade depende do que o destino permite fazer, dos métodos e credenciais utilizados e da identidade do processo. A capacidade de observar o corpo da resposta é apenas uma dimensão do impacto.

```mermaid
sequenceDiagram
    participant T as Teste autorizado
    participant A as API
    participant W as Worker
    participant O as Observador local
    T->>A: Solicitação com URL de teste
    A-->>T: 202 Accepted
    A->>W: Enfileira tarefa
    W->>O: Requisição
    O-->>W: Marcador
    Note over T,O: Evidência registrada fora da resposta original
```

### 3.4 Interpretação de erros, timing e ferramentas

As anotações registram um exercício com FFUF em que as portas 80 e 5000 produziram respostas de mesmo tamanho (52 bytes), com tempos diferentes. Essa observação é uma hipótese sobre o comportamento do backend, não prova isolada de que as portas estejam abertas. Um timeout pode decorrer de filtragem, indisponibilidade, saturação ou resolução DNS; uma recusa pode significar ausência de listener ou rejeição explícita.

Em uma avaliação autorizada, estabeleça controles positivos e negativos conhecidos antes de interpretar diferenças. Compare códigos, conteúdo, exceções e distribuição dos tempos. Um filtro regex remove respostas que correspondem a determinado padrão; não transforma as restantes em resultados confirmados. A ferramenta `ffuf` (não `fuff`) automatiza variações de entrada; Burp Repeater permite examinar uma hipótese por vez. Para monitorar callbacks locais, um pequeno servidor HTTP é frequentemente mais informativo que um listener TCP que não envia uma resposta HTTP válida.

## 4. SSRF em arquiteturas reais

### 4.1 Webhooks e previews assíncronos

Uma plataforma multi-tenant permite configurar webhooks. O endpoint de cadastro valida apenas que o campo é uma URL. A URL é persistida em PostgreSQL. Horas depois, Celery recupera a configuração e entrega uma notificação. O worker pode estar em outra subnet e utilizar permissões diferentes das da API. A validação sintática de Pydantic não responde à pergunta de segurança: este tenant está autorizado a provocar uma conexão para esse destino?

```mermaid
flowchart TD
    A[Cadastro do webhook] --> B[Pydantic: sintaxe]
    B --> C[PostgreSQL]
    C --> D[Celery worker]
    D --> E[Política de egress]
    E --> F[Destino autorizado]
    E --> G[Destino negado]
```

Um desenho robusto concentra a política de destinos em um componente compartilhado e a aplica no instante do envio. A API pode validar cedo para melhorar a experiência; o worker deve repetir a autorização necessária porque o estado da rede e a configuração podem mudar. A fila não torna dados confiáveis.

### 4.2 DNS, redirects e identidade

A defesa precisa levar em conta DNS rebinding, múltiplos endereços, redirecionamentos, proxy e diferenças entre parsers. A causa fundamental dessas classes de falha é validar uma representação e utilizar outra. Resolver um nome para inspecionar seu IP, mas depois pedir a uma biblioteca que resolva novamente o hostname, deixa uma janela entre check e use. Um proxy de egress com política de conexão ou transporte que vincule a conexão ao endereço validado é preferível a validações avulsas.

Quando o produto precisa baixar qualquer imagem pública, uma allowlist fixa de domínios pode não ser viável. Nesse caso, use um fetcher dedicado, política de IPs no momento da conexão, bloqueio de redes internas e especiais em IPv4 e IPv6, redirects revalidados ou desabilitados, limites de tamanho e tempo, controle de métodos e headers e ausência de credenciais implícitas. Não envie tokens do usuário ou da API para destinos externos. Uma função que verifica `ipaddress.is_global` isoladamente não implementa toda essa arquitetura.

### 4.3 Caso real: Microsoft Exchange (CVE-2021-26855)

Em março de 2021, a Microsoft documentou uma SSRF que permitia requisições arbitrárias e autenticação como o servidor Exchange. Outras vulnerabilidades podiam compor cadeias de comprometimento. O ensinamento não é que toda SSRF produz execução remota: nesse produto, a identidade e a confiança entre componentes ampliavam o impacto. O advisory e as atualizações do fabricante são a fonte adequada para verificar versões afetadas. O laboratório anterior demonstra apenas o mecanismo de delegação de requisição, não reproduz essa CVE.

## 5. Server-Side Template Injection (SSTI)

### 5.1 O que uma template engine realmente faz?

Um sistema de relatórios pode ter milhares de documentos com o mesmo layout. Em vez de concatenar HTML em todas as funções, o desenvolvedor escreve um template com campos, laços e condições. A engine recebe o texto do template, reconhece sua gramática e prepara uma representação executável. Durante a renderização, consulta os valores disponíveis no contexto e produz uma string.

Em Jinja, `{{ name }}` imprime uma expressão e `{% ... %}` introduz uma instrução como um laço. Um valor passado para `name` normalmente não é reinterpretado como código de template. Essa propriedade separa o texto fornecido pelo usuário da gramática que a engine interpreta.

```mermaid
flowchart TD
    A[Template confiável] --> B[Lexer e parser]
    B --> C[Representação compilada]
    D[Contexto: dados] --> E[Renderização]
    C --> E
    E --> F[HTML ou texto]
```

SSTI aparece quando a aplicação constrói o próprio código-fonte do template usando dados não confiáveis antes de compilá-lo. O erro é estruturalmente semelhante à concatenação de strings em SQL Injection ou Command Injection. O autoescape pode proteger a saída HTML, mas não impede a avaliação de uma expressão que já foi interpretada pela engine.

### 5.2 Laboratório Jinja: da entrada ao resultado

```bash
python -m venv .venv
source .venv/bin/activate
python -m pip install Jinja2 lxml
```

O sistema fictício oferece uma prévia de e-mail. Para demonstrar a vulnerabilidade, não serão necessárias funções do sistema operacional nem arquivos externos.

```python
# lab_ssti.py
from jinja2 import Environment

env = Environment(autoescape=True)

def vulnerable(name):
    source = '<p>Hello ' + name + '!</p>'
    return env.from_string(source).render()

def safe(name):
    return env.from_string('<p>Hello {{ name }}!</p>').render(name=name)

if __name__ == '__main__':
    print(vulnerable('Arthur'))
    print(vulnerable('{{ 7 * 7 }}'))
    print(safe('{{ 7 * 7 }}'))
    assert vulnerable('{{ 7 * 7 }}') == '<p>Hello 49!</p>'
    assert safe('{{ 7 * 7 }}') == '<p>Hello {{ 7 * 7 }}!</p>'
    assert safe('<b>text</b>') == '<p>Hello &lt;b&gt;text&lt;/b&gt;!</p>'
```

Saída:

```text
<p>Hello Arthur!</p>
<p>Hello 49!</p>
<p>Hello {{ 7 * 7 }}!</p>
```

Com a entrada legítima, o código-fonte construído é `<p>Hello Arthur!</p>`. Não há nenhuma expressão a avaliar. Na segunda execução, o código-fonte é `<p>Hello {{ 7 * 7 }}!</p>`. O lexer encontra os delimitadores; o parser identifica dois operandos e uma multiplicação; durante a renderização o resultado é convertido em texto. Não se trata de um comportamento do navegador: o HTML já contém 49 antes de ser enviado ao cliente.

Na implementação corrigida, o código-fonte é constante. A expressão `{{ name }}` é interpretada, mas o conteúdo de `name` é somente um valor. A engine não executa uma nova etapa de parsing sobre essa string. Essa é a razão pela qual os delimitadores continuam visíveis no resultado.

### 5.3 Autoescape, contexto e informação disponível

O autoescape transforma caracteres que poderiam adquirir significado na saída HTML. Ele atua após o reconhecimento das expressões do template. Por isso a primeira função continua vulnerável mesmo com `autoescape=True`.

Vamos observar como o contexto influencia o que a engine pode acessar, sem recorrer a dados reais:

```python
from jinja2 import Environment

env = Environment(autoescape=True)
context = {'report': {'title': 'Quarterly', 'demo_marker': 'DEMO_ONLY'}}
source = 'Preview: {{ report.demo_marker }}'
assert env.from_string(source).render(**context) == 'Preview: DEMO_ONLY'
```

Se uma aplicação coloca objetos de configuração, serviços ou entidades ORM completas à disposição de templates não confiáveis, aumenta a superfície de métodos, atributos e operações acessíveis. As notas originais estudam introspecção Python, funções nativas e funções PHP. A disponibilidade dessas capacidades varia conforme engine, versão, sandbox e objetos expostos. Uma multiplicação executada não prova acesso a arquivos ou execução de comandos de SO. A PoC deve declarar precisamente qual capacidade foi confirmada.

### 5.4 Identificando a engine

Um erro de parsing é uma pista, pois pode ser provocado por outros componentes. Um teste aritmético que devolve resultado previsível fornece evidência mais forte, sobretudo quando o resultado aparece no corpo HTTP bruto. Compare com uma entrada de controle e com uma expressão diferente.

| Sintaxe de teste | Possível família | Resultado esperado quando avaliada |
|---|---|---|
| `{{ 7 * 7 }}` | Jinja, Twig e outras | 49 |
| `${7*7}` | Mako e algumas linguagens de expressão | 49 |
| `<%= 7 * 7 %>` | ERB ou engines de sintaxe semelhante | 49 |

```mermaid
flowchart TD
    A[Entrada de controle] --> B[Observar resposta HTTP bruta]
    B --> C{Expressão avaliada?}
    C -->|Sim| D[Confirmar com outro cálculo]
    C -->|Não| E[Verificar contexto e possíveis engines]
    E --> F[Sem evidência conclusiva]
    D --> G[Comparar sintaxe e documentação]
```

O pseudocódigo das anotações não era Python executável; este diagrama substitui a árvore de decisão rígida. Não existe uma expressão universal que prove ausência de SSTI. Jinja e Twig compartilham sintaxe, e versões diferentes podem aplicar coerções distintas. Um resultado isolado não identifica inequivocamente a engine.

### 5.5 Twig e outras engines

Twig é uma engine PHP, enquanto Jinja é usada com Python. Ambas possuem expressões, filtros e mecanismos de acesso a atributos, mas a implementação é diferente. Django utiliza seu sistema de templates por padrão e permite configurar outros backends. Flask oferece integração com Jinja; as variáveis globais disponibilizadas pelo framework não são necessariamente iguais às de uma instância isolada.

Exemplo Twig (requer Composer e `twig/twig`):

```php
<?php
require 'vendor/autoload.php';
$twig = new \Twig\Environment(new \Twig\Loader\ArrayLoader([
    'hello' => 'Hello {{ name }}!'
]), ['autoescape' => 'html']);
$name = '{{ 7 * 7 }}';
echo $twig->createTemplate('Hello ' . $name . '!')->render([]), PHP_EOL;
echo $twig->render('hello', ['name' => $name]), PHP_EOL;
```

Esperado: primeiro `Hello 49!`, depois `Hello {{ 7 * 7 }}!`. A concatenação antes de `createTemplate` tem a mesma causa que o exemplo Jinja. Filtros adicionais do Symfony e funções registradas pela aplicação não fazem parte necessariamente da instalação básica de Twig. A documentação de cada versão é essencial para interpretar resultados.

### 5.6 Ferramentas: Tplmap e SSTImap

Tplmap é o projeto histórico citado nas anotações; SSTImap deriva desse trabalho. Consulte o README e `--help` da versão instalada para verificar ambientes suportados e opções. Um scanner pode levantar hipóteses sobre engine e contexto, mas o relatório não substitui uma PoC independente. Recursos de leitura, escrita e execução dependem das capacidades reais do ambiente, e não serão demonstrados contra sistemas externos neste capítulo.

## 6. SSTI avançada: templates editáveis e segunda ordem

Em uma plataforma corporativa, um administrador de tenant pode editar a mensagem de boas-vindas. A API salva uma string, e um worker compila o template no momento de enviar e-mails. O usuário possui autorização para editar uma mensagem, mas não para executar código com a identidade do worker. É uma fronteira diferente da autorização de edição do registro.

```mermaid
sequenceDiagram
    participant U as Editor de tenant
    participant A as API
    participant DB as Banco
    participant W as Worker de e-mail
    U->>A: Edita mensagem
    A->>DB: Persiste texto
    A-->>U: 200 OK
    W->>DB: Recupera mensagem
    W->>W: Compila e renderiza
    Note over W: Aqui ocorre a interpretação perigosa
```

PoC de segunda ordem com persistência SQLite:

```python
# lab_ssti_worker.py
import sqlite3
from jinja2 import Environment

env = Environment(autoescape=True)

def send_preview(db, safe=False):
    message, = db.execute('SELECT body FROM messages WHERE id=1').fetchone()
    if safe:
        return env.from_string('Message: {{ body }}').render(body=message)
    return env.from_string('Message: ' + message).render()

with sqlite3.connect(':memory:') as db:
    db.execute('CREATE TABLE messages (id INTEGER, body TEXT)')
    db.execute('INSERT INTO messages VALUES (?, ?)', (1, '{{ 8 * 8 }}'))
    assert send_preview(db) == 'Message: 64'
    assert send_preview(db, safe=True) == 'Message: {{ 8 * 8 }}'
    print('Worker vulnerável:', send_preview(db))
    print('Worker corrigido:', send_preview(db, safe=True))
```

O INSERT parametrizado está correto e impede SQL Injection nessa operação. Entretanto, isso não impede SSTI posterior. O banco preserva os caracteres como dados e o worker os transforma em instruções. O teste mostra por que a segurança precisa ser avaliada em cada sink, não apenas na entrada inicial.

Se a regra de negócio exige que usuários escrevam templates de verdade, a correção não pode simplesmente transformar toda expressão em texto. Nesse caso, considere uma DSL pequena com placeholders autorizados ou ambiente de templates sandboxed, contexto formado apenas por dados mínimos, limites de CPU e memória, processo separado sem credenciais e atualizações de dependências. A sandbox reduz capacidades, mas não deve ser tratada como garantia absoluta. Limite também tamanho da saída e tempo de renderização.

### 6.1 Caso real: Jira (CVE-2019-11581)

O advisory da Atlassian, publicado em julho de 2019, descreve SSTI em ações de contato com administradores e envio de e-mail em massa no Jira Server/Data Center. O caso é especialmente útil porque o processamento de uma mensagem é uma funcionalidade de negócio perfeitamente normal; não parece, à primeira vista, um interpretador acessível ao usuário. O impacto e as condições variam conforme a versão e as configurações. Consulte o advisory para detalhes de remediação. O exemplo SQLite anterior é didático, não uma reprodução do Jira.

## 7. Server-Side Includes (SSI) Injection

### 7.1 Como SSI se diferencia de uma template engine?

SSI permite que um servidor HTTP processe documentos que, à primeira vista, são HTML estático. Uma diretiva possui a forma `<!--#nome parametro="valor" -->`. Para o navegador, essa construção se parece com um comentário HTML; para um servidor configurado com um filtro SSI, ela pode ser uma instrução a executar antes da entrega.

Isso explica por que devemos observar duas versões do documento: o arquivo armazenado e os bytes recebidos via HTTP. A diretiva pode existir no primeiro, mas ser substituída por conteúdo no segundo. Extensões `.shtml`, `.shtm` e `.stm` são convenções, não provas; o Apache pode aplicar um filtro a outros tipos de arquivo.

```mermaid
flowchart LR
    A[Arquivo HTML] --> B{Filtro SSI ativo?}
    B -->|Não| C[Comentário literal no HTTP]
    B -->|Sim| D[Interpretar diretivas]
    D --> E[Resposta com resultado]
```

| Diretiva | Função | Limitações importantes |
|---|---|---|
| `echo` | Exibe variável SSI | Contexto e encoding dependem da configuração |
| `config` | Ajusta apresentação e mensagens | Não é necessariamente configuração global do servidor |
| `include` | Inclui outro recurso | `virtual` usa subrequest; não equivale simplesmente a caminho de disco |
| `printenv` | Exibe variáveis disponíveis | Pode expor dados internos |
| `exec` | Invoca execução configurada | Depende do módulo CGI e das opções do servidor |

### 7.2 Laboratório Apache real (opcional)

Se você tiver Apache 2.4 em um ambiente isolado, crie um virtual host de laboratório que escute somente em loopback. O fragmento abaixo é ilustrativo e pressupõe `mod_include`, `mod_mime` e `mod_authz_core` habilitados; adapte os caminhos à instalação. Não habilite processamento SSI em pastas de uploads de produção.

```apache
Listen 127.0.0.1:8088
<VirtualHost 127.0.0.1:8088>
    DocumentRoot /var/www/ssi-lab
    <Directory /var/www/ssi-lab>
        Require all granted
        AllowOverride None
        Options IncludesNOEXEC
        AddType text/html .shtml
        AddOutputFilter INCLUDES .shtml
    </Directory>
</VirtualHost>
```

Arquivo estático `demo.shtml`:

```html
<p>Document: <!--#echo var="DOCUMENT_NAME" --></p>
```

Ao acessar `http://127.0.0.1:8088/demo.shtml`, espera-se que o servidor substitua a diretiva pelo nome do documento. O mesmo conteúdo salvo em `demo.html` não será processado por essa regra específica. Compare os corpos HTTP usando curl. Esse teste comprova a configuração SSI; por si só não comprova uma injection.

### 7.3 Código vulnerável e PoC de geração de página

Imagine um gerador de páginas de status que escreve um título recebido do usuário em um arquivo `.shtml`. O desenvolvedor trata a string como HTML, mas o servidor posteriormente a processa também como SSI. A vulnerabilidade depende dessa segunda etapa.

```python
# lab_ssi_source.py
from html import escape
from pathlib import Path
from tempfile import TemporaryDirectory

def generate(title, safe=False):
    return '<h1>' + (escape(title) if safe else title) + '</h1>'

poc = '<!--#echo var="DOCUMENT_NAME" -->'
with TemporaryDirectory() as directory:
    root = Path(directory)
    (root / 'demo.shtml').write_text(generate(poc), encoding='utf-8')
    (root / 'safe.shtml').write_text(generate(poc, True), encoding='utf-8')
    assert '<!--#echo' in (root / 'demo.shtml').read_text()
    assert '<!--#echo' not in (root / 'safe.shtml').read_text()
    print(generate(poc))
    print(generate(poc, True))
```

A saída vulnerável contém um delimitador SSI literal. Se for servida pelo virtual host acima, o filtro pode avaliá-lo e revelar o nome do arquivo. A saída corrigida contém `&lt;!--#echo ... --&gt;`, que não constitui a diretiva SSI literal reconhecida pelo filtro. No navegador ela é exibida como texto. Este exemplo demonstra a geração de código-fonte; o teste Python não executa Apache. Para o reteste completo, sirva as duas páginas no virtual host e compare os resultados.

A solução mais robusta é impedir que arquivos gerados a partir de conteúdo não confiável sejam processados por SSI. O escaping é útil em um contexto HTML textual específico, mas não deve substituir uma configuração que desabilite o interpretador onde não é necessário. `IncludesNOEXEC` desabilita a diretiva `exec`, mas não remove todas as outras capacidades SSI. Limite igualmente inclusões, subrequests e permissões do processo.

### 7.4 SSI em sistemas modernos: publicação de conteúdo

SSI é frequentemente associado a aplicações antigas, mas o problema de fronteira continua relevante. Um CMS pode gerar arquivos estáticos, copiá-los para uma CDN ou publicá-los em um diretório servido por Apache. A equipe do CMS pode presumir que a saída é inerte, enquanto a equipe de infraestrutura configura filtros de conteúdo no servidor. A vulnerabilidade está na composição das duas decisões.

Uma análise white-box precisa examinar tanto o produtor quanto o consumidor do arquivo. Localize os lugares em que o conteúdo é gravado, as extensões escolhidas, as configurações efetivamente carregadas e os módulos aplicáveis. Verifique se a aplicação compartilha diretórios com arquivos de configuração ou documentos que podem ser interpretados. O simples fato de o CMS escapar HTML em uma prévia não prova que a versão publicada passe pelo mesmo processo.

## 8. XSLT Server-Side Injection

### 8.1 XML, XPath e XSLT: três tecnologias diferentes

XML descreve dados estruturados. XPath permite selecionar nós e calcular expressões sobre uma árvore. XSLT descreve como transformar uma árvore de entrada em outra representação, que pode ser XML, HTML ou texto. Entender as três tecnologias separadamente torna mais fácil identificar onde a injection acontece.

Considere um catálogo de frutas, como nas anotações originais:

```xml
<fruits>
  <fruit><name>Apple</name><color>Red</color><size>Medium</size></fruit>
  <fruit><name>Banana</name><color>Yellow</color><size>Medium</size></fruit>
  <fruit><name>Strawberry</name><color>Red</color><size>Small</size></fruit>
</fruits>
```

Um XPath como `/fruits/fruit/name` seleciona os elementos `name` das frutas. Já `/fruits/fruit[size='Medium']` seleciona os elementos `fruit` que satisfazem a condição. XSLT utiliza essas expressões para navegar pelos dados e definir a saída.

```xml
<?xml version="1.0"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="text"/>
  <xsl:template match="/fruits">
    <xsl:text>Fruits of medium size:&#10;</xsl:text>
    <xsl:for-each select="fruit[size='Medium']">
      <xsl:sort select="color" order="descending"/>
      <xsl:value-of select="name"/>
      <xsl:text> (</xsl:text><xsl:value-of select="color"/>
      <xsl:text>)&#10;</xsl:text>
    </xsl:for-each>
  </xsl:template>
</xsl:stylesheet>
```

A instrução `xsl:template` define a regra que será aplicada ao nó correspondente. `xsl:for-each` altera o contexto para cada fruta selecionada. Isso explica por que `select="name"` funciona dentro do laço sem repetir o caminho completo. `xsl:sort` define a ordem e `xsl:text` torna explícitos os espaços e quebras de linha. Uma alternativa ao predicado é usar `xsl:if test="size = 'Medium'"` dentro de um laço que percorra todas as frutas.

Saída esperada:

```text
Fruits of medium size:
Banana (Yellow)
Apple (Red)
```

```mermaid
flowchart LR
    A[XML de entrada] --> C[Processador XSLT]
    B[Stylesheet confiável] --> C
    D[Parâmetros de dados] --> C
    C --> E[Documento resultante]
```

### 8.2 Onde nasce a vulnerabilidade?

Há duas situações que merecem ser distinguidas. Na primeira, a aplicação concatena dados diretamente ao stylesheet, permitindo que o usuário introduza elementos ou atributos XSLT. Na segunda, o stylesheet é fixo, mas uma expressão XPath é construída a partir de texto não confiável. Ambas envolvem interpretação, porém os sinks e as correções podem ser diferentes.

Uma entrada que simplesmente produz um XML malformado não comprova que instruções XSLT sejam avaliadas. Pode indicar uma falha na construção do documento ou um erro de parsing anterior à transformação. Para provar a execução de uma instrução, é necessário demonstrar um efeito que dependa da semântica do processador.

### 8.3 PoC: geração dinâmica de relatórios

O sistema fictício permite personalizar o título de um relatório. Em uma implementação vulnerável, a aplicação insere o título dentro do stylesheet. Usaremos um processador XSLT real, `lxml`, que se apoia em libxslt. Neste laboratório, acesso a arquivos e rede durante a transformação é desabilitado.

```python
# lab_xslt.py
from lxml import etree

PREFIX = '''<xsl:stylesheet version="1.0"
 xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
 <xsl:output method="text"/>
 <xsl:template match="/">Title: '''
SUFFIX = '</xsl:template></xsl:stylesheet>'
SAFE = '''<xsl:stylesheet version="1.0"
 xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
 <xsl:output method="text"/>
 <xsl:param name="title"/>
 <xsl:template match="/">Title: <xsl:value-of select="$title"/>
 </xsl:template></xsl:stylesheet>'''

def compile_style(source):
    parser = etree.XMLParser(resolve_entities=False, load_dtd=False, no_network=True)
    root = etree.fromstring(source.encode(), parser)
    return etree.XSLT(root, access_control=etree.XSLTAccessControl.DENY_ALL)

def vulnerable(title):
    return str(compile_style(PREFIX + title + SUFFIX)(etree.XML(b'<report/>')))

def safe(title):
    return str(compile_style(SAFE)(etree.XML(b'<report/>'),
                                   title=etree.XSLT.strparam(title))).strip()

if __name__ == '__main__':
    poc = '<xsl:value-of select="7 * 7"/>'
    print('Normal:', vulnerable('Quarterly'))
    print('PoC:', vulnerable(poc))
    print('Reteste:', safe(poc))
    assert vulnerable('Quarterly') == 'Title: Quarterly'
    assert vulnerable(poc) == 'Title: 49'
    assert safe(poc) == 'Title: ' + poc
```

Saída esperada:

```text
Normal: Title: Quarterly
PoC: Title: 49
Reteste: Title: <xsl:value-of select="7 * 7"/>
```

O que acontece durante a PoC? A concatenação coloca um elemento XML dentro de `xsl:template`. O namespace `xsl` já foi declarado na raiz; o elemento passa a integrar a linguagem de transformação. Quando o processador aplica o template, avalia a expressão XPath `7 * 7` e converte seu resultado em texto. A saída não contém a tag, mas o valor calculado.

Na correção, a estrutura do stylesheet não depende mais do título. O elemento `xsl:param` declara um parâmetro e `xsl:value-of` recupera seu valor. `etree.XSLT.strparam()` instrui lxml a tratá-lo como uma string literal. Essa função importa porque, na interface de parâmetros do lxml, uma string Python comum pode ser interpretada como uma expressão XPath. A separação entre código e dados precisa ser preservada também nessa interface.

### 8.4 Fingerprinting e limites de versão

A função XSLT `system-property()` retorna propriedades do processador. As notas originais apresentam versão, fornecedor e nome de produto. Essas informações não são necessariamente segredos; servem para entender o ambiente e evitar conclusões baseadas em funcionalidades de outra implementação.

```xml
<xsl:value-of select="system-property('xsl:version')"/>
```

Essa instrução pode ser testada em um stylesheet local que você controla. XSLT 1.0 oferece, entre outras funções, `document()`, enquanto `unparsed-text()` é disponibilizada em versões posteriores, a partir de XSLT 2.0. A presença de uma função no padrão não garante que o ambiente tenha acesso a arquivos ou rede. Resolvers, políticas de acesso e permissões interferem no comportamento.

As anotações também citam `php:function()` em ambientes PHP. Trata-se de uma extensão dependente da integração, não de uma função universal do XSLT. A aplicação pode expor funções PHP ao processador por meio de registro explícito. Se funções capazes de executar operações de sistema forem disponibilizadas para stylesheets não confiáveis, o impacto pode ultrapassar o processamento XML. Não é necessário executar essas funções para confirmar a injection estrutural demonstrada acima.

### 8.5 XSLT, XPath e XXE não são sinônimos

| Classe | Origem da interpretação | Exemplo de correção |
|---|---|---|
| XPath Injection | Expressão XPath construída dinamicamente | Expressão fixa com variáveis |
| XSLT Injection | Stylesheet ou parâmetros interpretados como instruções | Stylesheet fixo e parâmetros literais |
| XXE | Resolução de entidades externas pelo parser XML | Desabilitar entidades e restringir resolvers |

Um mesmo pipeline pode apresentar mais de uma dessas falhas. Desabilitar entidades externas não impede que uma engine avalie um elemento XSLT injetado, assim como uma stylesheet fixa não corrige um parser XML configurado de maneira insegura. Para lxml, a política de acesso de XSLT controla operações durante a transformação; não deve ser confundida com o controle de resolução de recursos durante a compilação de imports/includes. Mantenha stylesheets confiáveis, restrinja resolvers e isole o processo quando houver conteúdo extensível.

### 8.6 Cenário avançado: integração B2B

Uma empresa recebe pedidos XML de fornecedores e transforma cada documento para um esquema interno. Para acomodar diferenças de parceiros, um administrador cadastra configurações de mapeamento. Um worker transforma os arquivos usando uma stylesheet por parceiro.

O documento recebido, a escolha da stylesheet e os parâmetros de transformação são três fronteiras de segurança distintas. A identidade do fornecedor deve determinar quais transformações podem ser usadas; não aceite um caminho arbitrário de stylesheet fornecido pelo documento. Se a personalização for necessária, prefira um conjunto limitado de mapeamentos ou uma linguagem declarativa restrita, sem extensões de execução, acesso à rede ou filesystem. A autorização de upload de XML não deveria conferir autorização para publicar código de transformação.

```mermaid
flowchart TD
    A[Fornecedor autenticado] --> B[XML em quarentena]
    A --> C[Identidade do parceiro]
    C --> D[Registro de stylesheets aprovados]
    D --> E[Worker isolado]
    B --> E
    E --> F[Validação do documento resultante]
    F --> G[Persistência]
```

## 9. Metodologia integrada de investigação

Em black-box, comece pelo comportamento funcional. Uma entrada de URL sugere uma investigação de SSRF, não uma confirmação; uma mensagem personalizada sugere templates, não necessariamente SSTI; um documento publicado pode passar por SSI; importações XML podem envolver XSLT ou XPath. Procure evidências independentes e altere apenas uma variável de cada vez.

Em white-box, comece pelos sinks: chamadas HTTP, compilação de templates, gravação de documentos processados por SSI, compilação de stylesheets e avaliação de expressões XPath. Depois rastreie cada argumento até sua origem. Um campo pode atravessar DTOs, banco, caches, filas ou objetos de domínio. Anote as validações feitas e pergunte se elas realmente correspondem à gramática ou política do sink final.

| Tecnologia | Indícios em code review | O que investigar |
|---|---|---|
| Python HTTP | `httpx`, `requests`, `urllib` | URL, redirects, DNS, proxies, credenciais |
| Python templates | `from_string`, `render_template_string` | Origem do template e contexto |
| PHP templates | `createTemplate`, loaders dinâmicos | Fonte, extensões e sandbox |
| Apache | `AddOutputFilter INCLUDES`, `Options Includes` | Diretórios, origem dos arquivos, módulos |
| XML | `etree.XSLT`, `XSLTProcessor` | Fonte do stylesheet, parâmetros, resolvers |

Um alerta SAST é um ponto de partida. Pode haver chamadas legítimas com entradas constantes, assim como um fluxo indireto vulnerável que a análise automática não consegue acompanhar. A confirmação exige inspeção da política e evidência de comportamento.

## 10. Testes de regressão e critérios de aceite

A correção deve preservar o fluxo legítimo, rejeitar ou neutralizar a entrada de teste e evitar efeitos colaterais indevidos. Não basta trocar um HTTP 200 por 400 se a requisição externa já aconteceu.

| Classe | Teste positivo | Teste negativo | Evidência adicional |
|---|---|---|---|
| SSRF | Catálogo permitido continua funcionando | Destino fora da política é negado | Nenhuma conexão ao destino proibido |
| SSTI | Nome normal aparece na mensagem | Expressão permanece literal | Mesmo resultado no worker |
| SSI | Página legítima continua renderizando | Diretiva fornecida pelo usuário fica inerte | Corpo HTTP bruto e configuração efetiva |
| XSLT | Transformação válida preservada | Instrução fornecida como parâmetro não executa | Ausência de acessos externos e validação de saída |

Para testes de integração de SSRF, simule DNS, redirects e falhas de rede; não dependa de serviços públicos. Para templates, teste valores contendo delimitadores, Unicode e HTML. Para XSLT, inclua casos com dados XML válidos, caracteres especiais, parâmetros literais e documentos malformados. Em processamento assíncrono, execute também o caminho que consome a tarefa, em vez de verificar somente a resposta da API.

## 11. Troubleshooting

| Sintoma | Hipótese | Próximo teste |
|---|---|---|
| URL aparece no HTML | Reflexão sem conexão | Conferir registro na fixture controlada |
| Resposta demora muito | Timeout, retry ou saturação | Repetir baseline e observar logs |
| Expressão de template aparece literalmente | Entrada tratada como dado | Examinar o ponto de compilação |
| Template devolve erro | Sintaxe, filtro ou outra etapa | Usar controle e revisar contexto |
| SSI permanece como comentário | Filtro não aplicado | Conferir módulos e configuração do diretório |
| XSLT devolve erro de namespace | Elemento não reconhecido | Conferir declaração de namespace no laboratório |
| Função XSLT desconhecida | Versão ou extensão incompatível | Verificar documentação do processador |
| Teste local passa, worker falha | Configuração ou identidade diferente | Comparar ambiente, versão e política |

## 12. Cheat sheet — consulta rápida

| Técnica | Marcador de demonstração | Resultado que confirma o mecanismo |
|---|---|---|
| SSRF | URL de fixture local previamente criada | Registro de conexão e/ou marcador da resposta |
| Blind SSRF | Mesmo destino com resposta suprimida | Registro independente de conexão |
| Jinja/Twig | `{{ 7 * 7 }}` | 49 no resultado do servidor |
| SSI | `<!--#echo var="DOCUMENT_NAME" -->` | Nome do documento em servidor SSI local |
| XSLT | `<xsl:value-of select="7 * 7"/>` | 49 na transformação local |

### Ferramentas e comandos de estudo

```bash
# Analisar os exemplos fornecidos neste capítulo
python lab_ssrf.py
python lab_ssti.py
python lab_ssti_worker.py
python lab_ssi_source.py
python lab_xslt.py

# Inspecionar o documento SSI do laboratório opcional
curl -i http://127.0.0.1:8088/demo.shtml

# Consultar opções da versão instalada das ferramentas
ffuf -h
```

Burp Repeater, ZAP Requester e logs HTTP são úteis para comparação manual. FFUF automatiza variações dentro do escopo autorizado; SSTImap auxilia na identificação de engines. Consulte documentação e versão antes de usar opções específicas. Gopherus aparece nas anotações originais como ferramenta histórica multiprotocolo.

## 13. Modelo de relatório técnico

**Título:** SSTI no processamento de mensagem personalizada (exemplo fictício).

**Contexto:** o administrador pode editar texto, mas não deveria controlar a linguagem de template do worker.

**Causa:** concatenação do conteúdo persistido ao template antes da compilação.

**Reprodução:** cadastrar o marcador aritmético `{{ 8 * 8 }}` no laboratório SQLite e executar a prévia. O resultado vulnerável é `Message: 64`; a versão corrigida apresenta a expressão literal.

**Impacto confirmado:** avaliação de uma expressão do template. Outros impactos dependem das funções e objetos disponíveis; não foram demonstrados.

**Remediação:** template fixo, passagem de valores no contexto, limitação dos objetos disponíveis e teste do fluxo assíncrono.

**Reteste:** mensagem legítima preservada, marcador não avaliado, execução realizada no mesmo contexto funcional.

## 14. Questões de revisão

1. Por que um servidor que busca imagens pode ter acesso a recursos diferentes do navegador?
2. Qual a diferença entre hostname e endereço IP no contexto de SSRF?
3. Por que desabilitar redirects ajuda a reduzir riscos?
4. Um HTTP 202 exclui Blind SSRF?
5. Qual a diferença entre uma URL `file://` suportada por um cliente e uma vulnerabilidade de inclusão de código?
6. Por que a validação sintática de uma URL não é suficiente?
7. Em Jinja, quando ocorre a interpretação de `{{ ... }}`?
8. Por que autoescape não elimina SSTI?
9. Uma expressão aritmética avaliada comprova RCE?
10. Por que uma query SQL parametrizada não impede SSTI de segunda ordem?
11. Qual a diferença entre SSI e um comentário HTML normal?
12. `IncludesNOEXEC` desabilita todo processamento SSI?
13. Qual é o papel de XPath dentro de XSLT?
14. Por que `strparam()` é importante em lxml?
15. Desabilitar XXE corrige automaticamente XSLT Injection?
16. Por que a correção deve ser testada no worker e não apenas no controller?

### Gabarito comentado

1. O backend possui rede, identidade e permissões próprias; o destino vê a requisição do backend.
2. O hostname é um nome lógico; a resolução e a conexão determinam o endereço efetivo.
3. Impede mudanças automáticas para destinos que não passaram pela política inicial; se necessários, redirects precisam de nova autorização.
4. Não. O processamento pode ocorrer posteriormente sem revelar a resposta.
5. Ler bytes não implica que esses bytes sejam incluídos ou executados como código. O impacto depende do consumidor.
6. Uma URL bem formada pode apontar para um destino proibido ou mudar de destino entre etapas.
7. Durante a compilação e avaliação da fonte do template, não pela simples passagem de um valor ao contexto.
8. Autoescape protege determinados contextos de saída, depois de a engine interpretar o código.
9. Não; confirma avaliação da expressão. RCE exige capacidades adicionais.
10. O banco armazena a string corretamente; o worker pode convertê-la indevidamente em código depois.
11. SSI é reconhecido por um filtro do servidor antes da entrega, enquanto um comentário normal é enviado sem avaliação server-side.
12. Não. Restringe execução por `exec` e certas inclusões, mas outras diretivas permanecem disponíveis.
13. Seleciona nós e calcula expressões usadas pelas instruções de transformação.
14. Garante que o parâmetro seja tratado como string literal, e não expressão XPath pela API do lxml.
15. Não. A resolução de entidades e a interpretação de stylesheets são mecanismos diferentes.
16. O consumidor final pode ter permissões, configurações e sinks distintos; é ali que o efeito precisa ser verificado.

## 15. Referências

- Material original: `12-server-side-attacks.md`, incluindo exercícios HTB, ferramentas e exemplos XSLT de frutas.
- OWASP SSRF Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- MDN SSRF: https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/SSRF
- Jinja API: https://jinja.palletsprojects.com/en/stable/api/
- Jinja Sandbox: https://jinja.palletsprojects.com/en/stable/sandbox/
- Twig syntax: https://twig.symfony.com/doc/3.x/templates.html
- Twig sandbox: https://twig.symfony.com/doc/3.x/sandbox.html
- Apache SSI: https://httpd.apache.org/docs/2.4/howto/ssi.html
- Apache mod_include: https://httpd.apache.org/docs/current/mod/mod_include.html
- lxml resolvers and access control: https://lxml.de/resolvers.html
- lxml XPath/XSLT: https://lxml.de/xpathxslt.html
- W3C XSLT 1.0: https://www.w3.org/TR/xslt-10/
- W3C XSLT 2.0: https://www.w3.org/TR/xslt20/
- Microsoft Exchange advisory (2021): https://www.microsoft.com/en-us/security/blog/2021/03/02/hafnium-targeting-exchange-servers/
- Atlassian Jira advisory (2019): https://confluence.atlassian.com/adminjiraserver/jira-security-advisory-2019-07-10-1047539912.html
- Projetos mencionados nas notas: https://github.com/epinna/tplmap ; https://github.com/vladko312/SSTImap ; https://github.com/tarunkant/Gopherus

