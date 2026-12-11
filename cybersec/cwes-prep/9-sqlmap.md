# SQLMap — Advanced Database Enumeration & Exploitation

> [!NOTE]
> Material de preparação para CWES. Exemplos executáveis destinados exclusivamente ao laboratório local com dados fictícios. Este capítulo revisa as anotações originais e acrescenta fundamentos, metodologia e perspectiva AppSec.

## 1. Fundamentos de SQL Injection

SQL Injection (SQLi, CWE-89) ocorre quando dados não confiáveis passam a integrar a estrutura de uma instrução SQL. O problema não é a presença de aspas no input, mas a perda da separação entre código e dados.

```python
# Vulnerável: a entrada integra a gramática SQL.
query = f"SELECT name FROM products WHERE id = {product_id}"
# Corrigido: o driver recebe a estrutura e o valor separadamente.
query = "SELECT name FROM products WHERE id = ?"
conn.execute(query, (product_id,))  # SQLite
```

```mermaid
flowchart TD
    A[HTTP request] --> B[Backend]
    B --> C{Como a query e construida?}
    C -->|Concatenacao| D[Entrada integra a instrucao SQL]
    C -->|Binding| E[Entrada tratada como dado]
    D --> F[Possivel SQL Injection]
    E --> G[Separacao entre codigo e dados]
```

SQLMap automatiza a identificação de pontos de injeção e a avaliação de capacidades do banco. Não substitui o entendimento de SQL, HTTP, autenticação ou autorização. Um resultado positivo deve ser confirmado; um resultado negativo não prova ausência de vulnerabilidade.

## 2. Técnicas de SQLi e oráculos

| Letra | Técnica | Evidência observável |
|---|---|---|
| B | Boolean-based blind | Diferenças de conteúdo conforme uma condição lógica |
| E | Error-based | Mensagens de erro que revelam comportamento do DBMS |
| U | UNION query-based | Dados retornados no resultado de uma consulta combinada |
| S | Stacked queries | Suporte à execução de instruções adicionais |
| T | Time-based blind | Diferenças de latência associadas a condições |
| Q | Inline queries | Consulta incorporada a uma expressão |

Essas são as categorias clássicas da ferramenta; consulte a ajuda da versão instalada. Uma injeção blind não significa que o banco não retorna resultados: significa que o canal observado não expõe diretamente o resultado desejado.

```mermaid
flowchart TD
    A[Resposta HTTP] --> B{Dado SQL visivel?}
    B -->|Sim| C[Canal direto ou erro]
    B -->|Nao| D{Existe diferenca observavel?}
    D -->|Conteudo| E[Oraculo booleano]
    D -->|Latencia| F[Oraculo temporal]
    D -->|Nenhuma| G[Resultado inconclusivo]
```

Uma diferença de tempo isolada não comprova SQLi: filas, rede, locks, caches e carga do servidor podem produzir o mesmo efeito. Compare amostras repetidas e controles negativos.

## 3. Instalação e diagnóstico básico

No Kali, verifique primeiro se a ferramenta já está instalada.

```bash
sqlmap --version
sqlmap -h
sqlmap -hh
# Se necessário:
sudo apt install sqlmap
```

Opções relevantes para um teste controlado:

| Opção | Significado |
|---|---|
| `-u` | URL da aplicação |
| `-p` | Parâmetro a testar |
| `-r` | Requisição HTTP salva em arquivo |
| `--data` | Corpo de requisição |
| `--level` | Amplitude dos testes (1 a 5) |
| `--risk` | Categorias de testes segundo risco (1 a 3) |
| `--technique` | Seleção de técnicas |
| `--batch` | Usa respostas padrão nos prompts; não equivale a modo seguro |
| `-v` | Verbosidade |
| `--delay` | Intervalo entre requisições |
| `--threads` | Concorrência em operações que a suportam |
| `--flush-session` | Limpa a sessão local do alvo para evitar reaproveitamento |
| `--proxy` | Encaminha tráfego a um proxy configurado |

