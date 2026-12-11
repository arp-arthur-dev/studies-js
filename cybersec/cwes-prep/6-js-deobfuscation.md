# JavaScript Deobfuscation

> CWES — Engenharia reversa de JavaScript e análise de aplicações web

## 1. Introdução

A desofuscação (deobfuscation) é o processo de recuperar uma representação compreensível da lógica de um programa ofuscado. É útil em pentests web autorizados, AppSec, engenharia reversa e análise defensiva de malware.

No frontend, o navegador precisa receber código suficiente para executar a aplicação. Minificação e ofuscação podem dificultar a leitura, mas não constituem fronteiras de segurança. A lógica sensível e as decisões de autorização devem permanecer no servidor.

### Conceitos fundamentais

| Conceito | Objetivo | Exemplo |
|---|---|---|
| Minification | Reduzir tamanho | Remover espaços e comentários |
| Bundling | Agrupar módulos | Gerar bundles de uma aplicação React |
| Beautification | Melhorar apresentação | Inserir indentação e quebras de linha |
| Obfuscation | Dificultar compreensão | Renomear identificadores, ocultar strings |
| Deobfuscation | Recuperar significado | Simplificar expressões e resolver referências |
| Encoding | Representar dados em outro formato | Base64, hexadecimal |
| Encryption | Proteger confidencialidade com chave | AES |
| Hashing | Produzir resumo de dados | SHA-256 |

O processo de desofuscação não recupera necessariamente os nomes originais das variáveis, comentários ou arquivos anteriores ao build. Essas informações podem ter sido descartadas.

## 2. Minificação e ofuscação básica

Código original:

```javascript
function log() {
  console.log('HTB JavaScript Deobfuscation Module');
}
log();
```

Representação minificada equivalente:

```javascript
function log(){console.log('HTB JavaScript Deobfuscation Module')}log();
```

O comportamento é equivalente neste exemplo. A minificação pode também renomear identificadores e eliminar código morto. Nem todo código minificado é ofuscado deliberadamente.

### Packing

Um packer pode representar trechos de código por tokens e manter um dicionário para reconstrução. Um padrão clássico é `eval(function(p,a,c,k,e,d){...})`, no qual a função interna retorna uma string que será executada por `eval`.

Os nomes dos parâmetros não são padronizados pela linguagem. Em variantes do packer clássico, frequentemente representam o texto empacotado, a base numérica, a quantidade de entradas, o dicionário e funções ou estruturas auxiliares.

Exemplo didático de representação por dicionário, sem execução dinâmica:

```javascript
const dictionary = ['Module', 'Deobfuscation', 'JavaScript', 'HTB', 'log', 'console'];
const packed = "5.4('3 2 1 0');";
const reconstructed = packed.replace(/\b[0-5]\b/g, token => dictionary[Number(token)]);
console.log(reconstructed);
```

Resultado:

```javascript
console.log('HTB JavaScript Deobfuscation Module');
```

Este exemplo é apenas uma simulação transparente do mecanismo de substituição, não um packer de propósito geral. Em packers reais, tokens podem usar bases diferentes e os algoritmos variam.

**Atenção:** `eval`, `Function` e outras formas de execução dinâmica não devem ser utilizadas para executar conteúdo desconhecido durante a análise.

## 3. Mecanismos de ofuscação avançada

| Técnica | Indício frequente | Efeito na leitura |
|---|---|---|
| Identifier renaming | `_0x14f8`, `_0x437f8b` | Nomes deixam de indicar finalidade |
| String array | Array de strings e índices | Texto fica separado do local de uso |
| String encoding | Base64, escapes hexadecimais | Literais ficam menos reconhecíveis |
| Array rotation | `push()` e `shift()` | Mapeamento inicial de índices é alterado |
| Computed properties | `obj['method']` | Chamadas ficam menos explícitas |
| Constant expressions | `!![]`, `0xb4` | Valores simples parecem complexos |
| Control-flow flattening | Laço e `switch` com estados | Fluxo original fica menos evidente |
| Dead code | Ramos sem efeito observável | Aumenta o ruído da análise |

O código original do caderno contém um exemplo gerado por um obfuscator com array `_0x1ec6`, uma função de rotação e uma função `_0x14f8` que resolve strings e mantém cache. O alfabeto de decodificação utilizado nesse exemplo começa com letras minúsculas, diferentemente do alfabeto Base64 padrão. Portanto, não se deve assumir que `atob()` produzirá o resultado correto para qualquer string encontrada.

