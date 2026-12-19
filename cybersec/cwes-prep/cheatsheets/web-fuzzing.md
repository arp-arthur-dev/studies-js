# Web Fuzzing

## 1. Ferramentas - Instalação

No caso, vamos só instalar o Go.

`sudo apt install golang -y`


### Ffuf

`FFUF (Fuzz Faster U Fool)` é uma ferramenta de web fuzzing escrita em Go.

Instalando o Ffuf

`go install github.com/ffuf/ffuf/v2@latest`


**Casos de uso**:

- `Directory e File Enumeration`
- `Parameter Discovery`
- `Brute-Force Attack`


### Gobuster

`go install github.com/OJ/gobuster/v3@latest`


**Casos de uso**:

- `Content Discovery`
- `DNS Subdomain Enumeration`
- `Wordpress Content Detection`


### Feroxbuster

Ferramenta de web fuzzing MUITO RÁPIDA escrita em Rust.

```bash
curl -sL https://raw.githubusercontent.com/epi052/feroxbuster/main/install-nix.sh | sudo bash -s $HOME/.local/bin
```

**Casos de uso**:

- `Recursive Scanning`
- `Unlinked Content Discovery`
- `High-Performance Scans`


### Wfuzz/Wenum

**Casos de uso**:

- `Directory e File Enumeration`
- `Parameter Discovery`
- `Brute-Force Attack`

Instalação:

```bash
pipx install git+https://github.com/WebFuzzForge/wenum
pipx runpip wenum install setuptools
```


## 2. Realizando Fuzzing de Diretórios e Arquivos

**O tesouro do Seclist**

- `Discovery/Web-Content/common.txt`: wordlist de propósito geral

- `Discovery/Web-Content/DirBuster-2007_directory-list-2.3-medium.txt`: focado em nomes de diretório

- `Discovery/Web-Content/raft-large-directories.txt`: wordlist gigantesca de nomes de diretório de várias fontes

- `Discovery/Web-Content/big.txt`: wordlist gigantesca contendo nomes de diretórios e arquivos

Outras:

- `Discovery/Web-Content/raft-medium-directories.txt`

- `Discovery/Web-Content/raft-small-directories.txt`

- `Discovery/Web-Content/directory-list-2.3-small.txt`

- `Discovery/DNS/subdomains-top1million-5000.txt` (para subdomínios)


**Trabalhando com ffuf**

Segue como funciona:

- `Wordlist`: você fornece uma wordlist ao ffuf

- `URL com palavra-chave "FUZZ"`: você constrói uma URL com a palavra-chave `FUZZ` como um placeholder onde a wordlist vai ser inserida

- `Requests`: `ffuf` itera sob a wordlist, substituindo a palavra-chave `FUZZ` na URL por cada entrada da wordlist e enviando a request HTTP para o webserver alvo.

- `Response Analysis`: `ffuf` analisa respostas do servidor e filtra os resultados baseados no seu critério.

```text
http://localhost/FUZZ
```

**Fuzzing de diretórios**

```bash
ffuf -w /usr/share/seclists/Discovery/Web-Content/DirBuster-2007_directory-list-2.3-medium.txt -u http://IP:PORTA/FUZZ
```

**Fuzzing de arquivos**

Aqui, podemos especificar várias extensões.

```bash
ffuf -w /usr/share/seclists/Discovery/Web-Content/common.txt -u http://IP:PORTA/w2ksvrus/FUZZ -e .php,.html,.txt,.bak,.js -v
```

`-e` especifica extensões a serem testadas. O ffuf testa `FUZZ`, `FUZZ.php`, `FUZZ.html`, etc. para cada entrada da wordlist.


## 3. Fuzzing Recursivo

**Fazendo fuzzing recursivo com ffuf**

```bash
ffuf -w /usr/share/seclists/Discovery/Web-Content/DirBuster-2007_directory-list-2.3-medium.txt -ic -v -u http://IP:PORTA/FUZZ -e .html -recursion
```

- a opção `-ic` ignora partes da wordlist com comentários (linhas iniciando com `#`)