Níveis e riscos maiores não garantem resultados melhores. Alguns testes podem ser caros ou alterar registros dependendo do contexto da consulta. Comece com as opções mínimas e escopo explícito.

## 4. Laboratório local reproduzível

Utiliza Python e SQLite, sem dependências adicionais. O banco existe apenas em memória e contém produtos fictícios. O servidor aceita conexões somente de loopback. Salve como `lab_sqlmap.py`.

```python
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import urlsplit, parse_qs
import sqlite3
import json

DB = sqlite3.connect(":memory:")
DB.execute("CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL)")
DB.executemany("INSERT INTO products VALUES (?, ?)", [(1, "Caneta"), (2, "Caderno"), (3, "Lapis")])
DB.commit()


def lookup(value, safe):
    if safe:
        return DB.execute("SELECT id, name FROM products WHERE id = ?", (value,)).fetchall()
    return DB.execute(f"SELECT id, name FROM products WHERE id = {value}").fetchall()


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = urlsplit(self.path)
        if url.path not in ("/vulnerable", "/safe"):
            self.send_error(404)
            return
        value = parse_qs(url.query).get("id", ["1"])[0]
        try:
            rows = lookup(value, url.path == "/safe")
            status, result = 200, {"products": rows}
        except sqlite3.Error:
            status, result = 400, {"error": "invalid query"}
        body = json.dumps(result).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    HTTPServer(("127.0.0.1", 8765), Handler).serve_forever()
```

Execute:

```bash
python3 lab_sqlmap.py
```

Em outro terminal, confirme o comportamento normal:

```bash
curl -s 'http://127.0.0.1:8765/vulnerable?id=1'
curl -s 'http://127.0.0.1:8765/safe?id=1'
```

PoC local de alteração da lógica da consulta, usando somente os três produtos fictícios:

```bash
curl -sG 'http://127.0.0.1:8765/vulnerable' --data-urlencode 'id=1 OR 1=1'
curl -sG 'http://127.0.0.1:8765/safe' --data-urlencode 'id=1 OR 1=1'
```

Resultado esperado: a primeira consulta retorna os três registros; a segunda não encontra um ID correspondente ao texto fornecido. Não é necessário recuperar senhas ou executar comandos no sistema para demonstrar a falha.

Teste automatizado de detecção no mesmo ambiente:

```bash
sqlmap -u 'http://127.0.0.1:8765/vulnerable?id=1' -p id --level=1 --risk=1 --technique=B --delay=0.2 --batch
sqlmap -u 'http://127.0.0.1:8765/safe?id=1' -p id --level=1 --risk=1 --technique=B --delay=0.2 --batch
```

O resultado específico depende da versão e da heurística do SQLMap. Se a ferramenta não reconhecer o oráculo, a PoC manual e o teste unitário continuam válidos.

## 5. Advanced Database Enumeration

### 5.1. Schema enumeration

Um schema descreve a organização lógica dos objetos do banco: tabelas, colunas, tipos, relacionamentos e outros metadados. O significado de schema varia por DBMS: PostgreSQL possui namespaces dentro de databases; SQLite utiliza bancos anexados e catálogos próprios.

| Opção SQLMap | Finalidade |
|---|---|
| `--schema` | Inventário da estrutura acessível |
| `--dbs` | Bancos disponíveis ao usuário, conforme suporte do DBMS |
| `--tables` | Metadados de tabelas |
| `--columns` | Metadados de colunas |
| `--search` | Pesquisa por nomes de objetos |
| `-D`, `-T`, `-C` | Seleção de banco, tabela e coluna |
| `--dump` | Recuperação de linhas acessíveis |

Metadados não são equivalentes ao conteúdo dos registros. Em uma avaliação de segurança, prove apenas o necessário para caracterizar o impacto e evite coletar informações pessoais.

PoC de enumeração em nosso banco fictício, diretamente pelo SQLite:

```python
from lab_sqlmap import DB
print(DB.execute("SELECT name, type FROM sqlite_master WHERE type = 'table'").fetchall())
print(DB.execute("PRAGMA table_info(products)").fetchall())
```

Exemplo SQLMap restrito à estrutura do laboratório:

```bash
sqlmap -u 'http://127.0.0.1:8765/vulnerable?id=1' -p id --schema --level=1 --risk=1 --batch
```

### 5.2. Pesquisa por objetos e metadados

A opção `--search` permite localizar objetos pelo nome; não pesquisa indiscriminadamente todos os valores de todas as linhas. No PostgreSQL, uma consulta equivalente para inventário administrativo é:

```sql
SELECT table_schema, table_name, column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public'
  AND table_name = 'products';
```

Essa consulta é destinada a uma conexão administrativa autorizada, e não à extração de registros de terceiros.

### 5.3. Password enumeration e cracking: distinções

O material original confunde Nmap e SQLMap. SQLMap pode identificar representações de hashes em resultados e oferecer processamento adicional. `--passwords` refere-se a credenciais do DBMS disponíveis ao usuário conectado, não às senhas de usuários da aplicação.

- Usuário da aplicação: identidade autenticada na API.
- Usuário do DBMS: identidade da conexão usada pelo backend.
- Usuário do SO: identidade do processo do banco ou servidor web.

Hashes não são criptografia reversível. A resistência depende do algoritmo, salt, custo e entropia da senha. Para armazenamento de senhas, prefira Argon2id ou uma alternativa apropriada à plataforma; MD5 e SHA-256 simples não são adequados.

```mermaid
flowchart TD
    A[Usuario da aplicacao] --> B[API e autorizacao]
    B --> C[Conta de servico do DBMS]
    C --> D[Privilegios SQL]
    C --> E[Processo do banco no SO]
    E --> F[Permissoes de arquivos e isolamento]
```

## 6. Proteções de aplicação e interpretação das opções

### 6.1. Anti-CSRF

CSRF explora o uso involuntário da sessão autenticada do navegador. Um token anti-CSRF deve ser imprevisível e validado no contexto correto; não é uma defesa contra SQLi nem um mecanismo geral contra bots. Uma requisição legítima com token válido ainda pode alcançar uma query vulnerável.

```mermaid
sequenceDiagram
    participant C as Cliente
    participant A as Aplicacao
    C->>A: GET formulario
    A-->>C: Formulario e token
    C->>A: POST dados e token
    A->>A: Validar token e sessao
    A->>A: Validar dados e executar query parametrizada
    A-->>C: Resposta
```

`--csrf-token` identifica o nome do campo de token, enquanto `--csrf-url` pode indicar a origem do token. Essas opções servem para compatibilidade com o fluxo legítimo de requisições. Um token expirado pode causar falsos negativos na avaliação. O reconhecimento automático de campos depende da versão.

Exemplo defensivo de validação (simplificado; o token deve ser associado à sessão):

```python
import secrets
import hmac

expected_token = secrets.token_urlsafe(32)

def csrf_valid(received: str) -> bool:
    return hmac.compare_digest(expected_token, received)
```

### 6.2. Unique value e nonce

Um nonce precisa atender à propriedade de segurança desejada: não repetição, imprevisibilidade ou associação ao contexto. Apenas receber um valor diferente não prova a origem da requisição. `--randomize` altera valores de parâmetros durante a execução; não cria automaticamente um token válido emitido pelo servidor.

### 6.3. Calculated parameters

A opção `--eval` executa código Python de preparação de parâmetros antes do envio. O exemplo original usa MD5 e sintaxe antiga: Python 3 exige bytes para `hashlib.md5`. Um digest público não autentica uma mensagem.

```python
import hashlib
import hmac

message = b"product_id=1"
print(hashlib.md5(message).hexdigest())  # demonstração de digest, não segurança
key = b"example-only-not-a-production-key"
tag = hmac.new(key, message, hashlib.sha256).hexdigest()
assert hmac.compare_digest(tag, hmac.new(key, message, hashlib.sha256).hexdigest())
```

HMAC depende de uma chave secreta e de uma representação canônica da mensagem. Não substitui autorização nem parametrização SQL; replay exige controles adicionais.

### 6.4. Proxy, User-Agent, WAF e tamper scripts

