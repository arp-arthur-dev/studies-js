# OS Command Injection — CWES

> Edição aprofundada para CWES, baseada nas anotações `10-command-injection.md` e na versão avançada anterior. Material de leitura progressiva, com laboratórios locais, estudos históricos documentados e cenários representativos de AppSec. Os procedimentos de evasão operacional do original foram substituídos por análise de mecanismos e controles.

## 1. Fundamentos de Injection

Imagine um serviço de relatórios financeiros que recebe um título, busca registros e gera um documento. Para o usuário, o título é apenas texto. Para o sistema, entretanto, esse mesmo valor pode atravessar JSON, SQL, HTML, uma fila e uma interface de execução de processos. Cada componente atribui um significado diferente aos bytes recebidos. Não existe uma propriedade universal chamada “string segura”: a segurança depende do contexto em que ela é interpretada.

É por isso que uma validação aplicada no controller pode estar correta e, ainda assim, um adapter introduzir uma vulnerabilidade. Se o título aceita pontuação porque essa é uma necessidade de negócio, não há erro na validação. O erro aparece quando o adapter usa o título para construir instruções. Durante um pentest white-box, devemos localizar a mudança de contexto, em vez de procurar somente campos com caracteres especiais.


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

Considere duas aplicações que iniciam o mesmo conversor de documentos. A primeira constrói uma string de shell; a segunda usa uma lista de argumentos, mas permite ao cliente escolher opções arbitrárias do conversor. Ambas merecem revisão, embora por razões diferentes. Na primeira, o interpretador intermediário é uma linguagem de programação. Na segunda, o próprio conversor interpreta opções e possivelmente caminhos, protocolos ou expressões.

RCE, por sua vez, é uma descrição de impacto. Uma vulnerabilidade que altera somente uma opção pode causar sobrescrita de arquivos ou exposição de informações sem resultar em RCE. Uma falha em um parser nativo pode resultar em RCE sem envolver shell algum. Usar esses termos de forma precisa melhora a classificação CWE, a comunicação com desenvolvedores e a avaliação de severidade.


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

## 3. Entendendo o funcionamento do shell

Antes de analisar uma aplicação vulnerável, precisamos distinguir três componentes que frequentemente aparecem misturados nas explicações sobre Command Injection: o terminal, o shell e o processo executado. O terminal fornece uma interface de entrada e saída; o shell interpreta uma linguagem; o sistema operacional fornece mecanismos para criar processos e carregar executáveis. Essa distinção explica por que duas chamadas Python aparentemente equivalentes podem ter propriedades de segurança completamente diferentes.

### 3.1 O que acontece quando digitamos um comando?

Considere `ls -la /tmp`. O Bash identifica uma instrução simples, resolve o nome do programa e prepara os argumentos. Caso `ls` seja um executável externo, o programa recebe os argumentos já processados. O próprio `ls` decide o significado de `-la` e `/tmp`. Não é ele que interpreta as aspas sintáticas do Bash. Existem também builtins, funções e aliases; por isso nem todo comando digitado cria necessariamente um processo externo.

```mermaid
flowchart TD
 A[Terminal] --> B[Shell interpreta a linha]
 B --> C{Builtin ou programa externo?}
 C -->|Builtin| D[Operação interna]
 C -->|Externo| E[Resolução do executável]
 E --> F[Sistema operacional carrega o programa]
 F --> G[Programa interpreta argv]
```

Podemos observar a separação sem depender de utilitários complexos. Salve o seguinte arquivo como `arguments.py`:

```python
import sys

for index, argument in enumerate(sys.argv):
    print(f"argv[{index}] = {argument!r}")
```

```bash
python3 arguments.py hello world
python3 arguments.py "hello world"
```

Na primeira chamada, `hello` e `world` chegam em posições distintas; na segunda, ambos chegam como um argumento. As aspas delimitadoras não aparecem no valor recebido. Em Python, `sys.argv[0]` identifica o script; não confunda essa representação com o vetor original recebido pelo interpretador Python do sistema operacional.

Agora experimente uma variável:

```bash
NAME="Arthur"
python3 arguments.py "$NAME"
```

O programa recebe `Arthur`, não a expressão `$NAME`. O shell já realizou a expansão. Esse detalhe importa porque a aplicação pode entregar uma string ao shell antes que qualquer um desses passos aconteça, ou entregar diretamente um vetor de argumentos a um processo. No segundo caso, não existe automaticamente uma etapa de interpretação pela gramática do shell.

### 3.2 Criar um processo não é o mesmo que interpretar código

Em POSIX, funções da família `exec` substituem a imagem do processo atual por um executável, fornecendo argumentos e ambiente. A criação de um novo processo pode envolver outros mecanismos, como `fork` ou `posix_spawn`. Não é necessário que um shell participe dessa operação. No Windows, `CreateProcess` recebe uma linha de comando; sua interpretação em argumentos depende do programa e de convenções de runtime. Portanto, não podemos transportar todas as garantias de POSIX diretamente para Windows.

Compare duas chamadas fixas:

```python
import subprocess

subprocess.run(["/usr/bin/printf", "%s\n", "Hello World"], check=True)
subprocess.run('printf "%s\\n" "Hello World"', shell=True, check=True)
```

Ambas imprimem a mesma mensagem em um Linux típico. A primeira passa uma lista de argumentos a um executável conhecido; a segunda solicita a interpretação de uma linguagem. Em POSIX, `shell=True` usa normalmente `/bin/sh`, que pode ser Dash, Bash em modo compatível ou outra implementação. O shell interativo do desenvolvedor não determina necessariamente o interpretador do servidor.

```mermaid
flowchart TD
 A[Aplicação] --> B[Lista de argumentos]
 A --> C[String de comando]
 B --> D[Programa interpreta argumentos]
 C --> E[Shell interpreta gramática]
 E --> F[Programa interpreta argumentos]
```

A fronteira adicional no segundo caminho é a origem de muitos problemas. Se uma aplicação concatena um título de relatório à string, o título deixa de ocupar uma posição estruturalmente reservada a dados. Seu significado passa a depender do parser. Em uma revisão, a pergunta útil não é simplesmente se existe `subprocess.run`, mas quem controla cada elemento entregue ao interpretador.

### 3.3 Operadores, saída e status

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