Para mitigar o risco de "derrubar" o servidor por causa da quantidade de request (nos casos em que a árvore estiver muito grande), podemos usar algumas opções úteis:

- `-recursion-depth`: essa flag permite que possamos especificar a profundidade máxima da recursão.

- `-rate`: controlamos quantas requests o ffuf manda por segundo.

- `-timeout`: seta um timeout pra requests individuais.

```bash
ffuf -w /usr/share/seclists/Discovery/Web-Content/DirBuster-2007_directory-list-2.3-medium.txt -ic -u http://IP:PORTA/FUZZ -e .html -recursion -recursion-depth 2 -rate 500
```

```bash
# Estratégia de recursão: default ou greedy
ffuf -w wordlist.txt -u http://IP:PORTA/FUZZ -recursion -recursion-strategy=greedy
```

```bash
# Limite de tempo total (segundos)
ffuf -w wordlist.txt -u http://IP:PORTA/FUZZ -recursion -maxtime 300
```


## 4. Parameter and Value Fuzzing

**Como funciona a comunicação com POST Parameters**

Quando submetemos um form ou interagimos com uma web page que usa requests POST, o seguinte acontece:

1. `Data Collection`: A informação inserida nos campos do form são pegas e preparadas para transmissão.

2. `Encoding`: Essa informação é encoded em um formato específico, geralmente `application/x-www-form-urlencoded` ou `multipart/form-data`:

  - `application/x-www-form-urlencoded`: esse formato encoda o dado como pares de chave:valor separados por `&`. De forma semelhante aos parâmetros `GET`, mas são colocados no body da request ao invés de uma URL.
  
  - `multipart/form-data`: Esse formato é usado quando enviamos arquivos junto com os dados. Divide o body da request em várias partes, cada um contendo um pedaço específico de ddo ou arquivo.
  
3. `HTTP Request`: O dado encodado é colocado dentro do body da request POST e enviado para o servidor.
  
3. `Server-Side Processing`: O servidor recebe a request POST, decoda o dado e process de acordo com a lógica da aplicação.

```http
POST /login HTTP/1.1
Host: example.com
Content-Type: application/x-www-form-urlencoded

username=your_username&password=your_password
```

Explicando:

- `POST`: Indica o método HTTP
- `/login`: Especifica o caminho da URL para onde os dados do form estão sendo enviados
- `Content-Type`: Especifica como o dado no body da request está encodado (`application/x-www-form-urlencoded`)
- `Request body`: Contém os dados do form encodados como pares chave=valor


### Wenum

```bash
k1m3t@htb[/htb]$ pipx install git+https://github.com/WebFuzzForge/wenum
k1m3t@htb[/htb]$ pipx runpip wenum install setuptools
```

```bash
wenum -w /usr/share/seclists/Discovery/Web-Content/common.txt --hc 404 -u "http://IP:PORTA/get.php?x=FUZZ"
```

**Fazendo Fuzzing em request POST**

```bash
curl -d "" http://IP:PORTA/post.php
```

Dessa forma, conseguimos observar o comportamento/resposta do webserver e ir ajustando a abordagem de acordo.

Agora, podemos usar o ffuf para fazer o fuzzing dos valores nos parâmetros.

```bash
ffuf -u http://IP:PORTA/post.php -X POST -H "Content-Type: application/x-www-form-urlencoded" -d "y=FUZZ" -w /usr/share/seclists/Discovery/Web-Content/common.txt -mc 200 -v
```

```bash
# Fuzz do nome do parâmetro (POST)
ffuf -u http://IP:PORTA/post.php -X POST -H "Content-Type: application/x-www-form-urlencoded" -d "FUZZ=test" -w /usr/share/seclists/Discovery/Web-Content/common.txt -mc 200 -v

# Fuzz de nome de parâmetro (GET)
ffuf -u "http://IP:PORTA/get.php?FUZZ=test" -w /usr/share/seclists/Discovery/Web-Content/common.txt -mc 200 -v
```


## 5. Fuzzing de Virtual Host e Subdomínio

Tando vhosting quanto subdomínios desempenham um papel fundamental na organização e gerenciamento de conteúdo.

