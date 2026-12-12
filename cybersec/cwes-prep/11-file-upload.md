# File Upload Vulnerabilities

> CWES — capítulo de estudo aprofundado. Base: `11-file-upload.md`. Os exemplos novos são laboratórios locais com dados fictícios. Os casos arquiteturais são representativos, não relatos de incidentes específicos.

## 1. Introdução: um arquivo não é apenas um arquivo

Imagine uma aplicação de gestão de colaboradores que permite atualizar a fotografia do perfil. A funcionalidade parece simples: receber uma imagem, salvá-la e devolver sua URL. Entretanto, uma única operação pode envolver o navegador, um proxy reverso, um parser multipart, uma aplicação, um sistema de arquivos, um serviço de armazenamento e um worker que gera miniaturas. Cada componente interpreta uma parte diferente da entrada.

O erro mais comum ao analisar uploads é pensar exclusivamente na extensão. O nome é apenas um atributo fornecido pelo cliente. O conteúdo é uma sequência de bytes. O significado desses bytes depende do componente que os consome. Uma imagem pode carregar metadados textuais; um documento pode conter estruturas complexas; um arquivo aceito pela aplicação pode receber tratamento inesperado pelo servidor HTTP.

Por isso, o problema central de insecure file upload é uma quebra de fronteira de confiança: a aplicação permite que dados não confiáveis cheguem a uma operação cujo comportamento não foi suficientemente limitado.

```mermaid
flowchart TD
 A[Cliente] --> B[Parser multipart]
 B --> C[Validação e autorização]
 C --> D[Armazenamento]
 D --> E[Worker de processamento]
 D --> F[Entrega HTTP]
 E --> G[Parser de imagem ou documento]
 F --> H[Navegador]
```

A vulnerabilidade pode surgir em qualquer uma dessas etapas. Um arquivo pode ser armazenado corretamente e ainda causar XSS quando seus metadados forem exibidos. Pode ser privado e ainda provocar consumo excessivo de memória em um worker. Pode ser um PNG perfeitamente válido e pertencer a outro usuário, tornando sua exposição uma falha de autorização.

### 1.1 Arbitrary File Upload, unrestricted upload e impacto

Unrestricted file upload descreve a ausência ou insuficiência de restrições sobre arquivos recebidos. Arbitrary file upload enfatiza a capacidade de escolher conteúdo ou tipo fora da política prevista. Nenhum dos termos, sozinho, comprova execução remota. A autenticação também é uma dimensão independente: uma falha acessível apenas a usuários autenticados ainda pode ser grave.

| Capacidade demonstrada | Impacto possível | Condição adicional |
|---|---|---|
| Armazenar conteúdo arbitrário | Abuso do armazenamento | Quotas ausentes ou publicação indevida |
| Publicar HTML ativo | Stored XSS | Contexto de navegação e origem relevantes |
| Influenciar destino | Sobrescrita | Permissão de escrita e resolução insegura de caminhos |
| Acionar parser | Falha de processamento | Parser vulnerável ou limites inadequados |
| Armazenar código interpretável | RCE potencial | Um componente executa o conteúdo e possui privilégios |

Não confunda uma resposta 200 com comprovação de todos esses impactos. Uma PoC deve demonstrar exatamente a capacidade alegada.

## 2. Anatomia de uma requisição multipart

Um formulário HTML comum usa `multipart/form-data` para transmitir arquivos. O navegador cria um boundary, delimitador que separa as partes do corpo. Cada parte pode ter seu próprio Content-Disposition e Content-Type. O servidor extrai nome do campo, nome original do arquivo e conteúdo. Esses dados continuam não confiáveis após o parsing.

```html
<form action="/avatar" method="post" enctype="multipart/form-data">
  <input type="file" name="uploadFile" accept="image/png">
  <button>Enviar</button>
</form>
```

Exemplo ilustrativo de mensagem HTTP (o cliente deve calcular o Content-Length real):

```http
POST /avatar HTTP/1.1
Host: localhost:8000
Content-Type: multipart/form-data; boundary=demo-boundary

--demo-boundary
Content-Disposition: form-data; name="uploadFile"; filename="notes.txt"
Content-Type: text/plain

CWES_UPLOAD_MARKER
--demo-boundary--
```

O Content-Type externo descreve o envelope multipart. O Content-Type interno descreve a declaração sobre aquela parte. Nenhum deles é uma garantia de que os bytes correspondem ao tipo declarado. O atributo `accept` apenas orienta o seletor de arquivos do navegador; não é uma regra aplicada pelo servidor.

```mermaid
flowchart LR
 A[Corpo HTTP] --> B[Parser multipart]
 B --> C[Nome original]
 B --> D[Tipo declarado]
 B --> E[Bytes recebidos]
 C --> F[Política do servidor]
 D --> F
 E --> F
```

## 3. Reconhecimento e metodologia

Antes de avaliar uma funcionalidade, entenda sua finalidade. Um avatar deve ser uma imagem raster pequena. Um repositório corporativo pode aceitar PDF e documentos Office. Um importador de dados talvez aceite CSV ou ZIP. A política legítima muda conforme o negócio.

A extensão `index.php` pode indicar PHP, mas rotas, proxies e servidores estáticos tornam fingerprinting inconclusivo. Wappalyzer, headers, cookies, HTML e mensagens de erro são evidências auxiliares, não prova de uma implementação particular. Em white-box, prefira examinar código, dependências, configuração do servidor e infraestrutura.