Imagine uma rotina de exportação que primeiro gera um arquivo e depois registra a conclusão. Se a rotina usa `&&`, o segundo passo depende do status do primeiro; se usa uma sequência simples, ele pode acontecer mesmo após uma falha. Em um serviço, isso pode fazer a aplicação registrar sucesso incorretamente. A semântica dos operadores importa tanto para segurança quanto para confiabilidade.

O pipeline é outro caso interessante: um processo pode produzir dados consumidos por outro, sem que a aplicação receba a saída intermediária. Um erro no primeiro processo pode ficar escondido se apenas o status do último for observado. Isso explica por que um log de HTTP 200 ou uma saída aparentemente correta não basta para determinar o que realmente aconteceu.

### 3.4 Parsing, expansões e quoting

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

Uma sutileza importante é a ordem de interpretação. Considere um valor de variável que contém pontuação. Em uma expansão entre aspas duplas, o resultado normalmente permanece um único argumento. O shell não reinicia seu parser para tratar cada caractere produzido pela expansão como um operador sintático. Já concatenar o mesmo valor a uma nova string que será entregue a outro interpretador cria uma nova fronteira de parsing. Essa diferença também é relevante em templates de CI/CD.

```bash
value='relatório; revisão'
python3 arguments.py "$value"
```

O ponto e vírgula aparece como parte do argumento. Observe a diferença entre o texto armazenado e a sintaxe usada para construir a instrução. Não precisamos eliminar pontuação legítima de um título para manter a segurança: precisamos preservar o papel do título como dado.

Globbing resolve padrões de nomes de arquivos, enquanto word splitting pode separar resultados de expansões não protegidas. Em uma aplicação, a consequência de uma construção errada pode ser tanto executar uma operação não pretendida quanto processar arquivos incorretos. Mesmo quando não há execução de código arbitrário, uma mudança no conjunto de argumentos pode produzir impacto de segurança.

### 3.5 Linux, CMD e PowerShell

| Característica | POSIX / Bash | CMD | PowerShell |
|---|---|---|---|
| Variáveis | `$nome` | `%nome%` | `$nome`, `$env:NOME` |
| Pipeline | Fluxo de bytes | Fluxo textual de programas | Frequentemente objetos |
| Case | Nomes de executáveis geralmente sensíveis | Geralmente insensível | Cmdlets geralmente insensíveis |
| Parsing | Shell POSIX ou extensões Bash | Gramática própria | Expressões e comandos próprios |

Não transfira automaticamente uma técnica de um interpretador para outro. O PowerShell, por exemplo, possui `Invoke-Expression`, que interpreta texto como código e deve ser evitado com dados não confiáveis.

O PowerShell merece atenção especial porque seu pipeline pode transportar objetos, e não apenas bytes. Uma operação que parece um pipeline textual em Bash pode ter outro significado em PowerShell. Já o CMD possui regras próprias de expansão e quoting. Para uma análise white-box, identifique o executável efetivamente iniciado, o sistema operacional e a API de criação de processos, antes de formular hipóteses sobre a interpretação.

### 3.6 A conexão com as outras classes de Injection

Em SQL Injection, uma query parametrizada evita que um valor seja confundido com a estrutura SQL. Em XSS, um safe sink de texto evita que o navegador interprete uma string como HTML. Em Command Injection, argumentos estruturados retiram o shell da cadeia de interpretação quando ele não é necessário. A analogia não é perfeita: um argumento ainda pode ser interpretado como uma opção ou uma linguagem própria do programa. É por isso que precisamos estudar Argument Injection separadamente.

## 4. Sources, sinks e taint analysis

Em aplicações reais, raramente temos a sorte de encontrar uma requisição HTTP e uma chamada de sistema na mesma função. A entrada costuma ser convertida em DTO, persistida como entidade, recuperada por um repositório e entregue a um serviço. A análise de taint procura acompanhar a influência do dado através dessas transformações. Uma transformação de tipo ou uma serialização não elimina automaticamente essa influência.

Por exemplo, um relatório pode ser autorizado corretamente no momento de criação, persistido com um título e exportado horas depois. Quando o worker busca o título, a origem HTTP já não aparece no stack trace. Se tratarmos tudo que vem do banco como confiável, perderemos a vulnerabilidade. O banco confirma persistência, não segurança para qualquer contexto de interpretação.

Na revisão, comece pelo sink quando o código for grande: identifique chamadas de subprocessos e suas dependências, depois rastreie os valores para trás. Registre quais valores são constantes, quais derivam de configuração controlada pela equipe e quais podem ser influenciados por usuários. Em seguida, percorra o fluxo para frente para verificar se a rota ou tarefa é realmente alcançável. Essa dupla análise evita tanto falsos positivos quanto conclusões precipitadas.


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


#### PoC 5.1 — da entrada à instrução interpretada

Vamos utilizar a própria função `vulnerable` acima em um arquivo local, sem expor um serviço HTTP. A finalidade é demonstrar uma mudança de semântica com um marcador inofensivo, sem acessar arquivos, rede ou dados de terceiros.

```python
baseline = vulnerable("Relatorio")
assert baseline.stdout == "Relatorio\n"

fixture = "Relatorio; printf 'LAB_MARKER'"
print(repr(vulnerable(fixture).stdout))
print(repr(safe(fixture)))
```

Saída esperada:

```text
'Relatorio\nLAB_MARKER'
"Relatorio; printf 'LAB_MARKER'\n"
```

Por que a primeira saída contém duas partes? A interpolação da f-string acontece antes de `subprocess.run`. A função entrega ao interpretador a seguinte string:

```bash
echo Relatorio; printf 'LAB_MARKER'
```

O shell reconhece o ponto e vírgula como separador sintático, não como parte do título. Ele interpreta duas instruções: a primeira imprime o título com uma quebra de linha; a segunda imprime um marcador sem quebra de linha. Na implementação corrigida, não existe interpretador: o título é devolvido literalmente. O marcador continua presente como texto, mas a estrutura da saída é diferente. Assim, procurar apenas a presença de `LAB_MARKER` seria um teste insuficiente; precisamos comparar a saída inteira.