Virtual hosting permite que vários websites ou domínios sejam servidos a partir de um mesmo servidor ou endereço IP. Cada vhost é associado a um único nome de domínio ou hostname. Quando um client envia uma request HTTP, o webserver examina o cabeçalho `Host` para determinar qual conteúdo do vhost entregar. Isso facilita a utilização de recursos e diminui custo, visto que vários sites podem compartilhar a mesma infraestrutura de servidor.

Subdomínios, por outro lado, são extensões de um nome de domínio principal, criando uma estrutura hierárquica no domínio. Eles são utilizados para organizar diferentes seções ou serviços no website. Por exemplo, `blog.example.com` e `shop.example.com` são subdomínios do domínio principal `example.com`. Diferente de vhosts, subdomínios são resolvidos para um IP específico através de registros DNS.


### Gobuster

`Gobuster` é uma ferramenta extremamente útil e versátil muito utilizada para descoberta de diretórios/arquivos de DNS.


**Usando o Gobuster para fazer Fuzzing de VHost**

```bash
echo "IP inlanefreight.htb" | sudo tee -a /etc/hosts
```

```bash
gobuster vhost -u http://inlanefreight.htb:81 -w /usr/share/seclists/Discovery/Web-Content/common.txt --append-domain
```

**Usando o Gobuster pra fazer fuzzing de Subdomínio**

```bash
gobuster dns -d inlanefreight.com -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-5000.txt
```

`--domain` e `--exclude-length` no vhost:

```bash
# VHost com filtro de tamanho
gobuster vhost -u http://inlanefreight.htb:81 -w wordlist.txt --append-domain --exclude-length 250-300
```

FFuf para vhost:

```bash
# VHost com ffuf (Host header)
ffuf -u http://IP:PORTA -H "Host: FUZZ.inlanefreight.htb" -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-5000.txt -fs 0
```

## 6. Filtrando o Output do Fuzzing

### Gobuster

- `-s`: inclui somente os status codes especificados
- `-b`: exclui os status code especificados
- `--exclude-length`: excluir respostas com o conteúdo específico (separados por vírgula, suporta ranges)

**Exemplos**

```bash
gobuster dir -u http://example.com/ -w wordlist.txt -s 200,301 --exclude-length 0
```

`-x` para extensões:

```bash
gobuster dir -u http://example.com/ -w wordlist.txt -x php,html,txt
```


### FFUF

- `-mc`: incluir somente respostas que batam com os status code especificados
- `-fc`: excluir respostas com os status code especificados
- `-fs`: excluir respostas com o tamanho ou range de tamanhos específicos
- `-ms`: inclui somente respostas com o tamanho ou range de tamanho específico
- `-fw`: excluir respostas contendo um número específico de palavras
- `-mw`: inclui somente respostas que possuam a quantidade de palavras específica na resposta
- `-fl`: exclui respostas com um número específico de linhas ou range de linhas
- `-ml`: inclui somente respostas que possuam a quantidade específica de linhas na resposta
- `-mt`: inclui somente respostas que cumpram uma condição `time-to-first-byte` (TTFB). Isso é útil para identificar respostas que são estranhamente lentas ou rápidas, indicando um comportamento potencialmente interessante.


`-ac` auto-calibration:

```bash
# Auto-calibration: ffuf aprende o que é "normal" e filtra
ffuf -u http://example.com/FUZZ -w wordlist.txt -ac
```

`-acc` e `-ach`:

```bash
# Auto-calibration com customização
ffuf -u http://example.com/FUZZ -w wordlist.txt -ac -acc 5 -ach
```

**Combinando múltiplos filtros (FFUF)**

Encontrando diretórios com status code 200, baseado na quantidade de palavras e o tamanho da resposta maior que 500 bytes:

```bash
ffuf -u http://example.com/FUZZ -w wordlist.txt -mc 200 -fw 427 -ms 500-
```

Remover respostas com status code 404, 401 e 302:

```bash
ffuf -u http://example.com/FUZZ -w wordlist.txt -fc 404,401,302
```