No Burp ou ZAP, capture primeiro uma requisição válida do próprio laboratório. Registre código HTTP, corpo, identificador retornado e comportamento posterior. Teste uma variável por vez com arquivos inofensivos: nome, tipo declarado, tamanho ou estrutura. Verifique se a aceitação significa armazenamento, processamento ou somente entrada na fila. Em aplicações assíncronas, consulte o estado final do job.

## 4. Validação client-side e server-side

O frontend proporciona feedback rápido, mas é controlado pelo cliente. Mesmo que React ou JavaScript rejeitem um arquivo, o backend recebe requisições HTTP independentes dessa interface. A propriedade `file.type` também não representa uma inspeção confiável de todo o conteúdo.

```javascript
function validateForUX(file) {
  return file.type === 'image/png' && file.size <= 1024 * 1024;
}
```

Esse código é útil para evitar que usuários enviem acidentalmente arquivos incompatíveis, mas não substitui a política de segurança. A correção não consiste em ofuscar o JavaScript: consiste em repetir e fortalecer a validação do lado que controla o recurso.

## 5. Extensões, regex e divergência de interpretação

Uma denylist precisa antecipar todos os nomes que poderiam ser interpretados de maneira perigosa. Ela também depende da configuração e da plataforma. Uma allowlist responde a uma pergunta mais apropriada: quais formatos o negócio realmente necessita? Contudo, uma expressão regular mal construída pode implementar incorretamente essa intenção.

### 5.1 PoC: erro de ancoragem, sem execução de arquivos

Considere um portal que permite importar arquivos CSV. Um desenvolvedor escreve a seguinte validação pensando que verifica a extensão final:

```python
import re

def vulnerable(name):
    return bool(re.search(r'\.csv', name, re.I))

def corrected(name):
    return bool(re.fullmatch(r'[a-zA-Z0-9_-]+\.csv', name, re.I))

for name in ('report.csv', 'report.csv.txt', 'report.txt'):
    print(name, vulnerable(name), corrected(name))
```

Saída esperada:

```text
report.csv True True
report.csv.txt True False
report.txt False False
```

A PoC funciona porque `search` pergunta se existe uma correspondência em qualquer posição, não se toda a string pertence à linguagem aceita. `report.csv.txt` contém a substring `.csv`; a expressão vulnerável não precisa consumir o restante do nome. `fullmatch` exige que toda a string satisfaça a política. A mesma ideia explica a fragilidade do regex PHP presente nas anotações originais, que não delimita corretamente o final do nome e ainda apresenta erros de sintaxe.

Observe que a versão corrigida é deliberadamente restritiva para um importador CSV; não é uma regra universal para todos os nomes de arquivos. Também não valida conteúdo.

### 5.2 Extensões duplas e reverse double extensions

O caso importante não é simplesmente contar pontos no nome. É investigar se dois componentes adotam regras diferentes. A aplicação pode escolher o último sufixo; o servidor pode associar metadados a múltiplas extensões; uma expressão de configuração pode procurar uma ocorrência intermediária. A documentação do Apache mod_mime explica que múltiplas extensões podem participar da associação de metadados e handlers.

```mermaid
flowchart TD
 A[Mesmo nome de arquivo] --> B[Aplicação: política de sufixo final]
 A --> C[Servidor: regras de associação]
 B --> D[Tipo aceito]
 C --> E[Handler selecionado]
 D --> F{Interpretações coerentes?}
 E --> F
 F -->|Não| G[Risco de processamento inesperado]
 F -->|Sim| H[Verificar demais controles]
```

No exemplo original, uma regra Apache `FilesMatch` não ancorada ilustra essa divergência. Ela não representa comportamento universal do Apache nem prova que qualquer instalação PHP execute arquivos com múltiplos sufixos. A seleção depende de módulos, configuração efetiva, contexto de diretório e integração com o runtime. Para eliminar a classe de risco, armazene uploads fora do espaço executável e faça a entrega por um componente estático ou endpoint autorizado, sem handlers de scripts.

### 5.3 Normalização, caracteres especiais e diferenças Windows/POSIX

Nomes atravessam parsing HTTP, bibliotecas, armazenamento e sistemas de arquivos. Cada camada pode tratar espaços, pontos, Unicode e separadores de maneira distinta. Percent encoding não é automaticamente decodificado em todos os campos multipart. Null bytes são rejeitados por APIs modernas de filesystem em diversos ambientes. No Windows existem nomes reservados, regras sobre pontos e espaços finais e streams alternativos em NTFS. Esses comportamentos são dependentes da API e não devem ser tratados como equivalentes entre sistemas.

Em vez de tentar construir uma denylist universal, gere a chave física do objeto no servidor. Preserve o nome original apenas como metadado, com comprimento limitado e tratamento contextual na exibição. Isso evita que a escolha do caminho físico dependa da interpretação de um nome fornecido pelo cliente.

## 6. Content-Type, MIME e magic bytes

MIME é uma convenção de identificação de tipos de mídia. O MIME declarado em um upload e o tipo inferido por uma ferramenta são evidências distintas. `file` utiliza regras de identificação; `file --mime-type` mostra uma representação de tipo MIME, enquanto `file` sem opções retorna uma descrição legível. `ASCII text` não é, por si só, uma string MIME.

```bash
printf 'CWES_UPLOAD_MARKER\n' > notes.png
file notes.png
file --mime-type notes.png
xxd -l 32 notes.png
```