```mermaid
flowchart TD
 A[Entrada de teste] --> B[Interpolação da f-string]
 B --> C[Shell interpreta a string]
 C --> D[Primeira instrução: echo]
 C --> E[Segunda instrução: printf]
 D --> F[stdout combinado]
 E --> F
 A --> G[Função corrigida sem shell]
 G --> H[Texto literal]
```

O teste comprova a interpretação indevida no exemplo local, não os privilégios de uma aplicação real. Uma análise de impacto precisa determinar separadamente identidade do processo, isolamento e recursos acessíveis.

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


#### PoC 5.2 — o mesmo comportamento no Node.js

No Linux, salve o exemplo anterior em `demo.mjs` e acrescente estas chamadas. Usamos a mesma fixture para que a única diferença seja a API de criação de processos.

```javascript
const fixture = "Relatorio; printf 'LAB_MARKER'";
for (const [name, fn] of [['legacy', vulnerable], ['fixed', safe]]) {
  fn(fixture, (error, stdout) => {
    if (error) throw error;
    console.log(name, JSON.stringify(stdout));
  });
}
```

O resultado esperado de `legacy` é `"Relatorio\nLAB_MARKER"`, enquanto `fixed` deve imprimir a fixture inteira seguida de uma quebra de linha. A ordem das mensagens pode variar porque os callbacks são assíncronos. O ponto fundamental não é o assincronismo: `exec` interpreta uma string por meio de um shell, ao passo que `execFile` passa o título como argumento de um executável fixo. O formato `%s` também é fixo; o texto fornecido pelo usuário não é usado como formato.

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

Em um pentest black-box, não vemos diretamente o código responsável por uma operação. Precisamos construir hipóteses e distinguir observação de inferência. Uma interface de diagnóstico de rede, por exemplo, pode usar um subprocesso, uma biblioteca de sockets ou até uma chamada a um serviço remoto. O nome da funcionalidade não permite decidir entre essas implementações.

Uma baseline deve registrar o contrato normal da funcionalidade: código HTTP, corpo, duração, estado do job e efeitos esperados. Em laboratório instrumentado, compare com a telemetria do processo. Se a aplicação responde com um marcador que também estava no input, pode ser apenas reflexão. Se o job demora, pode ser a fila. Um bom teste procura uma diferença que a hipótese alternativa não explique.

Em sistemas assíncronos, a unidade de observação pode ser o job, e não a requisição. A API pode devolver sucesso antes de o worker sequer iniciar. O investigador deve correlacionar timestamps e identificadores e distinguir tempo de espera na fila, tempo de execução e tempo de publicação do resultado.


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

Um filtro baseado em caracteres pressupõe que o significado perigoso pode ser identificado observando uma representação textual. Essa premissa é frágil quando várias camadas interpretam o mesmo conteúdo. Um proxy pode examinar a forma codificada, enquanto o framework entrega um valor decodificado à aplicação. Um shell, por sua vez, interpreta sua própria gramática. A correção precisa sobreviver a todas essas transições.

Pense no título de um relatório que contém caracteres perfeitamente legítimos, como aspas, espaços ou pontuação. Bloqueá-los globalmente prejudica o negócio e não resolve a arquitetura insegura. Em vez disso, preserve o texto como argumento ou use uma API nativa. Para campos com domínio restrito, como um identificador interno, valide a gramática do domínio. As duas medidas são complementares, não concorrentes.

O material original inclui mecanismos de transformação de comandos e ferramentas de ofuscação. O objetivo aqui é compreender por que assinaturas textuais não constituem uma garantia de segurança. Os exemplos de representação usam dados inofensivos; não são receitas para contornar controles de uma aplicação.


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

Ao retirar o shell, eliminamos uma classe de interpretação, mas não todas. Um programa de linha de comando normalmente possui um parser próprio. Se a aplicação deixa o cliente controlar um argumento destinado a identificar um arquivo, esse programa pode interpretá-lo como uma opção. A estrutura argv não informa ao executável se determinado elemento é um operando ou uma flag: essa distinção pertence ao contrato do programa.

Uma solução arquitetural melhor é oferecer operações de negócio tipadas, como `preview` ou `standard`, e traduzir internamente essas opções para um conjunto fixo de argumentos. O cliente não precisa conhecer a CLI do conversor. Isso também torna a API mais estável quando a ferramenta é substituída. A seção de FFmpeg apresenta essa abordagem.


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

A prevenção deve começar pela eliminação da interpretação desnecessária. Se o requisito é criar um arquivo, use a API de arquivos. Se é converter um documento e não há biblioteca apropriada, use um executável conhecido com argumentos estruturados e restritos. Somente depois faz sentido discutir a contenção de danos.

Contenção é relevante porque mesmo um adapter corretamente implementado pode chamar uma dependência com uma vulnerabilidade desconhecida. Um worker de imagens não deveria compartilhar todos os segredos da API ou ter acesso irrestrito aos volumes de outros serviços. A identidade do processo, o acesso à rede e os recursos montados definem parte importante do impacto. O objetivo é que o comprometimento de um componente não implique automaticamente o comprometimento de toda a aplicação.

Um WAF pode detectar padrões de tráfego suspeitos, mas não enxerga necessariamente o comando que será construído horas depois por um worker. Por isso, a fronteira mais importante é o próprio adapter. Os controles de perímetro continuam úteis para observabilidade e defesa complementar.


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

## 15. Estudos de caso avançados: aplicações reais e laboratórios representativos

Os casos históricos a seguir são vulnerabilidades documentadas; os exemplos de integração são reconstruções didáticas, não reproduções do código original das CVEs. O propósito é aprender a localizar a fronteira de interpretação em sistemas que não parecem executar comandos à primeira vista.

Em cada caso, procure responder três perguntas: qual dado o usuário controla, qual componente atribui significado a esse dado e qual identidade executa a operação? Uma quarta pergunta surge quando o sistema é distribuído: em que momento a interpretação acontece? Essas perguntas orientam tanto a análise ofensiva autorizada quanto a implementação de correções.


Esta seção complementa os exemplos fundamentais. Os casos com CVE são históricos e documentados; os demais são reconstruções didáticas de arquiteturas comuns, não reproduções de incidentes específicos. Os testes usam dados sintéticos e mocks, sem executar comandos provenientes de usuários.

### 15.1 Processamento de imagens: ImageTragick (CVE-2016-3714)