| Opção | Significado e limitação |
|---|---|
| `--proxy` | Encaminhamento HTTP; útil para observação via Burp/ZAP. Não garante anonimato. |
| `--random-agent` | Seleção de User-Agent para a sessão, não uma identidade autenticada. |
| `--skip-waf` | Desativa a detecção heurística do WAF/IPS pela ferramenta; não desativa o WAF. |
| `--tamper` | Aplica transformações a payloads. O efeito depende do parser e da versão. |

Não confunda bloqueio por WAF com correção da causa raiz. Este capítulo mantém a finalidade dessas opções, sem procedimentos de evasão de bloqueios ou ocultação de origem. Para avaliar controles, use um ambiente de homologação autorizado, logs e casos de teste acordados.

```mermaid
flowchart LR
    A[Requisicao] --> B[WAF]
    B --> C[Backend]
    C --> D[Driver SQL]
    D --> E[DBMS]
    B --> F[Logs de bloqueio]
    C --> G[Logs de aplicacao]
```

Um WAF pode detectar padrões suspeitos, mas não compreende necessariamente toda a semântica da consulta final. O controle primário permanece a construção segura de SQL.

## 7. Impacto no sistema operacional

Uma SQLi não implica automaticamente acesso ao host. A escalada depende de capacidades específicas do DBMS, permissões da conta de conexão, configuração do servidor, acesso a arquivos e isolamento do processo.

| Opção do material original | Finalidade conceitual |
|---|---|
| `--is-dba` | Verifica se a conta corrente é reconhecida como administrativa |
| `--file-read` | Solicita leitura de arquivo por capacidades suportadas do DBMS |
| `--file-write`, `--file-dest` | Referem-se à transferência/escrita de arquivos no servidor |
| `--os-shell` | Solicita uma interface de execução de comandos, quando suportada |

`current user is DBA: False` não prova impossibilidade de acesso a arquivos. `no data retrieved` pode indicar falta de permissão, caminho inexistente, restrição de configuração ou técnica incompatível. Error-based por si só não garante execução de comandos.

```mermaid
flowchart TD
    A[SQL Injection confirmada] --> B{Capacidade especifica do DBMS?}
    B -->|Nao| C[Impacto restrito ao canal SQL]
    B -->|Sim| D{Privilegios efetivos suficientes?}
    D -->|Nao| C
    D -->|Sim| E{SO e isolamento permitem?}
    E -->|Nao| F[Operacao bloqueada]
    E -->|Sim| G[Impacto potencial alem do banco]
```

### 7.1. Avaliação defensiva por DBMS

| DBMS | Aspectos a auditar |
|---|---|
| PostgreSQL | Roles privilegiadas, funções de acesso ao servidor, extensões e SECURITY DEFINER |
| MySQL/MariaDB | Privilégio FILE, secure_file_priv, permissões do serviço |
| SQL Server | Configuração de recursos de execução externa e permissões de serviço |
| SQLite | Permissões do processo da aplicação e extensões habilitadas |

Exemplos administrativos PostgreSQL (execute com conexão legítima):

```sql
SELECT current_user, session_user;
SELECT rolname, rolsuper, rolcreaterole, rolcreatedb
FROM pg_roles WHERE rolname = current_user;
SELECT rolname, pg_has_role(current_user, oid, 'MEMBER') AS member
FROM pg_roles
WHERE rolname IN ('pg_read_server_files', 'pg_write_server_files', 'pg_execute_server_program');
```

A auditoria deve considerar privilégios indiretos, funções e configurações, não somente o atributo de superusuário.

O exemplo original de webshell e o procedimento de execução remota foram substituídos por análise de pré-condições, auditoria e demonstrações de isolamento. Não é necessário implantar uma webshell para provar SQLi.

## 8. Desenvolvimento seguro — Python, FastAPI, SQLAlchemy e PostgreSQL

### 8.1. SQLAlchemy: binding de parâmetros

```python
from sqlalchemy import text

# Evite interpolar a entrada em text().
async def find_product(session, product_id: int):
    result = await session.execute(
        text("SELECT id, name FROM products WHERE id = :id"),
        {"id": product_id},
    )
    return result.mappings().all()
```