Espera-se que um arquivo textual continue sendo identificado como texto mesmo com extensão PNG. Isso demonstra que extensão e conteúdo não são equivalentes.

### 6.1 PoC: assinatura não é validação estrutural

O PNG começa com oito bytes de assinatura, seguidos de chunks estruturados. O primeiro chunk obrigatório é IHDR, que descreve dimensões e características. Há também dados de imagem e um terminador IEND. Um verificador de assinatura não examina necessariamente esses elementos.

```python
from io import BytesIO
from PIL import Image, UnidentifiedImageError

SIGNATURE = b'\x89PNG\r\n\x1a\n'
truncated = SIGNATURE
print('Assinatura reconhecida:', truncated.startswith(SIGNATURE))
try:
    with Image.open(BytesIO(truncated)) as image:
        image.load()
except (UnidentifiedImageError, OSError):
    print('Parser rejeitou: imagem incompleta')
```

A saída esperada contém `True` e a rejeição do parser. O exemplo não tenta executar código nem disfarçar um script; isola a diferença entre reconhecer uma assinatura e consumir uma estrutura válida. Mesmo um parser que abre a imagem pode carregar os pixels de forma lazy; por isso, a decodificação precisa ocorrer sob limites de recursos.

```mermaid
flowchart LR
 A[Bytes recebidos] --> B[Assinatura]
 B --> C[Parser do formato]
 C --> D[Decodificação limitada]
 D --> E[Imagem recodificada]
```

## 7. Armazenamento, acesso e execução

Nas anotações originais, o arquivo PHP que imprime Hello demonstra uma distinção importante: armazenar um arquivo e interpretar seu conteúdo são operações diferentes. Um endpoint pode retornar o texto original, negar acesso ou delegar a execução a um runtime. Uma webshell é código que fornece uma interface de execução; uma reverse shell acrescenta uma conexão de retorno. São consequências de uma fronteira de execução já comprometida, não sinônimos de upload arbitrário. Neste capítulo as demonstrações práticas usam marcadores de conteúdo e não implantam shells.

No mundo real, o serviço pode usar S3, Azure Blob Storage ou armazenamento local. Um bucket não executa PHP por padrão; ainda assim, um conteúdo HTML servido na origem errada pode gerar risco no navegador. Um worker que baixa objetos para processamento introduz outra fronteira de confiança.

### 7.1 PoC: persistência e autorização independentes

Considere um serviço de documentos em que o identificador do objeto é conhecido por dois usuários de teste. O exemplo usa somente dados em memória.

```python
records = {'demo': ('alice', b'CWES_PRIVATE_MARKER')}

def vulnerable_download(user, object_id):
    return records[object_id][1]

def safe_download(user, object_id):
    owner, data = records[object_id]
    if owner != user:
        raise PermissionError('Acesso negado')
    return data

assert vulnerable_download('bob', 'demo') == b'CWES_PRIVATE_MARKER'
try:
    safe_download('bob', 'demo')
except PermissionError:
    print('Acesso cruzado bloqueado')
assert safe_download('alice', 'demo') == b'CWES_PRIVATE_MARKER'
```

O problema não está no arquivo. A função vulnerável recupera o objeto sem aplicar a política de acesso ao recurso. Um UUID imprevisível reduz descoberta casual, mas não substitui autorização. Em sistemas multi-tenant, considere tenant, proprietário, escopo e estado do objeto.

## 8. Limited File Upload: quando o tipo é permitido

Uma aplicação pode restringir perfeitamente as extensões e ainda oferecer superfícies relevantes. A razão é que formatos são linguagens de dados consumidas por parsers; alguns também contêm conteúdo ativo, referências externas ou estruturas comprimidas.

### 8.1 Stored XSS por metadados

O comentário EXIF de uma imagem é texto controlado pelo autor do arquivo. Se um worker extrai esse texto e o frontend o insere em `innerHTML`, o navegador interpreta a entrada como markup. A imagem pode continuar válida; o sink inseguro está na interface que mostra seus metadados.

```mermaid
flowchart TD
 A[Imagem válida] --> B[Extração EXIF]
 B --> C[Comentário persistido]
 C --> D[API JSON]
 D --> E[Frontend]
 E --> F[innerHTML: interpreta HTML]
 E --> G[textContent: cria texto]
```

PoC local: salve o HTML abaixo como `metadata-demo.html` e abra no navegador. Os dados simulam a saída de um extrator de EXIF. Não há rede nem captura de dados.

```html
<!doctype html>
<meta charset="utf-8">
<div id="unsafe"></div><div id="safe"></div>
<script>
const comment = '<b>CWES_METADATA_MARKER</b>';
document.querySelector('#unsafe').innerHTML = comment;
document.querySelector('#safe').textContent = comment;
console.assert(document.querySelector('#unsafe b') !== null);
console.assert(document.querySelector('#safe b') === null);
</script>
```

O primeiro elemento apresenta texto em negrito; o segundo apresenta literalmente as tags. Isso demonstra interpretação de HTML, não execução de JavaScript. Para um relatório, não confunda a evidência de HTML injection com confirmação de XSS. Em React, interpolação textual comum é escapada; `dangerouslySetInnerHTML` muda o contexto e exige uma política de sanitização adequada quando HTML é necessário.

Para examinar metadados de uma imagem local sem modificá-la:

```bash
exiftool -Comment -Artist -FileType -MIMEType avatar.jpg
```

### 8.2 SVG e HTML ativo