Encontrar arquivos de backup com a extensão `.bak` e tamanho entre 10kb e 100kb:

```bash
ffuf -u http://example.com/FUZZ.bak -w wordlist.txt -fs 0-10239 -ms 10240-102400
```


Descobrir endpoints que demoram mais a responder:

```bash
ffuf -u http://example.com/FUZZ -w wordlist.txt -mt 500-
```


### Wenum

**Wenum** oferece um sistema de filtro muito robusto para ajudar a gerenciar e refinar uma vasta quantidade de dados gerados durante o fuzzing. Podemos filtrar baseados em status codes, tamanho de resposta e quantidade de caracteres, quantidade de palavras, quantidade de linhas e até regex.

- `--hc`: excluir respostas que batam com status codes especificados
- `--sc`: incluir somente os status codes especificados
- `--hl`: excluir respostas com o tamanho do conteúdo especificado
- `--sl`: incluir somente respostas com o tamanho do conteúdo especificado
- `--hw`: excluir respostas com o número de palavras especificadas
- `--sw`: incluir somente respostas com o número de palavras especificadas
- `--hs`: excluir respostas com o tamanho de resposta especificado
- `--ss`: incluir somente respostas com o tamanho de resposta especificado
- `--hr`: excluir respostas cuja resposta bata com o regex especificado
- `--sr`: incluir somente respostas cujo corpo bata com o regex especificado
- `--filter/--hard-filter`: filtro de propósito geral para exibir/esconder respostas ou evitar que elas sejam pós-processadas usando um regex


**Combinando filtros**

Mostrar somente requests bem-sucedidas e redirecionamentos:

```bash
wenum -w wordlist.txt --sc 200,301,302 -u https://example.com/FUZZ
```


Omitir respostas com error codes comuns:

```bash
wenum -w wordlist.txt --hc 404,400,500 -u https://example.com/FUZZ
```

Exibir somente mensagens de erro curtas:

```bash
wenum -w wordlist.txt --sw 5-10 -u https://example.com/FUZZ
```

Omitir arquivos grandes e focar em respostas pequenas:

```bash
wenum -w wordlist.txt --hs 10000 -u https://example.com/FUZZ
```

Filtrar respostas contendo uma informação específica:

```bash
wenum -w wordlist.txt --sr "admin/|password" -u https://example.com/FUZZ
```


### Feroxbuster

- `--dont-scan`: exclui URLs ou padrões específicos de serem scaneados
- `-S`, `--filter-size`: exclui respostas baseadas no seu tamanho em bytes
- `-X`, `--filter-regex`: exclui respostas cuja resposta bata com um regex
- `-W`, `--filter-words`: exclui respostas com uma contagem de palavras ou range de contagem de palavras especificado
- `-N`, `--filter-lines`: exclui respostas com a quantidade de linhas ou range especificado
- `-C`, `--filter-status`: excluir respostas baseada nos status codes especificados. Opera como uma deny list
- `--filter-similar-to`: exclui respostas que são similares a uma dada webpage
- `-s`, `--status-codes`: incluir somente respostas com os status codes especificados


```bash
feroxbuster -u http://example.com -w wordlist.txt -C 404 -S 0
```


## 7. Identificando Endpoints e Parâmetros GraphQL

GraphQL são feitos para serem mais flexíveis e eficientes que REST e APIs SOAP, permitindo que clientes requisitem precisamente o dado que eles precisam em uma única request.

Diferente de APIs REST e SOAP, que muitas vezes expõem vários endpoints para diferentes recursos, GraphQL tipicamente possuem um único endpoint. Esse endpoint geralmente é uma URL, como `/graphql`, e serve como entrypoint para todas as queries e mutações enviadas para a API.

GraphQL usa uma única linguagem de consulta para especificar os requisitos do dado. Dentro da linguagem, consultas e mutações agem como veículos para definir parâmetros e estruturar o dado requisitado.


### Consultas GraphQL

Queries são feitas para buscar dados do servidor GraphQL. Elas marcam os filtros exatos, relacionamentos e objetos aninhados que o client deseja, eliminando o problema de buscar coisa demais ou de menos como em APIs REST. Argumentos dentro das queries permitem mais refinamentos, como filtros e paginação.