O ImageMagick apresentou uma vulnerabilidade histórica em diversos coders: conteúdo especialmente preparado podia alcançar uma operação de shell. A extensão do arquivo, isoladamente, não garantia que o conteúdo fosse seguro. O NVD documenta a correção nas versões históricas 6.9.3-10 e 7.0.1-1; em produção, mantenha uma versão atualmente suportada e atualizada.

```mermaid
flowchart LR
 A[Upload] --> B[Storage temporário]
 B --> C[Worker de imagens]
 C --> D[Parser ou delegate]
 D --> E[Processo externo]
 E --> F[Permissões do worker]
```

**White-box:** procure não apenas por subprocessos na aplicação, mas por bibliotecas que delegam operações a executáveis externos. Verifique formatos permitidos, políticas de delegates, limites de recursos e permissões do worker.

**Evidência:** inventário da versão instalada, configuração de políticas e registro de processos-filhos durante o processamento de imagens benignas. A presença de uma versão afetada deve ser analisada junto com a configuração e a alcançabilidade.

**Correção:** atualizar dependências; restringir formatos e delegates desnecessários; processamento isolado, sem credenciais de produção, com limites de memória, CPU e tempo.

Fonte: https://nvd.nist.gov/vuln/detail/CVE-2016-3714

### 15.2 Metadados de arquivos: ExifTool (CVE-2021-22204)

O processamento de metadados DjVu em versões afetadas do ExifTool podia resultar em execução arbitrária de código. Trata-se de code injection no parser, com possível impacto no SO, não necessariamente de concatenação direta de uma string de shell pela aplicação web.

A lição é que uma aplicação pode usar APIs aparentemente seguras e ainda herdar vulnerabilidades de um componente transitivo. Um upload de imagem não é apenas um conjunto de bytes: pode acionar múltiplos parsers.

```mermaid
flowchart TD
 A[Arquivo enviado] --> B[Aplicação web]
 B --> C[Biblioteca de metadados]
 C --> D[Parser de formato]
 D --> E{Componente vulnerável?}
 E -->|Sim| F[Execução de código potencial]
 E -->|Não| G[Metadados estruturados]
```

**Revisão:** SBOM, dependências transitivas, versão efetivamente instalada na imagem do container e permissões do processo. Não confundir a versão declarada no manifesto com a versão executada.

Fonte: https://nvd.nist.gov/vuln/detail/CVE-2021-22204

### 15.3 Geração de PDF: conversores externos

Cenário representativo: uma API recebe um pedido de relatório, registra o job e usa um conversor HTML/PDF em um worker. Há fronteiras distintas: HTML para o renderizador, parâmetros para o executável e acesso a recursos locais ou de rede. SSRF e leitura de recursos pelo renderizador são classes distintas de command injection.

```mermaid
sequenceDiagram
 participant C as Cliente
 participant A as API
 participant Q as Fila
 participant W as Worker
 participant P as Conversor
 C->>A: Solicita relatório
 A->>Q: Publica ID do job
 Q->>W: Entrega tarefa
 W->>W: Resolve configuração e caminhos
 W->>P: Executa conversor com argv
 P-->>W: PDF ou erro
 W-->>A: Estado do job
```

Uma revisão real deve seguir o título, nome do arquivo, opções de conversão e template até o adapter. O contrato da API pode estar correto, mas o adapter pode introduzir uma nova interpretação.

Exemplo de adapter corrigido (Linux, caminhos internos previamente preparados pela aplicação):

```python
from pathlib import Path
import subprocess


def render_pdf(source: Path, destination: Path):
    return subprocess.run(
        ["/usr/bin/wkhtmltopdf", "--disable-local-file-access",
         str(source), str(destination)],
        shell=False, check=True, timeout=30,
        capture_output=True,
    )
```

O código não é uma solução completa de sandboxing. A aplicação deve gerar os nomes internamente, manter os arquivos em diretórios privados, restringir rede e executar um renderizador atualizado em ambiente isolado. O wkhtmltopdf aparece como exemplo de integração legada, não como recomendação de adoção.

### 15.4 Second-order command injection: Celery e dados persistidos

Cenário representativo: o título de um relatório passa por FastAPI, PostgreSQL e Celery. O dado pode ser perfeitamente aceitável como texto de apresentação, mas inadequado como instrução de shell. A validação inicial não muda sua natureza não confiável.

```mermaid
flowchart LR
 A[POST relatório] --> B[Pydantic]
 B --> C[(PostgreSQL)]
 C --> D[Job ID na fila]
 D --> E[Celery worker]
 E --> F[Adapter de exportação]
 F --> G[Processo externo]
```

Laboratório de revisão de contrato: o seguinte código usa um mock para observar o comando construído sem executar nada. O título inclui pontuação legítima de negócio. A versão antiga mistura texto e instrução; a nova preserva a separação.

```python
import subprocess
from unittest.mock import patch


def legacy_export(title: str):
    return subprocess.run(f"/usr/bin/printf '%s' {title}", shell=True)


def fixed_export(title: str):
    return subprocess.run(["/usr/bin/printf", "%s", title], shell=False)


def test_legacy_contract():
    with patch("subprocess.run") as run:
        legacy_export("Relatório; revisão trimestral")
        args, kwargs = run.call_args
        assert isinstance(args[0], str)
        assert kwargs["shell"] is True


def test_fixed_contract():
    title = "Relatório; revisão trimestral"
    with patch("subprocess.run") as run:
        fixed_export(title)
        run.assert_called_once_with(
            ["/usr/bin/printf", "%s", title], shell=False
        )
```

O teste demonstra a diferença de contrato, não comprova exploração remota. Em um pentest, correlacione ID do job, timestamps, logs do worker e parâmetros recebidos pelo adapter. Uma resposta HTTP 202 apenas informa aceitação da tarefa, não sucesso da execução.

**Exercício:** desenhe o fluxo de um relatório salvo hoje e exportado amanhã por outro usuário. Em qual ponto a validação de autorização deve acontecer? Quem é dono do job? O worker precisa de acesso a segredos da API? Como distinguir falha de renderização de falha de criação do processo?

### 15.5 Argument Injection: FFmpeg e Git

Mesmo com `shell=False`, argumentos podem controlar opções do programa. FFmpeg possui opções, protocolos e formatos complexos; Git possui subcomandos e configurações capazes de alterar o comportamento da operação. Não aceite listas arbitrárias de argumentos do cliente.