SVG é XML, mas também um formato renderizável pelo navegador. O contexto importa: SVG carregado como imagem via `<img>` costuma ter restrições de scripting; um SVG aberto como documento ou embutido de outras formas pode ter comportamento diferente. CSP, origem e modo de entrega influenciam o impacto. Não conclua que qualquer SVG renderizado executa JavaScript.

Uma política de avatar pode aceitar apenas raster e recodificar a imagem. Se SVG for requisito, use sanitização especializada, configuração explícita de entrega e isolamento de origem, evitando confiar na extensão. HTML para download deve ser entregue como anexo quando não há necessidade de renderização ativa.

### 8.3 XXE e SSRF em parsers

XML permite declarar entidades. Uma entidade interna representa conteúdo definido no documento; entidades externas podem referenciar recursos que um parser tenta resolver. XXE surge quando dados não confiáveis influenciam essa resolução e a configuração permite acesso indevido. O navegador exibir uma imagem não prova que o servidor tenha usado um parser com essa capacidade.

Experimento seguro com entidade interna e parser padrão:

```python
import xml.etree.ElementTree as ET
xml = '<!DOCTYPE note [<!ENTITY mark "CWES_XML_MARKER">]><note>&mark;</note>'
print(ET.fromstring(xml).text)
```

O resultado demonstra substituição de entidade interna, não leitura de arquivos nem SSRF. Para XML não confiável, use bibliotecas e configurações que desabilitem DTDs e entidades externas conforme a necessidade; considere `defusedxml` em Python e limites de tamanho. Em workers, restrinja acesso à rede e filesystem mesmo que o parser esteja configurado adequadamente.

Documentos Office modernos, como DOCX e PPTX, são pacotes ZIP com XML e outros recursos. PDF é um formato distinto, que pode incorporar metadados XML, anexos e conteúdo ativo. Não generalize o mecanismo de um formato para todos os demais.

### 8.4 Disponibilidade: descompressão e dimensões

O tamanho transferido não é o tamanho de trabalho. Um ZIP contém dados comprimidos e informações de tamanho; uma imagem comprimida pode exigir um buffer muito maior após decodificação. Para estimar um buffer RGBA de 8000 x 8000, multiplique pixels por quatro bytes: 256.000.000 bytes, aproximadamente 244 MiB. Bibliotecas podem usar buffers adicionais. A conta não é uma garantia de consumo real.

PoC limitada a 64 KiB de dados descomprimidos:

```python
import io, zipfile
buf = io.BytesIO()
with zipfile.ZipFile(buf, 'w', compression=zipfile.ZIP_DEFLATED) as z:
    z.writestr('demo.txt', b'A' * 65536)
with zipfile.ZipFile(buf) as z:
    info = z.infolist()[0]
    print(info.compress_size, info.file_size)
    assert info.file_size == 65536
```

Isso mostra por que limites de tamanho compactado são insuficientes. Não é um teste de indisponibilidade. Em produção, aplique limites cumulativos de bytes extraídos, quantidade de entradas, profundidade, tempo e memória. Não confie exclusivamente nos tamanhos anunciados pelo arquivo: limite também os bytes realmente processados. Evite extração de caminhos fora do diretório dedicado e rejeite links e tipos especiais quando não necessários.

## 9. Filename Injection, caminhos e efeitos indiretos

O nome original pode chegar a vários interpretadores: um template HTML, uma query SQL, uma CLI de conversão, uma mensagem de log ou um caminho de filesystem. A extensão não protege nenhum desses contextos. O caso mais relevante é o second-order: o nome é armazenado e só posteriormente consumido por outro serviço.

```mermaid
flowchart TD
 A[Upload] --> B[Nome original persistido]
 B --> C[Worker de conversão]
 B --> D[Página administrativa]
 B --> E[Consulta de catálogo]
 C --> F[Argumentos de processo]
 D --> G[HTML]
 E --> H[SQL]
```

Uma solução adequada separa chave física e nome de apresentação. Para SQL, parâmetros vinculados mantêm o texto fora da gramática. Para processos externos, argumentos estruturados evitam interpretação pelo shell, mas ainda exigem validação semântica dos argumentos. Para HTML, use output encoding contextual. Para logs, use eventos estruturados e evite que caracteres de controle alterem a representação.

```python
import sqlite3
conn = sqlite3.connect(':memory:')
conn.execute('CREATE TABLE uploads (name TEXT)')
name = "Relatório d'Arthur.pdf"
conn.execute('INSERT INTO uploads VALUES (?)', (name,))
assert conn.execute('SELECT name FROM uploads').fetchone()[0] == name
```

A aspa é preservada porque faz parte do valor, não da sintaxe SQL. Esse é um exemplo de como o mesmo princípio de separação entre dados e instruções estudado em Command Injection se aplica ao upload.

### 9.1 Upload directory disclosure

Mensagens de erro que exibem caminhos absolutos podem revelar organização interna e tecnologia. Um caminho revelado não comprova leitura ou escrita indevida; é uma informação que deve ser avaliada no contexto. Durante testes autorizados, use casos ordinários de arquivo ausente, formato inválido e colisões em dados próprios para verificar tratamento de erro, sem provocar indisponibilidade.

O backend deve devolver mensagens estáveis e registrar detalhes internamente com um correlation ID. Não envie stack traces, caminhos de storage ou credenciais para clientes. Nomes duplicados devem ter política explícita: substituir, versionar ou criar um novo objeto, sempre com autorização.