### Simplificação de expressões

```javascript
!![]                 // true: arrays são truthy
![]                  // false
0xb4                 // 180
'hel' + 'lo'         // 'hello'
console['log']       // console.log
String.fromCharCode(65, 66) // 'AB'
```

Uma propriedade computada só pode ser convertida para notação de ponto quando o nome resolvido é um identificador válido. A simplificação também deve respeitar coerções de tipo e efeitos colaterais.

### String array: exemplo didático

```javascript
const strings = ['log', 'Hello'];
console[strings[0]](strings[1]);
```

Equivalente:

```javascript
console.log('Hello');
```

A presença de identificadores hexadecimais ou de um array de strings não comprova comportamento malicioso.

## 4. Metodologia de análise

```mermaid
flowchart TD
 A[Preservar arquivo original] --> B[Inspecionar sem executar]
 B --> C[Formatar uma cópia]
 C --> D[Identificar padrões e dependências]
 D --> E[Resolver constantes e strings]
 E --> F[Mapear funções e fluxo de dados]
 F --> G[Documentar comportamento e hipóteses]
 G --> H[Validar em laboratório autorizado se necessário]
```

### Análise estática e dinâmica

- **Estática:** examinar código, literais, estrutura sintática e referências sem executar o programa.
- **Dinâmica:** observar comportamento em execução, quando necessário, em ambiente descartável e isolado, sem credenciais pessoais e com acesso de rede controlado.

Não considere um contexto `node:vm`, uma aba anônima ou um contêiner padrão como isolamento suficiente para código hostil. Não cole scripts desconhecidos no DevTools de uma sessão autenticada.

### Preservação e busca local

```bash
sha256sum secret.js
cp secret.js secret.analysis.js
rg -n 'eval|XMLHttpRequest|fetch|atob|fromCharCode|decodeURIComponent' secret.analysis.js
```

A busca textual ajuda na triagem, mas pode perder chamadas construídas dinamicamente ou encontrar palavras em comentários. Não substitui a leitura do código.

## 5. Beautification

No Firefox, abra o DevTools, selecione Debugger e procure o recurso Pretty Print (`{}`). Em navegadores Chromium, o recurso equivalente costuma estar em Sources. A localização pode variar conforme a versão.

Formatadores locais também são úteis, como Prettier e js-beautify. Utilize instalações confiáveis e uma cópia do arquivo. Em um ambiente com Prettier previamente instalado:

```bash
prettier secret.js > secret.pretty.js
```

O formatador não precisa executar o programa para formatá-lo. Entretanto, evite carregar configurações ou plugins não confiáveis de projetos desconhecidos.

### Source maps

Source maps podem associar posições do bundle ao código-fonte original. Um comentário como `//# sourceMappingURL=app.js.map` indica uma referência possível. A disponibilidade e o conteúdo dependem da configuração de build.

Um source map público não é automaticamente uma vulnerabilidade, mas pode revelar comentários, caminhos internos ou código que não se pretendia publicar. A exposição de segredos deve ser avaliada independentemente da existência de source maps.

## 6. Deobfuscation e engenharia reversa

### Exemplo do módulo: generateSerial

As anotações originais incluem um script empacotado que, após a reconstrução, define uma função `generateSerial`. A versão abaixo corrige as quebras de linha inválidas e utiliza um marcador para o valor da flag, preservando a lógica relevante:

```javascript
function generateSerial() {
  var flag = 'HTB{EXEMPLO}';
  var xhr = new XMLHttpRequest();
  var url = '/serial.php';
  xhr.open('POST', url, true);
  xhr.send(null);
}
```

| Elemento | Interpretação |
|---|---|
| `flag` | Variável local; não é enviada pela função mostrada |
| `new XMLHttpRequest()` | Cria um objeto para comunicação HTTP |
| `/serial.php` | Caminho relativo à origem do documento, começando na raiz |
| `POST` | Método da requisição |
| `true` | Modo assíncrono |
| `send(null)` | Envia a requisição sem corpo explícito |

A declaração da função não implica sua execução. Além disso, o trecho não contém um handler para tratar a resposta. A função pode ser chamada por outro script ou evento da página, o que precisaria ser verificado.

A resposta registrada no laboratório nas anotações é uma string em Base64. Isso demonstra que a análise do frontend pode ajudar a compreender o contrato HTTP; não demonstra, isoladamente, falha de autenticação ou autorização.

