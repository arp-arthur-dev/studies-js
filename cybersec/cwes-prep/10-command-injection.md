# OS Command Injection — CWES

> Material de estudo revisado e ampliado a partir de `10-command-injection.md`. Exemplos destinados a laboratório local descartável. As seções adicionais conectam a perspectiva de pentest à engenharia de software e AppSec.

## 1. Fundamentos de Injection

Injection ocorre quando dados não confiáveis atravessam uma fronteira entre dados e instruções e alteram a interpretação pretendida por uma linguagem ou componente. A categoria era A03 no OWASP Top 10:2021 e passou a A05 no OWASP Top 10:2025. OS Command Injection corresponde à CWE-78; Argument Injection é tratada pela CWE-88.

| Vulnerabilidade | Interpretador | Separação desejada |
|---|---|---|
| SQL Injection | Banco de dados | Query e parâmetros |
| OS Command Injection | Shell ou mecanismo de execução | Comando e argumentos |
| Code Injection | Runtime da linguagem | Código e dados |
| XSS | Browser | HTML/JavaScript e texto |
| LDAP/XPath Injection | Interpretador de consultas | Expressão e valores |
| NoSQL Injection | Banco ou mecanismo de consulta | Estrutura da consulta e valores |
| HTTP Header Injection | Parser HTTP | Cabeçalhos e valores |

```mermaid
flowchart LR
 A[Entrada não confiável] --> B[Construção de instrução]
 B --> C{Separação entre código e dados?}
 C -->|Sim| D[Interpretação prevista]
 C -->|Não| E[Possível injection]
```

## 2. OS Command Injection, Argument Injection e RCE

OS Command Injection permite influenciar uma instrução destinada ao sistema operacional. Argument Injection altera opções ou operandos interpretados pelo programa invocado, mesmo sem um shell. RCE descreve uma capacidade de executar código remotamente, não uma causa específica: uma command injection pode resultar em RCE, mas também existem outras causas.

Um serviço que faz ping, converte PDF, redimensiona imagens ou manipula arquivos merece revisão, mas não é automaticamente vulnerável. A questão é como o serviço realiza a operação.

```mermaid
flowchart TD
 A[HTTP request] --> B[Controller]
 B --> C[Service]
 C --> D{Como inicia o processo?}
 D -->|String interpretada pelo shell| E[Parsing e expansões]
 D -->|Executável fixo e argv| F[Argumentos separados]
 E --> G[Risco de command injection]
 F --> H{Argumentos semanticamente seguros?}
 H -->|Não| I[Risco de argument injection]
 H -->|Sim| J[Operação limitada]
```

## 3. Funcionamento do shell

O shell interpreta uma linguagem. Um processo iniciado diretamente, em contrapartida, recebe argumentos que não passam automaticamente pela gramática de um shell. Em sistemas POSIX, chamadas da família `exec` recebem um executável e um vetor de argumentos (argv). No Windows, a criação de processos utiliza uma linha de comando cuja interpretação também depende do programa chamado; não assuma equivalência absoluta com POSIX.

### 3.1 Operadores e semântica

Exemplos a seguir são comandos fixos de terminal, usados para observar a gramática, não entradas enviadas a um serviço.

| Operador | Semântica típica POSIX |
|---|---|
| `;` | Sequência de comandos |
| newline | Pode terminar uma instrução |
| `&` | Execução assíncrona de uma lista |
| `&&` | Executa a próxima lista se a anterior retorna sucesso |
| `\|\|` | Executa a próxima lista se a anterior retorna falha |
| `\|` | Pipeline, conecta stdout a stdin |
| `$(...)` / backticks | Substituição de comando |
| `(...)` | Agrupamento em ambiente de subshell |

```bash
printf 'primeiro\n'; printf 'segundo\n'
true && printf 'sucesso\n'
false || printf 'falha\n'
printf 'laboratorio\n' | wc -c
printf 'resultado: %s\n' "$(printf 'LAB')"
```

Exit status zero indica sucesso por convenção; valores diferentes de zero sinalizam falha ou outra condição definida pelo programa. stdout, stderr e exit status são canais distintos. Pipeline geralmente retorna o status do último comando; Bash oferece `pipefail`, que não é uma garantia POSIX universal.

### 3.2 Parsing e expansões