## 10. Laboratório integrado: serviço corporativo de avatares

Até agora estudamos componentes isolados. Agora vamos reuni-los em uma aplicação que recebe avatares, associa cada imagem ao usuário autenticado e permite recuperar o resultado. A versão vulnerável confia no tipo declarado. A corrigida verifica o formato com um parser, limita dimensões, recodifica e separa nome original da chave de armazenamento.

O objetivo da PoC é demonstrar uma quebra de política com conteúdo textual inofensivo. Não há handler PHP, shell, publicação externa ou serviço de rede no laboratório. Utilizamos TestClient para executar o fluxo HTTP completo dentro do processo de teste. Isso permite reproduzir os mesmos mecanismos de parsing e validação sem depender de uma máquina externa.

### 10.1 Instalação

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install fastapi python-multipart pillow httpx pytest
```

### 10.2 Implementação (`avatar_lab.py`)

```python
from io import BytesIO
from uuid import uuid4
import warnings
from fastapi import FastAPI, UploadFile, File, Header, HTTPException
from fastapi.responses import Response
from PIL import Image, UnidentifiedImageError

app = FastAPI()
records = {}
MAX_BYTES = 1024 * 1024
MAX_PIXELS = 1_000_000

# Simulação de identidade para testes, não autenticação de produção.
def identity(user):
    if user not in {'alice', 'bob'}:
        raise HTTPException(401, 'Identidade de teste inválida')
    return user

async def bounded_read(upload):
    data = await upload.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, 'Arquivo grande demais')
    return data

def store(owner, data, media_type):
    key = uuid4().hex
    records[key] = (owner, data, media_type)
    return {'id': key}

@app.post('/vulnerable')
async def vulnerable(file: UploadFile = File(...), x_user: str = Header(...)):
    user = identity(x_user)
    if file.content_type != 'image/png':
        raise HTTPException(415, 'Somente PNG')
    data = await bounded_read(file)
    return store(user, data, 'image/png')

@app.post('/safe')
async def safe(file: UploadFile = File(...), x_user: str = Header(...)):
    user = identity(x_user)
    data = await bounded_read(file)
    if file.content_type != 'image/png':
        raise HTTPException(415, 'Somente PNG')
    try:
        with warnings.catch_warnings():
            warnings.simplefilter('error', Image.DecompressionBombWarning)
            with Image.open(BytesIO(data)) as img:
                if img.format != 'PNG':
                    raise HTTPException(415, 'Formato inválido')
                if img.width * img.height > MAX_PIXELS:
                    raise HTTPException(413, 'Dimensões excedidas')
                if getattr(img, 'n_frames', 1) != 1:
                    raise HTTPException(415, 'Animação não permitida')
                img.load()
                # Nova imagem, sem copiar metadados da entrada.
                clean = Image.new('RGB', img.size)
                clean.paste(img.convert('RGB'))
                result = BytesIO()
                clean.save(result, format='PNG')
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError,
            Image.DecompressionBombError, Image.DecompressionBombWarning):
        raise HTTPException(415, 'Imagem inválida')
    output = result.getvalue()
    if len(output) > MAX_BYTES:
        raise HTTPException(413, 'Resultado grande demais')
    return store(user, output, 'image/png')

@app.get('/objects/{key}')
def download(key: str, x_user: str = Header(...)):
    user = identity(x_user)
    entry = records.get(key)
    if entry is None or entry[0] != user:
        raise HTTPException(404, 'Objeto indisponível')
    return Response(entry[1], media_type=entry[2], headers={
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': 'attachment; filename="avatar.png"',
        'Cache-Control': 'private, no-store',
    })
```

### 10.3 PoC e reteste (`test_avatar_lab.py`)

```python
from io import BytesIO
from fastapi.testclient import TestClient
from PIL import Image, PngImagePlugin
from avatar_lab import app, records

client = TestClient(app)
ALICE = {'X-User': 'alice'}
BOB = {'X-User': 'bob'}

def png(size=(4, 4)):
    out = BytesIO()
    metadata = PngImagePlugin.PngInfo()
    metadata.add_text('Comment', 'CWES_METADATA_MARKER')
    Image.new('RGB', size, 'green').save(out, format='PNG', pnginfo=metadata)
    return out.getvalue()

def upload(path, data, name='avatar.png'):
    return client.post(path, headers=ALICE,
                       files={'file': (name, data, 'image/png')})

def test_valid_image():
    response = upload('/safe', png())
    assert response.status_code == 200
    key = response.json()['id']
    assert client.get(f'/objects/{key}', headers=ALICE).status_code == 200

def test_declared_type_is_not_content():
    data = b'CWES_UPLOAD_MARKER'
    response = upload('/vulnerable', data)
    assert response.status_code == 200
    key = response.json()['id']
    assert records[key][1] == data
    before = len(records)
    assert upload('/safe', data).status_code == 415
    assert len(records) == before

def test_signature_only():
    assert upload('/safe', b'\x89PNG\r\n\x1a\n').status_code == 415

def test_dimension_limit():
    assert upload('/safe', png((1001, 1000))).status_code == 413

def test_byte_limit():
    assert upload('/safe', b'A' * (1024 * 1024 + 1)).status_code == 413

def test_metadata_removed():
    response = upload('/safe', png())
    stored = records[response.json()['id']][1]
    with Image.open(BytesIO(stored)) as img:
        assert 'Comment' not in img.info