Em um serviço de transcodificação, exponha conceitos de negócio (perfil, resolução, qualidade), não opções brutas de CLI.

```python
from enum import Enum
from pathlib import Path


class Profile(str, Enum):
    PREVIEW = "preview"
    STANDARD = "standard"


def video_args(profile: Profile, source: Path, destination: Path):
    widths = {Profile.PREVIEW: 320, Profile.STANDARD: 1280}
    return ["/usr/bin/ffmpeg", "-nostdin", "-i", str(source),
            "-vf", f"scale={widths[profile]}:-2", str(destination)]


def test_video_profile():
    args = video_args(Profile.PREVIEW, Path("/jobs/in.mp4"),
                      Path("/jobs/out.mp4"))
    assert args[args.index("-vf") + 1] == "scale=320:-2"
```

Os caminhos são gerados internamente; o processo deve ser isolado, com protocolos e rede restritos conforme a necessidade. O exemplo é um construtor de argumentos, não um serviço completo.

Para Git, adote a mesma abordagem: subcomando fixo, repositório de trabalho conhecido, nomes de referência validados segundo a operação, opções não controláveis pelo usuário e ambiente reduzido. O separador `--` ajuda apenas quando o programa e subcomando o suportam; não substitui validação semântica.

### 15.6 CI/CD: script injection em GitHub Actions

A documentação oficial do GitHub explica que expressões de workflow podem inserir dados não confiáveis diretamente no script antes da execução. Títulos de PRs e issues são exemplos de dados que não devem ser tratados como código.

```mermaid
flowchart LR
 A[Evento de PR] --> B[Contexto do workflow]
 B --> C[Expansão de template]
 C --> D[Script do runner]
 D --> E[Shell]
```

Exemplo conceitual vulnerável, apresentado para revisão estática (não instalar como workflow):

```yaml
run: |
  echo "${{ github.event.pull_request.title }}"
```

Versão corrigida:

```yaml
env:
  PR_TITLE: ${{ github.event.pull_request.title }}
run: |
  printf '%s\n' "$PR_TITLE"
```

A variável de ambiente é consumida como dado; evite reintroduzir interpretação via `eval` ou outros interpretadores. Restrinja permissões do token, isole runners e não disponibilize segredos a jobs que processam contribuições não confiáveis. Em Azure DevOps, revise analogamente a diferença entre expansão de templates/macros e leitura de variáveis de ambiente, sem assumir que a sintaxe dos dois produtos é idêntica.

Fonte: https://docs.github.com/en/actions/concepts/security/script-injections

### 15.7 Investigação de um cenário blind e assíncrono

Em uma arquitetura com fila, a latência HTTP pode refletir apenas a publicação de uma mensagem. Para avaliar uma suspeita, instrumente o laboratório com logs estruturados do worker, duração do job e eventos de criação de processo. Use uma operação fixa e benigna como controle positivo e entradas textuais sintéticas como controle negativo.

| Evidência | O que demonstra | O que não demonstra |
|---|---|---|
| HTTP 202 | Job aceito | Execução de comando |
| Job failed | Erro posterior | Injection confirmada |
| Mock recebe string e shell=True | Contrato inseguro | Acesso remoto comprovado |
| Telemetria de processo | Processo criado | Controle arbitrário por usuário |
| Teste de regressão | Comportamento esperado naquele teste | Segurança integral do sistema |

### 15.8 Checklist de code review avançado

- Identifique fontes indiretas: nomes de arquivos, registros persistidos, metadados, mensagens de filas, eventos de CI.
- Siga os dados através de controllers, serviços, ports, adapters e dependências.
- Verifique execução de processos, gramática do shell, opções dos binários, configuração e diretório de trabalho.
- Verifique contexto de identidade, volumes montados, credenciais disponíveis e egress do worker.
- Compare a versão vulnerável e a corrigida com testes de contrato e integração isolados.
- Documente fatos observados separadamente de impactos hipotéticos.

**Limites dos estudos:** não são exploits das CVEs citadas. Os snippets de conversores e CI são exemplos de revisão e correção; não foram executados contra ferramentas externas.



## 15.9 Laboratórios avançados: da hipótese à evidência

Os estudos anteriores descrevem onde procurar a vulnerabilidade. Agora vamos reproduzir a fronteira de interpretação de cada arquitetura usando componentes locais e dados sintéticos. A ideia é observar uma instrução adicional inofensiva ou uma alteração de opção, sem depender de serviços externos. Execute os exemplos em Linux, em um diretório descartável, sem credenciais de produção. Os simuladores não reproduzem as CVEs históricas.

### 15.9.1 CI/CD — quando o título do PR se torna código

Em um pipeline, existem pelo menos dois momentos de interpretação: primeiro o motor de templates resolve as expressões do workflow; depois o runner executa o script resultante. Essa ordem importa. Colocar a expressão entre aspas no YAML não assegura que o texto resultante permaneça dentro de uma string válida no shell. O problema aparece antes de o Bash começar a trabalhar.

Vamos reproduzir localmente a expansão do exemplo da seção 15.6. Não precisamos criar um repositório nem executar um workflow remoto para demonstrar a causa. O simulador abaixo representa apenas a substituição textual; não implementa todas as regras do GitHub Actions.

```mermaid
flowchart TD
 A[Título fictício de PR] --> B[Expansão textual do template]
 B --> C[Script resultante]
 C --> D[Shell interpreta a gramática]
 D --> E[Saída normal e marcador adicional]
 A --> F[Variável de ambiente]
 F --> G[Script fixo com expansão entre aspas]
 G --> H[Título permanece dado]
```

Salve como `ci_lab.py`:

```python
import os
import subprocess


def simulate(title, safe=False):
    if safe:
        script = 'printf "%s\\n" "$PR_TITLE"'
        env = {**os.environ, 'PR_TITLE': title}
    else:
        template = 'echo "__TITLE__"'
        script = template.replace('__TITLE__', title)
        env = os.environ.copy()
    result = subprocess.run(['/bin/sh', '-c', script], env=env,
                            capture_output=True, text=True, check=True)
    return script, result.stdout


if __name__ == '__main__':
    normal = 'Atualiza documentação'
    probe = 'Revisão"; printf "CI_LAB_MARKER\\n"; echo "fim'
    for title, safe in [(normal, False), (probe, False), (probe, True)]:
        script, output = simulate(title, safe)
        print('Script:', script)
        print('Saída:', repr(output))
    assert simulate(normal)[1] == normal + '\n'
    assert 'CI_LAB_MARKER' in simulate(probe)[1].splitlines()
    assert simulate(probe, True)[1] == probe + '\n'
```

