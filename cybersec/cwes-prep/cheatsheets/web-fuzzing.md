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