Uma ORM não garante segurança se o desenvolvedor construir SQL textual com dados interpolados. Prefira expressões estruturadas:

```python
from sqlalchemy import select

async def find_product_orm(session, Product, product_id):
    result = await session.execute(select(Product).where(Product.id == product_id))
    return result.scalar_one_or_none()
```

### 8.2. Identificadores dinâmicos

Parâmetros vinculados normalmente representam valores, não nomes de tabelas, colunas ou palavras-chave. Use um mapeamento fechado:

```python
from sqlalchemy import select

def product_query(Product, sort: str, descending: bool):
    allowed = {"name": Product.name, "id": Product.id}
    if sort not in allowed:
        raise ValueError("Invalid sort field")
    column = allowed[sort]
    return select(Product).order_by(column.desc() if descending else column.asc())
```

### 8.3. FastAPI e Pydantic

```python
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI()

class ProductFilter(BaseModel):
    product_id: int = Field(gt=0)

@app.post("/validate-product")
async def validate_product(data: ProductFilter):
    return {"validated_id": data.product_id}
```

Esse exemplo valida o contrato da API, mas não executa SQL. A camada de repositório ainda deve usar binding, inclusive para campos textuais. Validação, autorização e parametrização resolvem problemas diferentes.

### 8.4. Least privilege

Separe as contas de migrations, leitura e escrita. Exemplo de política para uma role de leitura previamente criada, em um banco de laboratório PostgreSQL:

```sql
GRANT USAGE ON SCHEMA public TO app_reader;
GRANT SELECT ON TABLE public.products TO app_reader;
```

Revise também grants herdados de PUBLIC, memberships, ownership, default privileges e funções. Conceder apenas SELECT não revoga permissões anteriores. O processo do banco deve rodar com identidade restrita, sem acesso desnecessário à raiz web ou a segredos de outros serviços.

## 9. Testes de regressão

Salve como `test_lab_sqlmap.py` ao lado do laboratório:

```python
import unittest
from lab_sqlmap import lookup

class SQLInjectionTests(unittest.TestCase):
    def test_valid_id(self):
        self.assertEqual(lookup("1", True), [(1, "Caneta")])

    def test_vulnerable_demonstration(self):
        self.assertEqual(len(lookup("1 OR 1=1", False)), 3)

    def test_parameterized_query(self):
        self.assertEqual(lookup("1 OR 1=1", True), [])

    def test_unknown_id(self):
        self.assertEqual(lookup("999", True), [])

if __name__ == "__main__":
    unittest.main()
```

```bash
python3 -m unittest -v test_lab_sqlmap
```

Em produção, acrescente testes de autorização, entradas com apóstrofos legítimos, filtros dinâmicos, paginação e comportamento transacional. SAST pode detectar concatenação em sinks SQL, mas resultados precisam de revisão de fluxo de dados.

## 10. Troubleshooting

| Sintoma | Hipótese | Verificação |
|---|---|---|
| HTTP 401/403 | Sessão expirada ou controle de acesso | Confirme requisição legítima e logs |
| HTTP 429 | Rate limiting | Reduza carga e respeite política do ambiente |
| HTTP 200 constante | Respostas lógicas diferentes sob mesmo status | Compare JSON e conteúdo normalizado |
| HTTP 500 | Erro genérico | Correlacione logs, não assuma SQLi |
| Resultados antigos | Cache da sessão SQLMap | Reteste com sessão limpa no laboratório |
| Latência instável | Jitter ou contenção | Repita controles e compare distribuição |
| DBMS incorreto | Heurística inconclusiva | Confirme stack e evidências independentes |
| DBA false | Conta não reconhecida como administrativa | Audite privilégios específicos |
| Nenhum dado recuperado | Restrições ou técnica incompatível | Verifique configuração em ambiente autorizado |

## 11. Metodologia e relatório