O shell identifica tokens e estruturas sintáticas, realiza expansões conforme o contexto, aplica divisão de palavras e globbing quando cabíveis e remove quoting sintático. Nem toda expansão é realizada em todos os contextos. Uma string resultante de expansão não é automaticamente reinterpretada como gramática de shell.

```mermaid
flowchart LR
 A[Texto do comando] --> B[Tokens e estruturas]
 B --> C[Expansões]
 C --> D[Word splitting e globbing quando aplicáveis]
 D --> E[Remoção de quoting]
 E --> F[Execução]
```

`IFS` é o Internal Field Separator, empregado na divisão de palavras e em operações como `read`; `PATH` é a lista de diretórios de busca de executáveis. O primeiro não é uma substring do segundo. A sintaxe de substring `${variavel:offset:length}` e brace expansion são extensões de shells como Bash, não recursos POSIX universais. `<<<` é uma here-string de alguns shells. Valores de variáveis e configurações variam entre ambientes.

### 3.3 Linux e Windows

| Característica | POSIX / Bash | CMD | PowerShell |
|---|---|---|---|
| Variáveis | `$nome` | `%nome%` | `$nome`, `$env:NOME` |
| Pipeline | Fluxo de bytes | Fluxo textual de programas | Frequentemente objetos |
| Case | Nomes de executáveis geralmente sensíveis | Geralmente insensível | Cmdlets geralmente insensíveis |
| Parsing | Shell POSIX ou extensões Bash | Gramática própria | Expressões e comandos próprios |

Não transfira automaticamente uma técnica de um interpretador para outro. O PowerShell, por exemplo, possui `Invoke-Expression`, que interpreta texto como código e deve ser evitado com dados não confiáveis.

## 4. Sources, sinks e taint analysis

Sources incluem query strings, JSON, formulários, cookies, headers, filas, arquivos importados e dados anteriormente persistidos. Sinks incluem APIs que iniciam processos ou interpretam comandos.

| Linguagem | APIs a revisar | Alternativa preferida |
|---|---|---|
| Python | `os.system`, `subprocess` com shell | Biblioteca nativa ou argv |
| Node.js | `exec`, `execSync`, `spawn` com shell | `fs`, `execFile`, `spawn` sem shell |
| PHP | `system`, `exec`, `shell_exec`, `passthru`, `popen` | APIs nativas como `fopen` |
| Java | `Runtime.exec`, `ProcessBuilder` | API nativa ou argumentos estruturados |
| .NET | `Process.Start` | API nativa ou `ArgumentList` |

A presença de um sink não prova vulnerabilidade. Verifique origem, transformações, validação, contexto de interpretação e alcançabilidade.

```mermaid
flowchart LR
 A[Query parameter] --> B[Controller]
 B --> C[Service]
 C --> D[Adapter de infraestrutura]
 D --> E[Process creation]
 F[Validação semântica] -.-> C
 G[Executável e argv fixos] -.-> D
```

## 5. Exemplos vulneráveis e corrigidos

### Python

```python
import subprocess

def vulnerable(label: str):
    return subprocess.run(f"echo {label}", shell=True, capture_output=True, text=True)

def safe(label: str):
    return label + "\n"  # Não precisamos de um processo externo.
```

### Node.js

```javascript
import { exec, execFile } from 'node:child_process';

// Antipadrão: interpolação em comando interpretado.
function vulnerable(label, callback) {
  exec(`echo ${label}`, callback);
}

// Exemplo POSIX, executável conhecido e argumentos separados.
function safe(label, callback) {
  execFile('/usr/bin/printf', ['%s\\n', label], {timeout: 1000}, callback);
}
```

`execFile` normalmente não inicia um shell. `spawn` também usa `shell: false` por padrão. Scripts `.bat` e `.cmd` exigem atenção específica no Windows. Não configure `shell: true` apenas por conveniência.

### PHP

```php
<?php
// Antipadrão (não publicar): system("touch /tmp/" . $filename . ".pdf");
function createPlaceholder(string $filename, string $privateDir): void {
    if (!preg_match('/\A[A-Za-z0-9_-]{1,40}\z/', $filename)) {
        throw new InvalidArgumentException('Invalid filename');
    }
    $handle = fopen($privateDir . DIRECTORY_SEPARATOR . $filename . '.pdf', 'x');
    if ($handle === false) {
        throw new RuntimeException('Cannot create file');
    }
    fclose($handle);
}
```