def test_cross_user_download():
    response = upload('/safe', png())
    key = response.json()['id']
    assert client.get(f'/objects/{key}', headers=BOB).status_code == 404
```

Execute:

```bash
python -m pytest -q test_avatar_lab.py
```

### 10.4 Por que a PoC funciona?

A entrada textual possui um header multipart declarando `image/png`. O parser HTTP não tem a obrigação de verificar a estrutura da imagem; sua responsabilidade é separar as partes e expor os dados. O endpoint vulnerável assume que esse metadado é confiável. Como o conteúdo textual está abaixo do limite, o serviço o persiste e retorna um identificador. A asserção sobre `records` comprova que o armazenamento ocorreu, algo mais forte do que observar apenas HTTP 200.

No endpoint corrigido, o mesmo corpo chega à biblioteca Pillow. O reconhecimento do formato falha e a aplicação retorna 415. O teste verifica que a quantidade de registros não mudou. Assim, o reteste demonstra duas propriedades: rejeição da entrada e ausência de publicação do conteúdo rejeitado.

O teste de metadados evidencia outra propriedade. Em vez de devolver o arquivo original, o serviço cria uma imagem nova a partir dos pixels. Isso evita propagar automaticamente o comentário EXIF/textual. A recodificação não é uma prova universal de ausência de vulnerabilidades: o próprio decoder continua processando bytes não confiáveis, devendo ser atualizado e isolado.

### 10.5 Limitações importantes do laboratório

O cabeçalho X-User simula usuários e não deve ser tratado como autenticação. Use um provedor de identidade e valide tokens de verdade em produção. O dicionário em memória não implementa persistência durável, concorrência distribuída ou quotas. O limite aplicado a `UploadFile.read` restringe a leitura feita pela aplicação, mas não impede sozinho que o parser multipart receba ou faça spool de um corpo grande antes da execução do endpoint. Aplique limites também no ingress, servidor e parser. A decodificação síncrona neste exemplo didático não é apropriada para processamento pesado dentro de uma rota async; delegue-a a um worker com orçamento de recursos. A política de anexo não é adequada a toda visualização de avatar; para visualização, utilize apenas derivados recodificados e uma origem de mídia isolada conforme a arquitetura.

## 11. Mundo real: uploads em arquiteturas distribuídas

### 11.1 FastAPI, PostgreSQL, object storage e Celery

Em uma aplicação de seleção de talentos, o colaborador envia um currículo PDF. O serviço HTTP valida identidade e tamanho, gera um identificador e armazena o objeto em uma área de quarentena. A API retorna 202. Um worker posteriormente extrai texto, converte páginas em miniaturas e alimenta uma base de pesquisa. Essa arquitetura é bastante diferente de salvar um PHP em um diretório público. A superfície mais relevante pode estar no parser do currículo ou na autorização do endpoint de consulta do resultado.

```mermaid
sequenceDiagram
 participant U as Usuário
 participant A as API
 participant Q as Quarentena privada
 participant W as Worker isolado
 participant P as Storage publicado
 U->>A: Upload autorizado
 A->>Q: Objeto imutável + ID
 A-->>U: 202 e job ID
 A->>W: ID e versão do objeto
 W->>Q: Ler versão aprovada para processamento
 W->>W: Validar, analisar e transformar
 alt Resultado aprovado
 W->>P: Publicar derivado
 else Rejeitado
 W->>W: Registrar falha e manter privado
 end
```

O consumidor da fila deve tratar o conteúdo como não confiável, mesmo quando a mensagem foi enviada pela própria API. A API pode ter validado tamanho sem compreender a semântica do PDF. A função do worker é diferente, assim como seus privilégios e suas dependências.

Em uma arquitetura hexagonal, o domínio pode representar `Upload` e seus estados, enquanto os ports descrevem armazenamento e processamento. Os adapters implementam o acesso ao Blob Storage e ao parser. Segurança não é responsabilidade exclusiva do controller: os invariantes precisam existir no domínio e os controles de interpretação precisam estar próximos do adapter que conhece o formato.

### 11.2 Race conditions e publicação prematura

Imagine que o sistema salve diretamente no storage público e depois enfileire uma análise antivírus. Mesmo que remova o arquivo quando o exame falhar, existe um intervalo durante o qual o conteúdo pode ser consumido. Essa janela é uma falha de ordem de operações, não necessariamente de validação do tipo.

```mermaid
stateDiagram-v2
 [*] --> RECEIVED
 RECEIVED --> QUARANTINED
 QUARANTINED --> SCANNING
 SCANNING --> REJECTED
 SCANNING --> APPROVED
 APPROVED --> PUBLISHED
 REJECTED --> [*]
 PUBLISHED --> [*]
```

PoC determinística, sem concorrência real: modelamos os estados para comprovar a diferença de comportamento.

```python
class Upload:
    def __init__(self):
        self.state = 'QUARANTINED'
        self.content = b'CWES_PENDING_MARKER'

def vulnerable_visible(upload):
    return upload.content is not None

def safe_visible(upload):
    return upload.state == 'PUBLISHED'