### APIs e análise de tráfego

Em aplicações próprias ou laboratórios autorizados, correlacione a lógica JavaScript com a aba Network e com Burp Suite ou ZAP. Observe método, URL, corpo, Content-Type, cookies, tokens, status e resposta. Uma rota presente no frontend não é necessariamente pública, e uma rota ausente na interface não é necessariamente protegida.

Em um projeto Next.js, por exemplo, diferencie código executado no servidor e código entregue ao cliente. Variáveis inseridas em bundles de cliente não podem ser tratadas como segredos.

## 7. Encoding e decoding

### Base64

Base64 representa bytes usando um alfabeto de 64 símbolos. O formato padrão usa `A-Z`, `a-z`, `0-9`, `+` e `/`, com `=` como padding quando necessário. Base64url substitui `+` e `/` por `-` e `_`; o padding pode ser omitido conforme o protocolo.

```bash
printf '%s' 'teste' | base64
# dGVzdGU=
printf '%s' 'dGVzdGU=' | base64 -d
# teste
```

A saída original `dGVzdGUK` corresponde a `teste` seguido de LF (`0a`), pois `echo` normalmente acrescenta uma quebra de linha.

Em Python:

```python
import base64

encoded = base64.b64encode('teste'.encode('utf-8')).decode('ascii')
print(encoded)
print(base64.b64decode(encoded, validate=True).decode('utf-8'))
```

Decodificar Base64 produz bytes, que não necessariamente representam texto UTF-8.

### Hexadecimal

Cada byte é representado por dois dígitos hexadecimais.

```bash
printf '%s' 'teste' | xxd -p
# 7465737465
printf '%s' '7465737465' | xxd -r -p
# teste
```

Em Python:

```python
print(b'teste'.hex())
print(bytes.fromhex('7465737465').decode('utf-8'))
```

### ROT13

ROT13 desloca cada letra do alfabeto latino em 13 posições. É um caso particular da cifra de César, sem segurança criptográfica moderna. Aplicar duas vezes recupera o original.

```bash
printf '%s\n' 'teste' | tr 'A-Za-z' 'N-ZA-Mn-za-m'
# grfgr
printf '%s\n' 'grfgr' | tr 'A-Za-z' 'N-ZA-Mn-za-m'
# teste
```

### Outras representações

| Representação | Exemplo | Observação |
|---|---|---|
| URL encoding | `hello%20world` | Percent-encoding |
| Unicode escape JS | `\u0041` | Representa A |
| Hex escape JS | `\x41` | Representa A |
| HTML entity | `&amp;` | Representa & em contexto HTML |
| JSON escape | `\n` | Representa quebra de linha em string JSON |

Um mesmo valor pode ter múltiplas camadas de representação. Decodifique uma camada por vez, preservando os resultados intermediários. Aparência não é prova do formato; valide a hipótese.

## 8. Skill Assessment — revisão das anotações

O exercício original apresenta concatenação de strings, nomes de propriedades entre colchetes, coerção booleana e uma função `apiKeys` que declara uma flag e constrói o caminho `/keys.php`.

Exemplo reduzido, com marcadores no lugar das flags do exercício:

```javascript
function apiKeys() {
  var flag = 'HTB{' + 'EXEMPLO' + '}';
  var xhr = new XMLHttpRequest();
  var endpoint = '/keys' + '.php';
  xhr['open']('POST', endpoint, !![]);
  xhr['send'](null);
}
```

Forma simplificada:

```javascript
function apiKeys() {
  var flag = 'HTB{EXEMPLO}';
  var xhr = new XMLHttpRequest();
  xhr.open('POST', '/keys.php', true);
  xhr.send(null);
}
```

A segunda mensagem do exercício usa `console['log']` e concatenação de literais. O raciocínio é o mesmo: resolver constantes sem executar o script.

As flags originais foram preservadas no apêndice para consulta pessoal, mas não são necessárias para entender a técnica.

## 9. Perspectiva AppSec e desenvolvimento seguro

- Nunca confie em validações, papéis ou permissões definidos apenas no cliente.
- Não coloque credenciais privadas, tokens de serviço ou chaves de assinatura em bundles frontend.
- Implemente autenticação e autorização no backend em cada operação relevante.
- Utilize CSP como defesa em profundidade; evite `unsafe-eval` quando a aplicação não necessita dele.
- Revise dependências e artefatos de build, além do código-fonte.
- Gerencie source maps conforme a política de publicação e observabilidade.
- Não envie código proprietário ou amostras suspeitas para serviços online sem autorização.