Execute `python3 ci_lab.py`. No caminho vulnerável, o título normal gera uma única instrução. O título sintético, porém, fecha a string que o template abriu, introduz uma segunda instrução que imprime um marcador e reabre a string para consumir a aspa final. O script impresso permite verificar exatamente onde a estrutura mudou. O marcador aparece em uma linha separada, demonstrando que o shell executou uma instrução não prevista.

No caminho corrigido, o script permanece idêntico para qualquer título. A expansão de `"$PR_TITLE"` produz um argumento; as aspas e o ponto e vírgula contidos no valor não são reinterpretados como gramática do shell. O teste verifica a igualdade integral da saída com o título original, e não apenas a presença do marcador, pois a palavra também pode aparecer legitimamente como texto.

Em um runner real, o impacto dependeria da identidade do job, permissões do token, acesso a segredos, isolamento e conectividade. Este laboratório não testa nenhuma dessas permissões e não comprova comprometimento de um pipeline real. A correção YAML da seção 15.6 preserva a mesma separação entre código e dados que acabamos de observar. Para Azure DevOps, revise a fase de expansão específica do produto antes de aplicar a analogia.

### 15.9.2 Exportação de PDF — o adapter como fronteira de interpretação

O conversor da seção 15.3 já aparece corrigido. Para compreender a falha que essa correção evita, vamos simular um adapter legado que repassa um título de relatório a um conversor fictício. O conversor será um programa Python que apenas imprime os argumentos, de modo que não haja dependência de wkhtmltopdf ou de documentos reais.

```python
import subprocess
import sys
import shlex

# Executável fictício: representa apenas a interface do conversor.
program = 'import sys; print(repr(sys.argv[1:]))'
base = [sys.executable, '-c', program]


def legacy(title):
    command = shlex.join(base) + ' --title ' + title
    return command, subprocess.check_output(command, shell=True, text=True)


def fixed(title):
    return subprocess.check_output(base + ['--title', title], text=True)


normal = 'Mensal'
probe = 'Mensal; printf "PDF_LAB_MARKER\\n"'
print(legacy(normal))
print(legacy(probe))
print(fixed(probe))
assert 'PDF_LAB_MARKER' in legacy(probe)[1].splitlines()
assert 'PDF_LAB_MARKER' not in fixed(probe).splitlines()
```

No primeiro caminho, o programa recebe `--title` e `Mensal`. Na PoC, o shell separa a execução do conversor fictício da impressão do marcador. O conversor não precisa ter uma vulnerabilidade: o defeito está no adapter que construiu a instrução. Na versão corrigida, o título completo chega como um único argumento, inclusive sua pontuação. O marcador deixa de constituir uma linha independente.

Essa distinção orienta a investigação white-box: se a falha estiver na construção da command string, corrigir o adapter é necessário; se estiver no parser interno do conversor, atualizar e isolar a dependência também é necessário. São fronteiras diferentes. O exemplo não explora o wkhtmltopdf nem afirma que a opção fictícia `--title` corresponda à interface de qualquer conversor específico.

### 15.9.3 Argument Injection — uma opção inesperada sem shell

Agora retire o shell do cenário. Imagine que um serviço de vídeo exponha um campo de opções adicionais, embora o requisito de negócio permita ao cliente escolher somente um perfil. O parser de argumentos continua sendo uma linguagem de controle, ainda que mais restrita que Bash. Para observar isso sem depender de FFmpeg ou Git, vamos modelar uma ferramenta de conversão com `argparse`.

```python
import argparse


def converter(argv):
    parser = argparse.ArgumentParser()
    parser.add_argument('--profile', choices=['preview', 'standard'], default='preview')
    parser.add_argument('--verbose', action='store_true')
    args = parser.parse_args(argv)
    return {'profile': args.profile, 'verbose': args.verbose}


def legacy(extra_options):
    return converter(['--profile', 'preview', *extra_options])


def fixed(profile):
    if profile not in {'preview', 'standard'}:
        raise ValueError('Perfil inválido')
    return converter(['--profile', profile])


print(legacy([]))
print(legacy(['--profile', 'standard', '--verbose']))
assert legacy([]) == {'profile': 'preview', 'verbose': False}
assert legacy(['--profile', 'standard', '--verbose']) == {
    'profile': 'standard', 'verbose': True}
assert fixed('preview') == {'profile': 'preview', 'verbose': False}
try:
    fixed('--verbose')
except ValueError:
    pass
else:
    raise AssertionError('Opção indevidamente aceita')
```

O parser aceita a repetição de `--profile` e conserva o último valor; também habilita `--verbose`. A PoC demonstra alteração de configuração não prevista pelo contrato, não execução arbitrária de código. Nenhum operador de shell foi utilizado. O defeito é conceder controle de opções quando o usuário deveria controlar somente um conceito de negócio.

Em FFmpeg e Git, o impacto concreto dependerá das opções e dos subcomandos realmente disponíveis. A revisão deve verificar a semântica de cada argumento e não presumir que todos os binários tratam opções repetidas como o parser fictício. A correção usa uma lista de perfis permitidos e constrói os argumentos internamente, conforme a seção 15.5.

### 15.9.4 Processamento assíncrono — como interpretar uma evidência blind

A PoC integrada da seção 16.1.1 já demonstra a persistência e execução posterior. Aqui o foco é outro: distinguir aceitação do job de execução efetiva. Em um serviço de produção, a resposta da API pode ocorrer antes da criação do processo, portanto medir somente o tempo da requisição é inadequado.

```mermaid
sequenceDiagram
 participant T as Teste local
 participant A as API simulada
 participant Q as Fila local
 participant W as Worker
 T->>A: Solicita relatório de teste
 A->>Q: Persiste tarefa
 A-->>T: Aceitação simulada
 Note over T,W: A execução ainda não ocorreu
 T->>W: Processa tarefa no laboratório
 W->>Q: Recupera tarefa
 W-->>T: Resultado e evento de execução
```