O diretório deve ser controlado pela aplicação, sem escrita por terceiros. O exemplo cria um arquivo vazio com extensão PDF, não um documento PDF válido. O modo `x` evita sobrescrever arquivos existentes.

### Java

```java
// Exemplo POSIX: argumentos explícitos, sem shell intermediário.
ProcessBuilder pb = new ProcessBuilder("/usr/bin/printf", "%s\\n", label);
Process p = pb.start();
```

Em produção, gerencie o consumo de stdout/stderr, timeout e término do processo. Argumentos separados não tornam qualquer programa seguro: as opções aceitas pelo executável continuam relevantes.

## 6. Laboratório prático: código e dados

Este laboratório Python usa somente a biblioteca padrão e roda por linha de comando. A demonstração de shell aceita apenas casos fixos e inofensivos, sem encaminhar entradas arbitrárias a um shell. Os casos mostram a diferença entre interpretar texto como instruções e tratá-lo como dado.

Salve como `command_lab.py`:

```python
import subprocess
import unittest

CASES = {
    "normal": "LAB",
    "sequence": "LAB; printf 'MARKER'",
}

def shell_demo(case: str) -> str:
    value = CASES[case]  # Somente fixtures fixas, nunca input arbitrário.
    return subprocess.run(
        "printf '%s' " + value,
        shell=True, executable='/bin/sh',
        capture_output=True, text=True, check=True, timeout=2,
    ).stdout

def argv_demo(value: str) -> str:
    return subprocess.run(
        ['/usr/bin/printf', '%s', value],
        shell=False, capture_output=True, text=True,
        check=True, timeout=2,
    ).stdout

def native_demo(value: str) -> str:
    return value

class RegressionTests(unittest.TestCase):
    def test_normal(self):
        self.assertEqual(shell_demo('normal'), 'LAB')

    def test_interpretation(self):
        self.assertEqual(shell_demo('sequence'), 'LABMARKER')

    def test_argv_preserves_text(self):
        self.assertEqual(argv_demo(CASES['sequence']), CASES['sequence'])

    def test_native_preserves_text(self):
        self.assertEqual(native_demo(CASES['sequence']), CASES['sequence'])

    def test_unknown_fixture(self):
        with self.assertRaises(KeyError):
            shell_demo('unknown')

if __name__ == '__main__':
    unittest.main()
```

Execute em Linux:

```bash
python3 command_lab.py -v
```

Resultado esperado: cinco testes aprovados. O marcador `MARKER` demonstra que a gramática do shell altera o comportamento; a versão argv preserva toda a string como um argumento.

## 7. Detecção e análise de evidências

### 7.1 Metodologia

1. Delimite autorização, escopo e ambiente.
2. Identifique features que iniciam processos e faça uma requisição baseline.
3. Revise o fluxo source-to-sink e determine se existe shell.
4. Utilize fixtures inofensivas em ambiente controlado para comparar comportamento.
5. Reproduza a diferença, examine logs e identifique o processo responsável.
6. Documente evidências e implemente regressões.

```mermaid
flowchart TD
 A[Baseline] --> B[Revisão do fluxo de dados]
 B --> C[Teste controlado]
 C --> D{Evidência de interpretação indevida?}
 D -->|Não| E[Reavaliar hipóteses]
 D -->|Sim| F[Confirmar causa e impacto]
 F --> G[Corrigir e testar novamente]
 E --> B
```

### 7.2 In-band e blind

In-band: a resposta apresenta evidências diretas da operação. Blind: o resultado não está disponível na resposta, exigindo evidências indiretas. Variações de latência podem decorrer de carga, cache, rede ou filas; não constituem prova isoladamente. Em um ambiente de desenvolvimento, correlacione os IDs das requisições com logs do processo, exit status e duração.

| Sinal | Limitação |
|---|---|
| HTTP 200 | Não comprova execução |
| HTTP 500 | Pode ser qualquer erro interno |
| HTTP 403 | Pode indicar controle de acesso ou filtro |
| Latência elevada | Pode ser ruído ou processamento normal |
| Marcador em resposta de fixture | Evidência mais forte se controlado e não apenas refletido |
| Telemetria do processo | Permite confirmar executável, relação parental e argumentos |

### 7.3 Burp Suite e ZAP