## 10. Troubleshooting

| Sintoma | Possível explicação | Próxima ação |
|---|---|---|
| Código formatado ainda ilegível | Ofuscação além da minificação | Identificar arrays, constantes e funções de resolução |
| Base64 inválido | Padding, alfabeto ou formato diferente | Conferir representação antes de decodificar |
| Bytes ilegíveis | Conteúdo binário ou encoding de texto diferente | Inspecionar bytes em hexadecimal |
| Flag com quebras de linha | Formatação introduziu caracteres | Conferir literais originais |
| Função HTTP não gera tráfego | Função declarada, mas não chamada | Inspecionar referências e eventos |
| Código depende de `window` | Dependência do ambiente browser | Analisar APIs e contexto sem executar código desconhecido |

## 11. Cheat sheet

```bash
# Integridade e cópia
sha256sum secret.js
cp secret.js secret.analysis.js
# Formatação (Prettier instalado)
prettier secret.js > secret.pretty.js
# Base64
printf '%s' 'teste' | base64
printf '%s' 'dGVzdGU=' | base64 -d
# Hex
printf '%s' 'teste' | xxd -p
printf '%s' '7465737465' | xxd -r -p
# ROT13
printf '%s' 'teste' | tr 'A-Za-z' 'N-ZA-Mn-za-m'
```

## 12. Questões de revisão

1. Qual a diferença entre minificação, beautification e desofuscação?
2. Por que formatar um código não recupera necessariamente sua lógica original?
3. O que `!![]` representa e por quê?
4. Qual a diferença entre uma função declarada e uma função chamada?
5. O que o terceiro argumento de `XMLHttpRequest.open` representa?
6. Por que `echo teste | base64` difere de `printf '%s' teste | base64`?
7. Por que Base64 não protege segredos?
8. Por que encontrar uma rota em um bundle não comprova uma falha de autorização?
9. O que um source map pode revelar?
10. Por que não se deve executar código desconhecido no console de uma sessão autenticada?

### Gabarito resumido

1. Redução de tamanho, melhoria visual e recuperação de significado, respectivamente.
2. A formatação não resolve automaticamente expressões, strings ou fluxo de controle.
3. `true`, pois arrays são objetos truthy.
4. A declaração define a função; a chamada executa seu corpo.
5. Indica execução assíncrona quando `true`.
6. `echo` geralmente acrescenta LF.
7. A representação é reversível sem chave secreta.
8. A autorização depende das verificações no servidor.
9. Mapeamentos ao código original e, em alguns casos, seu conteúdo.
10. O script pode acessar dados da sessão e realizar ações no contexto da página.

## 13. Referências para consulta

- MDN — JavaScript: https://developer.mozilla.org/en-US/docs/Web/JavaScript
- MDN — XMLHttpRequest: https://developer.mozilla.org/en-US/docs/Web/API/XMLHttpRequest
- MDN — Source map: https://developer.mozilla.org/en-US/docs/Glossary/Source_map
- RFC 4648 — Base encodings: https://www.rfc-editor.org/rfc/rfc4648
- Prettier: https://prettier.io/docs/
- OWASP Cheat Sheet Series: https://cheatsheetseries.owasp.org/
- HTB Academy (referência original): https://academy.hackthebox.com/module/details/38

As anotações originais também citam BeautifyTools, javascript-minifier.com, obfuscator.io, beautifier.io, UnPacker de Matthew Flaschen e Boxentriq Cipher Identifier. São referências históricas do estudo, não recomendações verificadas de segurança ou disponibilidade. Prefira ferramentas locais para material sensível.

## Apêndice — resultados registrados no laboratório original

```text
HTB{1_4m_7h3_53r14l_g3n3r470r!}
N2gxNV8xNV9hX3MzY3IzN19tMzU1NGcz
HTB{n3v3r_run_0bfu5c473d_c0d3!}
HTB{j4v45cr1p7_3num3r4710n_15_k3y}
```

> Nota de revisão: exemplos longos gerados por packers foram substituídos por exemplos menores para facilitar a compreensão. Preserve o arquivo original como referência das amostras completas. Os resultados do laboratório são registros do autor, não resultados reproduzidos nesta revisão.