- Field: representa uma parte específica do dado que queremos obter. Ex.: `name`, `email`

- Relationship:  indica a conexão entre diferentes tipos de dados. Ex.: `posts`

- Nested objects: um campo que retorna outro objeto, permitindo que você "caminhe" dentro do grafo de dados. Ex.: `posts { title, body }`

- Argumento: modifica o comportamento de uma query ou campo. Ex.: `posts(limit: 5)` (recupera os primeiros 5 posts de um usuário)


Exemplo:

```graphql
query {
    user(id: 123) {
        name
        email
        posts(limit: 5){
            title
            body
        }
    }
}
```

Neste exemplo:

- Consultamos informação sobre um `user` com `id='123`
- Requisitamos seu `name` e `email`.
- Tamnbém requisitamos seus primeiros 5 `posts`, incluindo o `title` e `body` de cada post.


### Mutações do GraphQL

Mutações são equivalentes a queries feitas para modificar dados no servidor. Elas abrangem operações para criar, atualizar ou deletar dados. Como queries, mutações também aceitam argumentos para definir o input de valores para essas operações.

- Operation: a ação de realizar. Ex.: `createPost`

- Argument: dado de input exigido pela operação. Ex.: `title: "New Post", body: "This is the content of the new post"`

- Selection: campos que você quer obter na resposta depois que a manipulação for completada. Ex.: `id`, `title`

Exemplo:

```graphql
mutation { 
    createPost(title: "New Post", body: "This is the content of the new post.") {
        id
        title
    }
}
```

### Descobrindo Queries e Mutations

Há algumas maneiras de descobrir queries e mutations do GraphQL:

1. `Introspection`: o sistema de introspecção do GraphQL é uma ferramenta poderosa para descobertas. Enviando uma query de introspecção para o endpoint do GraphQL, você pode obter o schema completo descrevendo as capabilities da API. Isso inclui tipos disponíveis, campos, queries, mutations e argumentos. Ferramentas e IDEs  podem tirar vantagem dessa informação para fornecer autocomplete, validação e documentação para suas queries GraphQL.

2. `API Documentation`: uma API GraphQL bem documentada fornece um bom guia e referências juntamente com introspecção. Eles geralmente explicam o propósito e uso de diferentes queries e mutations, fornecem exemplos de estruturas válidas e detalham argumentos de input e formatos de resposta. Ferramentas como **GraphiQL** ou **GraphQL Playground**, que muitas vezes vêm junto com os servidores GraphQL, fornecem um ambiente interativo para explorar o schema e experimentar queries.

3. `Network Traffic Analysis`: Assim como REST e SOAP, analisar o tráfego de rede pode trazer insights.

Introspection query completa:

```graphql
# Query de introspecção completa
query IntrospectionQuery {
  __schema {
    queryType { name }
    mutationType { name }
    types {
      name
      kind
      fields {
        name
        args {
          name
          type { name }
        }
      }
    }
  }
}
```

- `graphql-voyager` - visualiza o schema
- `graphql-cop` - verifica configurações inseguras
- `InQL` (Burp extension) - introspection e geração de queries
- `GraphQL Playground` - IDE interativa
- `GraphiQL` - IDE interativa

Exemplo de endpoint:

```http
POST /graphql HTTP/1.1
Host: target.com
Content-Type: application/json

{"query":"{ __schema { types { name } } }"}
```


## 8. API Fuzzing

API Fuzzing é um tipo especializado de fuzzing feito para web APIs.

API Fuzzing envolve bombardear uma API com uma série de testes automatizados, onde cada teste envia uma request pouco modificada a um endpoint da API. Essas modificações podem incluir:

- Alterar valores de parâmetros
- Modificar headers da request
- Mudar a ordem de parâmetros
- Introduzir tipos de dados não esperados

O objetivo é triggar erros, quebrar a API ou provocar comportamento inesperado, revelando vulnerabilidades em potencial como falhas de validação de input, ataques de injection ou problemas de autenticação.


### Por que fazer Fuzzing em APIs?