A validação client-side não é fronteira de segurança. Use Proxy e Repeater/Requester para observar a diferença entre a requisição produzida pela interface e o contrato aceito pelo backend. Em ambiente autorizado, verifique campos ausentes, tipos incorretos e valores fora do domínio esperado. Registre o conteúdo recebido e o resultado, sem depender exclusivamente de status HTTP.

## 8. Filtros, normalização e ofuscação

O material original aborda filtros de operadores, espaços, comandos, manipulação de case, reversão, encoding, Bashfuscator e DOSfuscation. Aqui esses tópicos são tratados como limitações de controles baseados em assinaturas, sem receitas de evasão operacional ou execução de comandos ofuscados.

Um filtro textual não implementa a gramática completa de todos os shells. Além disso, diferentes componentes podem discordar sobre a interpretação de uma entrada. O backend deve validar o valor semântico no ponto em que será usado; o WAF serve como defesa complementar.

### 8.1 URL encoding e diferenças de parsing

```python
from urllib.parse import parse_qs, unquote

assert parse_qs('label=hello+world')['label'] == ['hello world']
assert unquote('hello+world') == 'hello+world'
assert unquote('%2541') == '%41'
assert unquote(unquote('%2541')) == 'A'
```

`+` representa espaço no formato form-urlencoded, mas não na decodificação genérica de percent-encoding. Não aplique decodificação repetida indiscriminadamente. Um valor pode sofrer transformação no proxy, framework, aplicação ou interpretador.

```mermaid
flowchart LR
 A[HTTP bytes] --> B[Proxy ou WAF]
 B --> C[HTTP parser]
 C --> D[Normalização definida pelo contrato]
 D --> E[Validação semântica]
 E --> F[API segura]
```

### 8.2 Blacklists e allowlists

Uma blacklist de nomes de comandos não impede que o interpretador realize operações indesejadas. Uma allowlist baseada no domínio da aplicação é muito mais apropriada. Por exemplo, um identificador de documento deve obedecer à gramática do identificador, e não a uma lista de palavras proibidas.

O PHP original tinha aspas incorretas no acesso a `$_POST['ip']` e um `...SNIP...` que não é sintaxe válida. Mesmo corrigido, o algoritmo de blacklist não seria uma solução robusta.

### 8.3 Representações e análise defensiva

Case conversion, concatenação, inversão de texto, codificação Base64 e hexadecimal são transformações de representação. Não são criptografia e não tornam um conteúdo seguro.

```python
import base64
value = 'LAB_MARKER'
assert value[::-1][::-1] == value
assert base64.b64decode(base64.b64encode(value.encode())).decode() == value
assert bytes.fromhex(value.encode().hex()).decode() == value
```

PowerShell usa frequentemente UTF-16LE em certos formatos de comando codificado; isso não significa que todo texto PowerShell ou Base64 use tal codificação. Bashfuscator e Invoke-DOSfuscation são ferramentas de ofuscação mencionadas nas anotações; na perspectiva defensiva, justificam monitorar comportamento de processos em vez de apenas correspondência literal. Não execute saídas ofuscadas desconhecidas.

## 9. Argument Injection sem shell

Mesmo com `shell=False`, o programa pode interpretar um argumento como opção. Uma aplicação que aceita um nome de arquivo precisa considerar opções iniciadas por hífen, caminhos fora do diretório permitido e regras próprias do programa.

```python
import re

def validate_document_id(value: str) -> str:
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_-]{0,39}', value):
        raise ValueError('Invalid document id')
    return value
```

O delimitador `--` encerra opções em muitos utilitários POSIX/GNU, mas não é universal. Consulte a documentação do executável. Prefira APIs que eliminem inteiramente a interpretação de opções.

## 10. AppSec: FastAPI, Pydantic e arquitetura hexagonal

A validação deve representar o domínio; o adapter deve impedir que o valor validado seja reinterpretado como código. Neste exemplo, não se usa ping nem shell. O endpoint valida um IP e informa sua família, sem realizar conexões.

```python
from ipaddress import IPv4Address, IPv6Address
from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI()

class AddressRequest(BaseModel):
    ip: IPv4Address | IPv6Address

@app.post('/address/validate')
async def validate_address(body: AddressRequest):
    return {'ip': str(body.ip), 'version': body.ip.version}
```

