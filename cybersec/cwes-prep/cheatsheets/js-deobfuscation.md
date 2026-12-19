# JS Deobfuscation

## Abordagem

Deobfuscation de código é uma skill importante se queremos ser hábeis em code análise e engenharia reversa.

**Fluxo**:

1. Identificar tipo de ofuscação (packer `eval(...)` vs `obfuscator.io` string array vs minified)

2. Beautify (DevTools Pretty, beautifier.io, js-beautify)

3. Deobfuscar (UnPacker para packers, synchrony para obfuscator.io)

4. Executar em sandbox para ver output (DevTools, Node `vm`)


## Ofuscação básica - packer

Função original:

```javascript
function log() {
  console.log('HTB JavaScript Deobfuscation Module');
}
```


Minified (https://javascript-minifier.com/):

```javascript
function log(){console.log("HTB JavaScript Deobfuscation Module")}
```

Ofuscado (http://beautifytools.com/javascript-obfuscator.php):

```javascript
eval(function(p,a,c,k,e,d){e=function(c){return c};if(!''.replace(/^/,String)){while(c--){d[c]=k[c]||c}k=[function(e){return d[e]}];e=function(){return'\\w+'};c=1};while(c--){if(k[c]){p=p.replace(new RegExp('\\b'+e(c)+'\\b','g'),k[c])}}return p}('5.4(\'3 2 1 0\');',6,6,'Module|Deobfuscation|JavaScript|HTB|log|console'.split('|'),0,{}))
```

Uma ferramenta **packer** de ofuscação geralmente tenta converter todas as palavras e símbolos do código em uma lista de dicionário e então referir a elas usando a função `(p,a,c,k,e,d)` para reconstruir o código original durante a execução.


| Parâmetro | Significado |
|---|---|
| `p` | Payload (código com placeholders) |
| `a` | Base numérica (36 ou 62) |
| `c` | Contagem de palavras no dicionário |
| `k` | Dicionário (array de palavras) |
| `e` | Função de encoding (índice -> placeholder) |
| `d` | Dicionário temporário |

**Caveat**: o site `beautifytools.com/javascript-obfuscator.php` é um **obfuscator**, não deobfuscator. Para deobfuscar, usar `beautifier.io` + `matthewfl.com/unPacker.html`.


### Ofuscação avançada - `obfuscator.io`

`https://obfuscator.io`

Antes de ofuscar, vamos mudar de `String Array Encoding` para `Base64`.

**Resultado**

```javascript
var _0x1ec6=['Bg9N','sfrciePHDMfty3jPChqGrgvVyMz1C2nHDgLVBIbnB2r1Bgu='];(function(_0x13249d,_0x1ec6e5){var _0x14f83b=function(_0x3f720f){while(--_0x3f720f){_0x13249d['push'](_0x13249d['shift']());}};_0x14f83b(++_0x1ec6e5);}(_0x1ec6,0xb4));var _0x14f8=function(_0x13249d,_0x1ec6e5){_0x13249d=_0x13249d-0x0;var _0x14f83b=_0x1ec6[_0x13249d];if(_0x14f8['eOTqeL']===undefined){var _0x3f720f=function(_0x32fbfd){var _0x523045='abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+/=',_0x4f8a49=String(_0x32fbfd)['replace'](/=+$/,'');var _0x1171d4='';for(var _0x44920a=0x0,_0x2a30c5,_0x443b2f,_0xcdf142=0x0;_0x443b2f=_0x4f8a49['charAt'](_0xcdf142++);~_0x443b2f&&(_0x2a30c5=_0x44920a%0x4?_0x2a30c5*0x40+_0x443b2f:_0x443b2f,_0x44920a++%0x4)?_0x1171d4+=String['fromCharCode'](0xff&_0x2a30c5>>(-0x2*_0x44920a&0x6)):0x0){_0x443b2f=_0x523045['indexOf'](_0x443b2f);}return _0x1171d4;};_0x14f8['oZlYBE']=function(_0x8f2071){var _0x49af5e=_0x3f720f(_0x8f2071);var _0x52e65f=[];for(var _0x1ed1cf=0x0,_0x79942e=_0x49af5e['length'];_0x1ed1cf<_0x79942e;_0x1ed1cf++){_0x52e65f+='%'+('00'+_0x49af5e['charCodeAt'](_0x1ed1cf)['toString'](0x10))['slice'](-0x2);}return decodeURIComponent(_0x52e65f);},_0x14f8['qHtbNC']={},_0x14f8['eOTqeL']=!![];}var _0x20247c=_0x14f8['qHtbNC'][_0x13249d];return _0x20247c===undefined?(_0x14f83b=_0x14f8['oZlYBE'](_0x14f83b),_0x14f8['qHtbNC'][_0x13249d]=_0x14f83b):_0x14f83b=_0x20247c,_0x14f83b;};console[_0x14f8('0x0')](_0x14f8('0x1'));
```


## Deobfuscation - Beaytify

No firefox, quando encontrarmos um js assim, vamos na aba debugger do devtools e clicamos em **Pretty Print**, que é o ícone de chaves na parte de baixo.

Além disso, podemos utilizar muitas ferramentas online e plugins de editor de código, como **Prettier** ou **Beautifier**.


`secret.js`:

```javascript
eval(function (p, a, c, k, e, d) { e = function (c) { return c.toString(36) }; if (!''.replace(/^/, String)) { while (c--) { d[c.toString(a)] = k[c] || c.toString(a) } k = [function (e) { return d[e] }]; e = function () { return '\\w+' }; c = 1 }; while (c--) { if (k[c]) { p = p.replace(new RegExp('\\b' + e(c) + '\\b', 'g'), k[c]) } } return p }('g 4(){0 5="6{7!}";0 1=8 a();0 2="/9.c";1.d("e",2,f);1.b(3)}', 17, 17, 'var|xhr|url|null|generateSerial|flag|HTB|flag|new|serial|XMLHttpRequest|send|php|open|POST|true|function'.split('|'), 0, {}))
```

`https://beautifier.io/`

`js-beautify` CLI:

```bash
npm install -g js-beautify
js-beautify secret.js > secret.pretty.js
```

## Deobfuscate - UnPacker

`https://matthewfl.com/unPacker.html`

O UnPacker executa o `eval(...)` em ambiente controlado e captura a string resultante, sem executá-la de fato. Útil para packers `eval(function(p,a,c,k,e,d){...})`.

**Resultado**

```javascript
function generateSerial()
	{
	var flag="HTB
		{
		1_4m_7h3_53r14l_g3n3r470r!
	}
	";
	var xhr=new XMLHttpRequest();
	var url="/serial.php";
	xhr.open("POST",url,true);
	xhr.send(null)
}
```

**Nota**: o flag é `HTB{1_4m_7h3_53r14l_g3n3r470r!}`


Agora, vamos investigar o endpoint `/serial.php`.

```bash
curl -s http://IP:PORTA/serial.php -X POST
```

**Saída**:

```bash
N2gxNV8xNV9hX3MzY3IzN19tMzU1NGcz
```

Decodificando o base64:

```bash
echo N2gxNV8xNV9hX3MzY3IzN19tMzU1NGcz | base64 -d
# Saída: 7h15_15_a_s3cr3t_m3554g3
```


## Decodificando

### Base64

```bash
echo teste | base64
echo dGVzdGUK | base64 -d
```

Flag `-n`:

```bash
echo -n teste | base64
# Saída: dGVzdGU= (sem o \n)
```

### Hex

```bash
echo teste | xxd -p
echo 74657374650a | xxd -p -r
```

**Nota**: `echo` adiciona `\n` (0x0a). Para evitar, `echo -n teste | xxd -p` -> `7465737465`.


### Rot13

```bash
echo teste | tr 'A-Za-z' 'N-ZA-Mn-za-m'
echo grfgr | tr 'A-Za-z' 'N-ZA-Mn-za-m'
```


### Outros

```text
https://www.boxentriq.com/code-breaking/cipher-identifier
```

- `CyberChef` (https://gchq.github.io/CyberChef/): "for magic" detecta encoding
- `dCode` (https://www.dcode.fr/): identificação de cifras
- `base64decode.org`, `hexed.it`


## `synchrony` - deobfuscação de `obfuscator.io`

`synchrony` é uma ferramenta Python para deobfuscar código gerado pelo `obfuscator.io` (string array + base64 + RC4 + control flow flattening)

```bash
pip install synchrony
synchrony -i obfuscated.js -o deobfuscated.js
```

**Nota**: `synchrony` é estático (não executa o código), diferente do UnPacker.


## Outras ferramentas de deobfuscação

- `deobfuscate.io`: ferramenta online
- `JS Nine` (http://jsnice.org/): beautify + rename
- `AST` (Babel/esprima): técnica avanaçda


**Exemplo com Babel**:

```javascript
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const generate = require('@babel/generator').default;

const code = `var _0x1ec6=['Bg9N'];`;
const ast = parser.parse(code);

traverse(ast, {
    StringLiteral(path) {
        // transformar strings
    }
});

const output = generate(ast, {}, code);
```

`source-maps`:

```bash
curl http://target.com/secret.js | grep sourceMappingURL
```


Se presente (`//# sourceMappingURL=...`), o browser mapeia de volta ao original.

`Node.js` `vm` module (sandbox):

```javascript
const vm = require('vm');
const code = `eval(function(p,a,c,k,e,d){...})`;
vm.runInNewContext(code, { console: { log: () => {} } });
```

## Técnicas do `obfuscator.io`

| Técnica| O que faz |
|---|---|
| String Array |	Move strings para um array |
| String Array | Encoding	Base64, RC4, etc. |
| String Array | Rotation	Rotaciona o array |
| String Array | Shuffling	Embaralha o array |
| String Array | Indexing	Usa índices para acessar strings |
| String Array | Calls	Usa funções para acessar strings |
| Control Flow | Flattening	Embaralha o fluxo de controle |
| Dead Code Injection |	Insere código morto |
| Self-defending | Código se auto-defende |
| Debug protection | Anti-debug |
| Identifier Names Generator | Nomes hexadecimal |
| Rename Globals | Renomeia globais |
| Rename Properties | Renomeia propriedades |
| Transform Object Keys | Transforma chaves de objeto |
| Disable Console Output | Desabilita console |
| Compact | Compacta código |
| Simplify | Simplifica código |
| Split Strings | Divide strings |
| Unicode Escape Sequence | Unicode escape |
| Numbers To Expressions | Números → expressões |
| Predicate | Predicados |