O teste seguinte utiliza uma fila em memória e reutiliza o simulador de CI apenas como componente de interpretação local. Salve ao lado de `ci_lab.py` como `worker_evidence.py`:

```python
from queue import Queue
from ci_lab import simulate

jobs = Queue()
events = []


def submit(title):
    jobs.put(title)
    return {'status': 202, 'job_id': 1}


def worker(safe):
    title = jobs.get_nowait()
    script, output = simulate(title, safe)
    events.append({'script': script, 'output': output})
    return output


probe = 'Revisão"; printf "CI_LAB_MARKER\\n"; echo "fim'
assert submit(probe)['status'] == 202
assert events == []
assert 'CI_LAB_MARKER' in worker(False).splitlines()
assert len(events) == 1
submit(probe)
assert worker(True) == probe + '\n'
print('Evidência temporal e reteste confirmados')
```

O primeiro `assert` verifica apenas a aceitação. O segundo demonstra que ainda não houve execução. Somente o terceiro observa uma instrução adicional no resultado do worker. Em seguida, a mesma entrada é processada pelo caminho corrigido. Esse desenho de teste permite separar o evento de entrada, o momento de interpretação e a evidência da vulnerabilidade. Em uma investigação real autorizada, associe esses eventos ao identificador do job e à telemetria disponível, sem confundir falha de tarefa com confirmação de injection.

### 15.9.5 CVEs históricas: o que falta para uma reprodução fiel?

ImageTragick e ExifTool são casos reais, mas os laboratórios acima não reproduzem seus parsers vulneráveis. A reprodução fiel exigiria versões específicas, fixtures apropriadas e um ambiente isolado; uma PoC de concatenação de strings não substitui essa evidência. Para os estudos de caso, mantenha separadas a versão afetada, a causa documentada, a presença do componente na aplicação e o impacto efetivamente observado. Consulte as referências das seções 15.1 e 15.2 para identificar os componentes e a correção. Não use o sucesso de um simulador como prova de que uma instalação real está vulnerável.


## 16. Estudo integrado: exportação de relatórios com um worker persistente

Até aqui vimos exemplos em que o ponto de execução aparece próximo da entrada. Vamos juntar os conceitos em uma aplicação representativa de um sistema corporativo: o cliente solicita um relatório, a aplicação persiste a solicitação e um worker posteriormente gera um artefato. Para permitir a reprodução sem infraestrutura externa, utilizaremos SQLite e uma função de worker invocada pelo teste. Em produção, PostgreSQL e Celery ocupariam papéis semelhantes, embora ofereçam outras garantias de concorrência e entrega.

O objetivo deste laboratório é observar a diferença de contrato entre uma integração legada que mistura dados e instruções e uma integração que preserva os argumentos. O adapter legado será inspecionado com mock; o corrigido executará um processo fixo que somente formata texto. Assim conseguimos examinar o fluxo completo sem disponibilizar um endpoint de execução arbitrária.

```mermaid
sequenceDiagram
 participant U as Cliente
 participant A as Serviço
 participant D as SQLite
 participant W as Worker
 participant P as Processo externo
 U->>A: Solicita exportação com título
 A->>D: Persiste job e proprietário
 A-->>U: Identificador do job
 W->>D: Recupera job pendente
 W->>P: Entrega título como argumento
 P-->>W: Texto formatado
 W->>D: Persiste resultado
 U->>A: Consulta resultado com autorização
```

### 16.1 Implementação completa

Salve como `report_lab.py`. O uso de SQLite em memória torna o laboratório descartável. O exemplo é síncrono por simplicidade; a separação entre criação e processamento do job representa a fronteira temporal do worker.

```python
import sqlite3
import subprocess
import unittest
from unittest.mock import patch


class ReportService:
    def __init__(self):
        self.db = sqlite3.connect(':memory:')
        self.db.execute("""
            CREATE TABLE jobs (
                id INTEGER PRIMARY KEY,
                owner TEXT NOT NULL,
                title TEXT NOT NULL,
                status TEXT NOT NULL,
                result TEXT
            )
        """)

    def submit(self, owner: str, title: str) -> int:
        if not 1 <= len(title) <= 200:
            raise ValueError('Invalid title length')
        with self.db:
            cursor = self.db.execute(
                'INSERT INTO jobs(owner,title,status) VALUES (?,?,?)',
                (owner, title, 'pending'),
            )
        return cursor.lastrowid

    def process(self, job_id: int, adapter):
        row = self.db.execute(
            'SELECT title FROM jobs WHERE id=? AND status=?',
            (job_id, 'pending'),
        ).fetchone()
        if row is None:
            raise LookupError('Pending job not found')
        result = adapter(row[0])
        with self.db:
            self.db.execute(
                'UPDATE jobs SET status=?,result=? WHERE id=?',
                ('done', result, job_id),
            )

    def result(self, owner: str, job_id: int):
        row = self.db.execute(
            'SELECT status,result FROM jobs WHERE id=? AND owner=?',
            (job_id, owner),
        ).fetchone()
        if row is None:
            raise LookupError('Job not found')
        return row

    def close(self):
        self.db.close()


def render(title: str) -> str:
    return subprocess.run(
        ['/usr/bin/printf', '%s', title],
        capture_output=True, text=True, check=True, timeout=2,
    ).stdout


class ReportTests(unittest.TestCase):
    def setUp(self):
        self.service = ReportService()
        self.addCleanup(self.service.close)

    def test_persistence_and_literal_output(self):
        title = 'Relatório; revisão "Q4"'
        job = self.service.submit('alice', title)
        self.assertEqual(self.service.result('alice', job), ('pending', None))
        self.service.process(job, render)
        self.assertEqual(self.service.result('alice', job), ('done', title))

    def test_job_isolation(self):
        job = self.service.submit('alice', 'Relatório')
        with self.assertRaises(LookupError):
            self.service.result('bob', job)

    def test_adapter_contract(self):
        with patch('subprocess.run') as run:
            run.return_value.stdout = 'demo'
            render('demo')
            self.assertEqual(run.call_args.args[0], ['/usr/bin/printf', '%s', 'demo'])
            self.assertFalse(run.call_args.kwargs.get('shell', False))

    def test_title_length(self):
        with self.assertRaises(ValueError):
            self.service.submit('alice', 'x' * 201)


if __name__ == '__main__':
    unittest.main()
```