Uma verificação de conectividade real exigiria autorização de destinos, controle de SSRF, timeouts e limites de concorrência. `fsockopen` testa conectividade de socket, não equivale a ICMP ping. Validação de IP não implica que seja permitido conectar-se àquele IP.

```mermaid
flowchart TD
 A[Presentation FastAPI] --> B[Application service]
 B --> C[Domain policy]
 B --> D[Port]
 E[Infrastructure adapter] -. implementa .-> D
 E --> F[API nativa ou processo limitado]
```

### Execução assíncrona de processo fixo

```python
import asyncio

async def format_label(label: str) -> str:
    if len(label) > 100:
        raise ValueError('label too long')
    p = await asyncio.create_subprocess_exec(
        '/usr/bin/printf', '%s', label,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        out, err = await asyncio.wait_for(p.communicate(), timeout=2)
    except (TimeoutError, asyncio.CancelledError):
        if p.returncode is None:
            p.kill()
        await p.communicate()
        raise
    if p.returncode:
        raise RuntimeError('format failed')
    return out.decode('utf-8')
```

O exemplo é ilustrativo: para formatação, Python nativo é melhor. Para processos que criam descendentes ou produzem saída ilimitada, implemente políticas adicionais de encerramento e limites de saída. Timeout não é sandbox.

## 11. Prevenção e defesa em profundidade

| Controle | Objetivo | Limitação |
|---|---|---|
| API nativa | Eliminar shell | A API ainda precisa de validação |
| Executável fixo + argv | Separar instruções e dados | Argument injection continua possível |
| Allowlist semântica | Restringir domínio | Não substitui a separação |
| Menor privilégio | Reduzir impacto | Não corrige a causa |
| Container sem root | Restringir privilégios | Não é isolamento absoluto |
| Filesystem read-only | Reduzir alterações | Volumes graváveis permanecem |
| Egress control | Restringir conexões | Não impede execução local |
| WAF | Camada suplementar | Pode ter falsos positivos e negativos |
| SAST e regressões | Detectar padrões e impedir recorrência | Não garantem cobertura total |

Em PHP, `disable_functions` e `open_basedir` são controles complementares, não um sandbox do sistema operacional. Não rejeite Unicode indiscriminadamente: defina regras por campo. Rejeite representações ambíguas quando o contrato não as admite. Execute com usuário dedicado, sem segredos desnecessários no ambiente, sem capabilities extras, com limites de CPU, memória e processos.

```mermaid
flowchart LR
 A[Prevenir na origem] --> B[Restringir privilégios]
 B --> C[Isolar recursos]
 C --> D[Monitorar comportamento]
 D --> E[Responder e corrigir]
```

## 12. Code review, SAST e testes de regressão

Na revisão, procure chamadas a processos, concatenação e interpolação, wrappers internos, comandos construídos em filas e valores persistidos. Em Python, Bandit possui regras para execução via shell (por exemplo B602 e B605). SonarQube e outras ferramentas podem identificar sinks ou fluxos; verifique regras e suporte da edição instalada. Um alerta deve ser validado pelo fluxo real de dados, não apenas pelo nome da API.

Exemplo de teste unitário que garante a ausência de shell em uma fronteira de infraestrutura:

```python
from unittest.mock import patch
import subprocess

def format_external(value):
    return subprocess.run(['/usr/bin/printf', '%s', value],
                          shell=False, capture_output=True, timeout=2)

with patch('subprocess.run') as mocked:
    format_external('LAB')
    args, kwargs = mocked.call_args
    assert args[0] == ['/usr/bin/printf', '%s', 'LAB']
    assert kwargs['shell'] is False
```

Adicione testes de integração, casos inválidos, entradas de tamanho extremo, erros do executável, timeout e cancelamento. Não registre tokens, segredos ou entradas completas em logs indiscriminadamente.

## 13. Troubleshooting

| Sintoma | Hipótese | Ação |
|---|---|---|
| Nenhuma saída | stderr separado ou processo sem stdout | Inspecionar status e logs de laboratório |
| Comando não encontrado | PATH ou executável diferente | Conferir ambiente e usar caminho fixo |
| Diferença entre Windows e Linux | Gramáticas distintas | Identificar interpretador |
| Input inválido | Validação, proxy ou WAF | Correlacionar logs das camadas |
| Timeout | Carga ou processo bloqueado | Medir baseline e instrumentar |
| SAST alerta em código seguro | Fluxo não alcançável ou sanitização não modelada | Revisar evidência antes de classificar |
| Teste seguro ainda falha | Argumento interpretado como opção | Rever contrato do programa |