API Fuzzing é importante por vários motivos:

- `Uncovering Hidden Vulnerabilities`: APIs muitas vezes possuem endpoints e parâmetros escondidos ou não documentados que podem ser suscetíveis a ataques. Fuzzing ajuda a descobrir essas superfícies de ataque.

- `Testing Robustness`: Fuzzing avalia a habilidade da API de lidar de forma tranquila com input inesperado ou mal formado, assegurando que isso não crashe ou exponha dado sensível.

- `Automating Security Testing`: teste manual de todas as possibilidades de combinação de input é inviável. Fuzzing automatiza esse processo, poupando tempo e esforço.

- `Simulating Real-World Attacks`: Fuzzing pode imitar as ações de threat actors, permitindo que identifiquemos vulnerabilidades antes que atacantes explorem elas.


### Tipos de Fuzzing de API

Há três tipos principais de API Fuzzing:

1. `Parameter Fuzzing`: Uma das técnicas principais na API Fuzzing, parâmetros focam em testar sistematicamente diferentes valores para parâmetros da API. Isso inclui parâmetros da query (pós fixados à URL do endpoint da API), headers (contendo metadado sobre a request), e bodies da request (carregando o payload). Injetando valores não esperados ou inválidos nesses parâmetros, fuzzers podem expor vulnerabilidades como ataques de injection (ex.: SQL Injection, command injection), cross-site scripting (XSS) e ajuste de parâmetros.

2. `Data Format Fuzzing`: Web APIs frequentemente trocam informações em formato estruturado como JSON e XML. Esse tipo de fuzzing mira especificamente nesses formatos manipulando suas estruturas, conteúdo ou encodando os dados. Isso pode revelar vulnerabilidades relacionadas a erros de parsing, buffer overflows, ou improper handling de caracteres especiais.

3. `Sequence Fuzzing`: APIs muitas vezes envolvem vários endpoints interconectados, onde a ordem e o timing das requests são muito importantes. Esse tipo de fuzzing examina como uma API responde a uma sequência de requests, descobrindo vulnerabilidades como race conditions, insecure direct object references (IDOR), ou bypass de autorização. Manipulando a ordem, timing ou parâmetros de chamadas de APIs, fuzzers podem expor fraquezes na lógica da API e gerenciamento.


### Explorando a API

```bash
git clone https://github.com/PandaSt0rm/webfuzz_api.git
cd webfuzz_api
pip3 install -r requirements.txt
```

```bash
python3 api_fuzzer.py http://IP:PORTA
```

```bash
curl http://IP:PORTA/cz...
```

Além de descobrir endpoints, fuzzing pode ser aplicado em parâmetros que esses endpoints aceitam. Injetando sistematicamente valores inesperados nos parâmetros, podemos triggar erros, crashes ou comportamento inesperado que poderia expor uma grande quantidade de vulnerabilidades. Por exemplo, considere os seguintes cenários:

- `Broken Object-Level Authorization`: Fuzzing pode levar instâncias onde a manipulação de valores de parâmetro pode permitir acesso não autorizado para especificar objetos ou recursos.

- `Broken Function Level Authorization`: Fuzzing pode descobrir casos onde chamadas não autorizadas a funções podem ser feitas manipulando parâmetros, permitindo que atacantes realizem ações que eles não poderiam.

- `Server-Side Request Forgery (SSRF)`: Injections de valores malicionsos em parâmetros podem enganar o servidor para que faça requests não intencionais para recursos internos ou externos, expondo potencialmente informação sensível ou facilitando ataques futuros.


**API Fuzzing com FFuf**

```bash
# Fuzz de endpoint de API
ffuf -u http://IP:PORTA/api/FUZZ -w wordlist.txt -mc 200 -v

# Fuzz de parâmetro em API
ffuf -u "http://IP:PORTA/api/user?FUZZ=test" -w wordlist.txt -mc 200 -v

# Fuzz de valor em JSON
ffuf -u http://IP:PORTA/api/user -X POST -H "Content-Type: application/json" -d '{"id":FUZZ}' -w wordlist.txt -mc 200 -v
```