Execute `python3 report_lab.py -v` em Linux. Observe que a pontuação do título permanece intacta. A validação não precisa proibir aspas ou ponto e vírgula porque o adapter não os interpreta como sintaxe de shell. A query parametrizada protege a fronteira SQL; a lista de argumentos protege outra fronteira, a criação do processo. Um controle não substitui o outro.


### 16.1.1 PoC integrada: persistência e execução posterior

Para relacionar o laboratório de shell da seção 6 ao serviço de relatórios, vamos utilizar exclusivamente uma fixture fixa. O adapter abaixo é um instrumento local de teste, não um endpoint nem um executor de títulos arbitrários. Acrescente o trecho ao arquivo antes de `if __name__ == '__main__':`.

```python
FIXTURE = "Relatorio; printf 'LAB_MARKER'"

def legacy_fixture_adapter(title: str) -> str:
    if title != FIXTURE:
        raise ValueError('Only the fixed laboratory fixture is accepted')
    return subprocess.run(
        "printf '%s' " + title,
        shell=True, executable='/bin/sh', capture_output=True,
        text=True, check=True, timeout=2,
    ).stdout

class SecondOrderProof(unittest.TestCase):
    def test_persisted_fixture(self):
        service = ReportService()
        self.addCleanup(service.close)
        job = service.submit('alice', FIXTURE)
        self.assertEqual(service.result('alice', job), ('pending', None))
        service.process(job, legacy_fixture_adapter)
        self.assertEqual(service.result('alice', job), ('done', 'RelatorioLAB_MARKER'))
        fixed_job = service.submit('alice', FIXTURE)
        service.process(fixed_job, render)
        self.assertEqual(service.result('alice', fixed_job), ('done', FIXTURE))
```

Observe a sequência: o INSERT usa parâmetros e preserva o título integralmente. Nesse ponto não há SQL Injection nem execução de shell. O job fica pendente. Somente quando o worker recupera o valor e o adapter o concatena à string de comando é que o shell passa a interpretar a pontuação como gramática. O resultado registrado no banco demonstra essa mudança. No reteste, a mesma fixture atravessa o mesmo banco e o mesmo fluxo, mas chega ao renderizador como argumento literal. Isso permite atribuir a diferença ao adapter, e não ao armazenamento, ao controller ou à fila.

```mermaid
sequenceDiagram
 participant C as Cliente fictício
 participant S as ReportService
 participant D as SQLite
 participant W as Worker local
 C->>S: submit com fixture
 S->>D: INSERT parametrizado
 S-->>C: job ID pendente
 W->>D: SELECT do título
 W->>W: Adapter de laboratório interpreta fixture fixa
 W->>D: Salva saída observada
 C->>S: result com job ID
 S-->>C: Resultado do processamento
```

Esta PoC demonstra o mecanismo de segunda ordem em uma simulação local. Não prova execução remota, nem reproduz um broker Celery real. A correção deve impedir que qualquer título seja interpretado como código, e não simplesmente bloquear a fixture utilizada pelo teste.

### 16.2 O que mudaria em produção?

O exemplo não implementa uma fila distribuída, autenticação real, retries, locking nem transações concorrentes de aquisição de jobs. Em Celery, duas entregas podem ocorrer em certas condições; o worker deve ser idempotente ou coordenar a aquisição do job. O proprietário deve derivar do contexto autenticado, nunca de um campo arbitrário fornecido pelo cliente. O identificador do job não é um mecanismo de autorização por si só.

Se substituirmos `printf` por um renderizador de PDF, surgem novas superfícies de ataque: interpretação de HTML, acesso a arquivos, protocolos de rede, parser de fontes e imagens, opções da CLI e dependências transitivas. O adapter precisa ser revisado novamente. Não basta manter `shell=False` e declarar a integração segura.

### 16.3 Exercício de revisão white-box

Suponha que uma equipe adicione um campo `output_format` e queira usar a mesma função para exportar CSV, PDF e HTML. Antes de escrever código, identifique quais valores pertencem ao domínio, quais executáveis seriam necessários e quais recursos cada worker realmente precisa acessar. Proponha um teste de contrato para demonstrar que o cliente não controla opções arbitrárias. Depois descreva como o teste de integração provaria que títulos legítimos continuam funcionando após a correção.

Uma boa resposta separa autorização, validação do formato, seleção interna do adapter e confinamento do processo. Nenhuma dessas responsabilidades deve depender de uma blacklist de palavras.

## 17. Como estudar este capítulo

Leia primeiro os fundamentos e reproduza os exemplos de argv. Depois execute o laboratório de interpretação fixa e compare saída e argumentos. Passe aos casos reais e desenhe os fluxos de dados sem consultar os diagramas. Finalmente, execute o laboratório de relatórios e tente explicar, com suas próprias palavras, por que persistir um dado não muda sua origem e por que a validação do domínio não substitui o contrato do adapter. Use a cheat sheet apenas depois de conseguir reconstruir esse raciocínio.

## 18. Cheat sheet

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

## 19. Questões de revisão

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

## 20. Referências

- [OWASP OS Command Injection Defense Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/OS_Command_Injection_Defense_Cheat_Sheet.html)
- [OWASP Top 10:2025 — A05 Injection](https://top10.owasp.org/2025/A05_2025-Injection/)
- [OWASP WSTG — Command Injection](https://wstg.owasp.org/latest/11-Injection/09-Command_Injection/)
- [Python subprocess](https://docs.python.org/3/library/subprocess.html)
- [Node.js child_process](https://nodejs.org/api/child_process.html)
- [CWE-78](https://cwe.mitre.org/data/definitions/78.html)
- [CWE-88](https://cwe.mitre.org/data/definitions/88.html)
- [GNU Bash manual](https://www.gnu.org/software/bash/manual/bash.html)

> Nota editorial: foram preservados os temas centrais das anotações. Os exemplos de evasão operacional, leitura de arquivos sensíveis e execução de comandos ofuscados foram substituídos por análise conceitual e demonstrações locais controladas. Os exemplos de outras linguagens são ilustrativos, e não foram executados. A renderização Mermaid no Obsidian não foi testada.