obj = Upload()
assert vulnerable_visible(obj)
assert not safe_visible(obj)
obj.state = 'REJECTED'
assert not safe_visible(obj)
obj.state = 'PUBLISHED'  # Simulação isolada de um objeto aprovado.
assert safe_visible(obj)
```

O modelo demonstra que existência e disponibilidade são conceitos distintos. Não prova a existência de uma janela temporal em um sistema real. Em produção, transições devem ser condicionais e atômicas; um objeto rejeitado não deve transitar diretamente para publicado. A verificação deve corresponder à versão imutável efetivamente entregue, evitando TOCTOU: validar objeto A e publicar objeto B com a mesma chave.

### 11.3 Upload direto com URL pré-assinada

URLs pré-assinadas permitem que o navegador envie diretamente ao storage. Isso reduz carga da API, mas desloca responsabilidades. O escopo da URL deve estar limitado à chave, operação e validade necessárias. O servidor precisa conferir tamanho, proprietário e versão do objeto antes de concluir o upload. Não trate o callback do cliente dizendo “upload concluído” como comprovação de integridade.

O objeto deve permanecer privado até a validação. Uma URL de upload não deve permitir alteração de objetos de outros tenants; a geração de uma URL de download deve aplicar autorização independente. Para cenários com arquivos sensíveis, URLs curtas, auditoria e políticas de cache são relevantes.

### 11.4 Dependências e casos documentados

ImageTragick (CVE-2016-3714) e ExifTool (CVE-2021-22204) são exemplos históricos de como processamento de arquivos pode expor execução de código em componentes de terceiros. O primeiro envolve processamento de imagens e delegates; o segundo envolve parsing de metadados DjVu. São mecanismos diferentes e não se deve supor que qualquer instalação atual seja afetada. Consulte os advisories, versões corrigidas e configurações aplicáveis. A lição é inventariar também os binários e bibliotecas usados pelos workers, não apenas as dependências importadas diretamente pelo backend.

## 12. Prevenção: por que os controles funcionam

| Controle | Fronteira protegida | Limitação |
|---|---|---|
| Allowlist de formatos | Contrato de negócio | Não comprova estrutura ou segurança do parser |
| Validação estrutural | Conteúdo | Não elimina bugs do próprio parser |
| Recodificação | Propagação de metadados e conteúdo original | Exige decodificação segura |
| Chave gerada pelo servidor | Resolução de caminhos e colisões | Não substitui autorização |
| Storage privado fora do webroot | Publicação e handlers | Worker ainda pode interpretar dados |
| Quarentena e aprovação atômica | Publicação prematura | Exige versionamento e consistência |
| Limites de bytes, pixels e tempo | Disponibilidade | Precisam ser aplicados em várias camadas |
| Menor privilégio e isolamento | Impacto de falhas | Não corrige a causa da vulnerabilidade |
| Atualização de dependências | Bugs conhecidos | Não previne todos os bugs desconhecidos |
| Content-Disposition, Content-Type e nosniff | Entrega ao navegador | Não substituem isolamento e autorização |

A recomendação de armazenar fora do webroot não significa que seja impossível disponibilizar arquivos. Um endpoint pode localizar um objeto por identificador, verificar autorização e transmitir seu conteúdo. O processo de entrega não deve executar o arquivo. Para conteúdo ativo indispensável, utilize uma origem separada que não compartilhe cookies ou confiança da aplicação principal; avalie a política de domínio de cookies.

Antivírus e CDR (Content Disarm and Reconstruction) são controles adicionais, não garantias absolutas. Um resultado de scan deve estar ligado à versão efetivamente publicada. Um scanner pode não compreender um formato específico, não detectar uma falha lógica ou conter suas próprias vulnerabilidades.

## 13. Code review, SAST e testes

Procure o fluxo completo, não apenas a rota de upload. Revise: uso de `filename` em `open`, `Path`, queries, logs e processos; regras de servidor que associam arquivos a handlers; dependências de conversão; políticas de storage; origem de entrega; verificação de autorização e transições de estado. Um alerta SAST pode identificar concatenação de caminhos ou comandos, mas normalmente não comprova a configuração de storage, a sequência distribuída ou as permissões do worker. Combine análise estática, revisão de configuração, testes de integração e inventário de dependências.

Teste invariantes: conteúdo rejeitado nunca é publicado; bytes armazenados correspondem à versão aprovada; usuários de outro tenant não recuperam objetos; limites de tamanho são efetivos; metadados são apresentados como texto; falhas do scanner não resultam em aprovação automática. Inclua casos legítimos para evitar correções que simplesmente desabilitam a funcionalidade.

## 14. Troubleshooting: interpretar a evidência

| Observação | Hipóteses | Próxima verificação no laboratório |
|---|---|---|
| 200, mas nenhum objeto | Resposta genérica ou processamento posterior | Consultar estado e storage de teste |
| 202 | Job enfileirado | Verificar resultado final |
| 413 | Limite em ingress, parser ou aplicação | Consultar logs e limites configurados |
| 415 | Tipo declarado ou conteúdo rejeitado | Comparar com arquivo válido de referência |
| 422 | Contrato de formulário incorreto | Verificar nome do campo multipart |
| 404 após upload | Objeto privado ou ausente | Consultar endpoint autorizado e estado |
| Imagem reconhecida mas não decodificada | Arquivo incompleto ou parser lazy | Verificar logs de decodificação |
| HTML exibido literalmente | Encoding adequado | Inspecionar DOM e contexto de entrega |

## 15. Cheat sheet — consulta rápida

### Inspeção local de arquivos

```bash
file avatar.png
file --mime-type avatar.png
xxd -l 32 avatar.png
sha256sum avatar.png
exiftool -FileType -MIMEType -ImageWidth -ImageHeight avatar.png
unzip -l documents.zip
```

`file` classifica; `xxd` inspeciona bytes; `sha256sum` identifica uma versão por digest, mas não atesta segurança; ExifTool extrai metadados; `unzip -l` lista entradas sem extraí-las. Use ferramentas atualizadas, em ambiente isolado ao lidar com arquivos desconhecidos.

### Checklist de análise

- Identificar objetivo do upload, formatos permitidos e usuários autorizados.
- Capturar uma requisição válida em Burp/ZAP e observar envelope multipart.
- Distinguir extensão, tipo declarado, assinatura, estrutura e conteúdo ativo.
- Confirmar persistência, estado, entrega e autorização com evidências independentes.
- Revisar handlers, workers, dependências e parâmetros de conversão.
- Verificar limites, normalização, versionamento e publicação após aprovação.
- Repetir a PoC de marcador após a correção e verificar ausência de efeito colateral.

## 16. Modelo de relatório

**Título:** Validação de avatar baseada exclusivamente no Content-Type declarado.

**Contexto:** Serviço de avatares aceita apenas PNG segundo o contrato.

**Evidência:** O teste local enviou bytes textuais com tipo declarado PNG; o endpoint retornou um identificador e o armazenamento continha os mesmos bytes. O endpoint corrigido retornou 415 e não criou objeto.

**Impacto comprovado:** violação da política de conteúdo. **Impacto não comprovado:** execução remota, XSS ou indisponibilidade. Esses dependem de outras condições.

**Causa raiz:** confiança em metadado controlado pelo cliente sem validação estrutural. **Correção:** validação de formato, limites e recodificação; entrega privada e autorização. **Reteste:** testes positivos e negativos descritos no laboratório.

## 17. Questões de revisão

1. Por que `accept` não constitui controle de segurança?
2. Qual é a diferença entre Content-Type externo e o da parte multipart?
3. Por que a extensão final não resolve divergência entre aplicação e servidor?
4. O que um magic byte comprova? O que não comprova?
5. Por que uma resposta 200 não comprova RCE?
6. Como metadados EXIF podem chegar a um sink HTML?
7. Por que SVG em `<img>` e SVG como documento não são equivalentes?
8. O que distingue XML entity expansion de XXE?
9. Por que limite de bytes comprimidos não basta?
10. Por que uma chave UUID não substitui autorização?
11. Como a publicação prematura cria uma condição de corrida?
12. O que significa validar a versão exata de um objeto?
13. Por que `UploadFile.read` não limita sozinho toda a requisição?
14. Por que um worker deve ter privilégios diferentes da API?
15. Qual impacto a PoC de tipo declarado demonstra, e qual não demonstra?

### Gabarito comentado

1. A interface é controlada pelo cliente; a decisão efetiva precisa ocorrer no servidor.
2. O primeiro descreve o envelope; o segundo é uma declaração sobre a parte, não uma garantia estrutural.
3. Componentes diferentes podem selecionar metadados e handlers com regras distintas; isolar storage de execução elimina essa dependência.
4. Indica uma assinatura compatível, não integridade, conteúdo seguro ou decodificação completa.
5. Aceitação, armazenamento, acesso e execução são capacidades distintas.
6. Extração, persistência, API e renderização podem levar texto não confiável a `innerHTML`.
7. Os contextos possuem capacidades distintas de scripting e interação com a origem.
8. Entidades internas substituem conteúdo definido no documento; XXE envolve resolução indevida de entidades externas.
9. O volume descomprimido e o custo de processamento podem ser maiores; imponha orçamento durante a operação.
10. Identificadores não representam permissões de acesso.
11. Um consumidor pode alcançar o arquivo antes da decisão de segurança.
12. O resultado da análise precisa estar associado aos bytes efetivamente publicados, não somente a um nome mutável.
13. O parser pode receber e armazenar temporariamente o corpo antes da chamada do endpoint.
14. O processamento de dados complexos amplia a superfície; menor privilégio limita efeitos de comprometimento.
15. Demonstra aceitação e persistência de conteúdo fora do contrato, não execução de comandos.

## 18. Referências

- [OWASP File Upload Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)
- [PortSwigger Web Security Academy — File upload vulnerabilities](https://portswigger.net/web-security/file-upload)
- [Apache mod_mime — associação de tipos e handlers](https://httpd.apache.org/docs/current/mod/mod_mime.html)
- [FastAPI — Request Files](https://fastapi.tiangolo.com/tutorial/request-files/)
- [Pillow — Image](https://pillow.readthedocs.io/en/stable/reference/Image.html)
- [Python — XML security](https://docs.python.org/3/library/xml.html#xml-vulnerabilities)
- [CWE-434 — Unrestricted Upload of File with Dangerous Type](https://cwe.mitre.org/data/definitions/434.html)
- [CVE-2016-3714](https://nvd.nist.gov/vuln/detail/CVE-2016-3714)
- [CVE-2021-22204](https://nvd.nist.gov/vuln/detail/CVE-2021-22204)

Notas de edição: os tópicos originais sobre webshells, reverse shells, extensões alternativas, character injection, polyglots, XXE e DoS foram preservados como conceitos e análise de pré-condições, com demonstrações de marcadores, parsing e controles em vez de procedimentos de implantação de shells, leitura de arquivos sensíveis, evasão operacional e indisponibilidade. O exemplo HTML longo do exercício foi condensado para destacar o formulário multipart. Os três primeiros links foram consultados na revisão; os demais são referências complementares.