```mermaid
flowchart TD
    A[Definir escopo e dados ficticios] --> B[Capturar baseline]
    B --> C[Testar entrada especifica]
    C --> D{Evidencia reproduzivel?}
    D -->|Nao| E[Registrar inconclusivo]
    D -->|Sim| F[Confirmar com PoC minima]
    F --> G[Caracterizar impacto e privilegios]
    G --> H[Corrigir query e controles]
    H --> I[Testes de regressao]
```

Modelo de finding:

- Título: SQL Injection em parâmetro de consulta.
- CWE: CWE-89.
- Escopo: endpoint, método e parâmetro testados.
- Evidência: requisição normal versus requisição de laboratório e respectivas respostas.
- Causa raiz: concatenação de input na instrução SQL.
- Impacto: condicionado aos dados, privilégios e contexto demonstrados.
- Remediação: binding, allowlist de identificadores, least privilege.
- Reteste: resultado corrigido e testes automatizados.

Não atribua automaticamente RCE, roubo de senhas ou comprometimento total quando a evidência demonstra apenas alteração de consulta.

## 12. Cheat sheet

```bash
sqlmap --version
sqlmap -hh
# Detecção de baixo risco no laboratório local
sqlmap -u 'http://127.0.0.1:8765/vulnerable?id=1' -p id --level=1 --risk=1 --technique=B --batch
# Comparação com implementação corrigida
sqlmap -u 'http://127.0.0.1:8765/safe?id=1' -p id --level=1 --risk=1 --technique=B --batch
```

Lembretes: `--schema` trata de estrutura; `--search` pesquisa nomes de objetos; `--passwords` refere-se às credenciais do DBMS; `--skip-waf` não contorna o WAF; `--is-dba` não substitui uma auditoria de privilégios. Use o capítulo 3 para configuração do Burp/ZAP e captura de requisições.

## 13. Questões de revisão

1. Qual a causa raiz da SQLi?
2. Por que HTTP 200 não confirma uma injeção?
3. O que distingue boolean-based e time-based blind?
4. Qual a diferença entre schema e conteúdo de uma tabela?
5. O que `--batch` realmente faz?
6. Um token anti-CSRF impede SQL Injection?
7. Por que um MD5 público não autentica um parâmetro?
8. O que `--skip-waf` significa?
9. Por que `--is-dba` falso não exclui acesso a arquivos?
10. Uma ORM elimina SQLi em todos os casos?
11. Como proteger identificadores SQL dinâmicos?
12. Qual a diferença entre usuário da API e usuário do banco?

### Gabarito

1. Mistura de dados não confiáveis com a estrutura SQL.
2. O status não descreve sozinho a lógica interna ou o conteúdo.
3. O primeiro observa diferenças lógicas na resposta; o segundo, latência.
4. Schema é metadado; conteúdo são registros.
5. Seleciona respostas padrão aos prompts.
6. Não, são ameaças diferentes.
7. Qualquer parte pode recalculá-lo sem segredo.
8. Ignora a heurística de identificação de WAF/IPS.
9. Privilégios específicos e permissões do SO podem existir sem administração plena.
10. Não, consultas textuais interpoladas ainda podem ser vulneráveis.
11. Mapeamento fechado para expressões/identificadores conhecidos.
12. A API autentica a identidade de negócio; a conexão SQL utiliza uma identidade técnica com privilégios próprios.

## 14. Referências

- [SQLMap — Usage](https://github.com/sqlmapproject/sqlmap/wiki/Usage)
- [SQLMap — Techniques](https://github.com/sqlmapproject/sqlmap/wiki/Techniques)
- [OWASP SQL Injection Prevention](https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html)
- [OWASP Query Parameterization](https://cheatsheetseries.owasp.org/cheatsheets/Query_Parameterization_Cheat_Sheet.html)
- [OWASP WSTG — SQL Injection](https://owasp.org/www-project-web-security-testing-guide/latest/4-Web_Application_Security_Testing/07-Injection/05-Testing_for_SQL_Injection)
- [Python sqlite3](https://docs.python.org/3/library/sqlite3.html)

A documentação SQLMap e as recomendações OWASP foram consultadas na revisão. Os demais links são referências complementares. Os exemplos de saída são expectativas didáticas, não logs de exercícios HTB executados nesta revisão.