## 14. Modelo de relatório

**Título:** OS Command Injection em componente de processamento de dados.

**CWE:** CWE-78 (ou CWE-88 se o problema for especificamente interpretação de argumentos).

**Evidência:** entrada de teste fictícia, baseline, resultado da fixture, fluxo source-to-sink, interpretação observada, identidade e permissões do processo quando disponíveis em ambiente autorizado.

**Impacto:** descrever os recursos que o processo realmente pode acessar; não afirmar comprometimento integral sem evidências. Considerar autenticação, alcance, privilégios e isolamento.

**Correção:** eliminar shell, aplicar argumentos estruturados quando necessário, validar domínio, reduzir privilégios e criar regressões.

## 15. Cheat sheet

| Pergunta | Resposta rápida |
|---|---|
| Principal defesa? | Evitar interpretação de comandos com dados não confiáveis |
| `shell=False` é suficiente? | Não necessariamente; avaliar opções e comportamento do programa |
| `IFS` é o mesmo que PATH? | Não |
| WAF corrige a vulnerabilidade? | Não |
| HTTP 500 prova injection? | Não |
| Base64 é criptografia? | Não |
| Sink é prova de vulnerabilidade? | Não, revisar fluxo e contexto |
| Melhor PoC inicial? | Marcador inofensivo em ambiente controlado |

## 16. Questões de revisão

1. Qual fronteira é violada em OS Command Injection?
2. Qual a diferença entre command injection e argument injection?
3. Por que `shell=False` não resolve todo problema?
4. Qual a diferença entre stdout, stderr e exit status?
5. Como `&&` e `||` dependem do status anterior?
6. O que distingue `IFS` de `PATH`?
7. Um WAF é suficiente para prevenir injection?
8. Qual a diferença entre command substitution e agrupamento em subshell?
9. Por que Base64 não é controle de segurança?
10. Qual a diferença entre ping e conexão TCP?
11. Por que uma resposta HTTP 500 é inconclusiva?
12. Onde colocar políticas de validação em arquitetura hexagonal?
13. Por que reduzir privilégios não corrige a causa?
14. Qual a posição de Injection no OWASP Top 10:2025?
15. Como evitar falsos positivos em uma revisão SAST?

### Gabarito

1. A separação entre dados e instruções interpretadas.
2. A primeira altera o comando interpretado; a segunda altera argumentos ou opções.
3. O executável ainda pode interpretar argumentos de forma perigosa.
4. Saída normal, saída de diagnóstico e código de término são distintos.
5. AND depende de sucesso; OR, de falha.
6. Separadores de campos versus busca de executáveis.
7. Não; é uma camada complementar.
8. Substitution captura a saída; agrupamento executa uma lista em ambiente de subshell.
9. É codificação reversível.
10. ICMP versus conexão de transporte a uma porta.
11. Pode decorrer de várias causas independentes de injection.
12. Regras semânticas no domínio/aplicação e segurança de execução no adapter.
13. Limita impacto, mas não remove a interpretação insegura.
14. A05.
15. Verificar alcançabilidade, origem, transformações, contexto e evidência.

## 17. Referências

- [OWASP OS Command Injection Defense Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html)
- [OWASP Top 10:2025 — A05 Injection](https://top10.owasp.org/2025/A05_2025-Injection/)
- [OWASP WSTG — Command Injection](https://wstg.owasp.org/latest/11-Injection/09-Command_Injection/)
- [Python subprocess](https://docs.python.org/3/library/subprocess.html)
- [Node.js child_process](https://nodejs.org/api/child_process.html)
- [CWE-78](https://cwe.mitre.org/data/definitions/78.html)
- [CWE-88](https://cwe.mitre.org/data/definitions/88.html)
- [GNU Bash manual](https://www.gnu.org/software/bash/manual/bash.html)

> Nota editorial: foram preservados os temas centrais das anotações. Os exemplos de evasão operacional, leitura de arquivos sensíveis e execução de comandos ofuscados foram substituídos por análise conceitual e demonstrações locais controladas. Os exemplos de outras linguagens são ilustrativos, e não foram executados. A renderização Mermaid no Obsidian não foi testada.
