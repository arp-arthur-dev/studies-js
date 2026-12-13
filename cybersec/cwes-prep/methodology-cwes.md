# Information Gathering

**WHOIS**

`whois inlanefreight.com`


**Extrair info do certificado**

`echo | openssl s_client -connect 10.10.16.199:443 -servername support.example.com 2>/dev/null | openssl x509 -noout -ext subjectAltName`


**DNS**

`dig google.com`

`dig +short google.com`


**Subdomains**

`dnsenum --enum inlanefreight.com -f /usr/share/seclists/Discovery/DNS/subdomains-top1million-20000.txt -r`


**DNS Zone Transfer**

- Solicitando uma zone transfer:

`dig axfr @nsztm1.digi.ninja zonetransfer.me`

Esse comando instrui o `dig` a solicitar uma zone transfer completa (`axfr`) do servidor DNS responsável por `zonetransfer.me`. Se o servidor estiver desconfigurado e permitir a transferência, receberemos uma lista completa de registros DNS para o domínio, incluindo todos os subdomínios.

Exemplo:

```bash
arthur@htb[/htb]$ dig axfr @nsztm1.digi.ninja zonetransfer.me

; <<>> DiG 9.18.12-1~bpo11+1-Debian <<>> axfr @nsztm1.digi.ninja zonetransfer.me
; (1 server found)
;; global options: +cmd
zonetransfer.me.    7200    IN  SOA nsztm1.digi.ninja. robin.digi.ninja. 2019100801 172800 900 1209600 3600
zonetransfer.me.    300 IN  HINFO   "Casio fx-700G" "Windows XP"
zonetransfer.me.    301 IN  TXT "google-site-verification=tyP28J7JAUHA9fw2sHXMgcCC0I6XBmmoVi04VlMewxA"
zonetransfer.me.    7200    IN  MX  0 ASPMX.L.GOOGLE.COM.
...
zonetransfer.me.    7200    IN  A   5.196.105.14
zonetransfer.me.    7200    IN  NS  nsztm1.digi.ninja.
zonetransfer.me.    7200    IN  NS  nsztm2.digi.ninja.
_acme-challenge.zonetransfer.me. 301 IN TXT "6Oa05hbUJ9xSsvYy7pApQvwCUSSGgxvrbdizjePEsZI"
_sip._tcp.zonetransfer.me. 14000 IN SRV 0 0 5060 www.zonetransfer.me.
14.105.196.5.IN-ADDR.ARPA.zonetransfer.me. 7200 IN PTR www.zonetransfer.me.
asfdbauthdns.zonetransfer.me. 7900 IN   AFSDB   1 asfdbbox.zonetransfer.me.
asfdbbox.zonetransfer.me. 7200  IN  A   127.0.0.1
asfdbvolume.zonetransfer.me. 7800 IN    AFSDB   1 asfdbbox.zonetransfer.me.
canberra-office.zonetransfer.me. 7200 IN A  202.14.81.230
...
;; Query time: 10 msec
;; SERVER: 81.4.108.41#53(nsztm1.digi.ninja) (TCP)
;; WHEN: Mon May 27 18:31:35 BST 2024
;; XFR size: 50 records (messages 1, bytes 2085)
```

`zonetransfer.me` é um servidor configurado especificamente para demonstrar os riscos de zone transfers de forma que o comando `dig` retornará o registro da zone transfer completo.



**Virtual Hosts**

`gobuster vhost -u http://IP -w wordlist.txt --append-domain`

`gobuster vhost -u http://inlanefreight.htb:81 -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-110000.txt --append-domain`

`ffuf -u "$URL" -H "Host: FUZZ.$DOM" -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-20000.txt -fs 0 -mc all -of md -o "$OUT/vhosts.md"`


**Certificate Transparency Logs**

`curl -s "http://crt.sh/?q=facebook.com&output=json" | jq -r '.[] | select(.name_value | contains("dev")) | .name_value' | sort -u`


**Fingerprinting**

- Banner Grabbing

`curl -I inlanefreight.com`


- Verificação de WAFs

`pip3 install git+https://github.com/EnableSecurity/wafw00f`

`wafw00f inlanefreight.com`


- Nikto

```bash
arthur@htb[/htb]$ sudo apt update && sudo apt install -y perl
arthur@htb[/htb]$ git clone https://github.com/sullo/nikto
arthur@htb[/htb]$ cd nikto/program
arthur@htb[/htb]$ chmod +x ./nikto.pl
```

`nikto -h inlanefreight.com -Tuning b`


**Crawling**

- Robots.txt

`http://site.com/robots.txt`


**Well-Known URIs**

- `security.txt`

- `/.well-known/change-password`

- `/.well-known/openid-configuration`

- `/.well-known/assetlinks.json`

- `/.well-known/mta-sts.txt`


**Creepy Crawlers**

`pip3 install scrapy`


`wget -O ReconSpider.zip https://cdn.services-k8s.prod.aws.htb.systems/content/modules/144/ReconSpider.v1.2.zip`

`unzip ReconSpider.zip`

`python3 ReconSpider.py http://inlanefreight.com`

Então, após o término da execução, devemos analisar o arquivo `results.json`.

Exemplo:

```json
{
    "emails": [
        "lily.floid@inlanefreight.com",
        "cvs@inlanefreight.com",
        ...
    ],
    "links": [
        "https://www.themeansar.com",
        "https://www.inlanefreight.com/index.php/offices/",
        ...
    ],
    "external_files": [
        "https://www.inlanefreight.com/wp-content/uploads/2020/09/goals.pdf",
        ...
    ],
    "js_files": [
        "https://www.inlanefreight.com/wp-includes/js/jquery/jquery-migrate.min.js?ver=3.3.2",
        ...
    ],
    "form_fields": [],
    "images": [
        "https://www.inlanefreight.com/wp-content/uploads/2021/03/AboutUs_01-1024x810.png",
        ...
    ],
    "videos": [],
    "audio": [],
    "comments": [
        "<!-- #masthead -->",
        ...
    ]
}
```

Procurar por:

| JSON Key | Description |
| --- | --- |
| emails | Lists email addresses found on the domain. |
| --- | --- |
| links	| Lists URLs of links found within the domain.
external_files	Lists URLs of external files such as PDFs. |
| --- | --- |
| js_files | Lists URLs of JavaScript files used by the website. |
| --- | --- |
| form_fields | Lists form fields found on the domain (empty in this example). |
| --- | --- |
| images | Lists URLs of images found on the domain. |
| --- | --- |
| videos | Lists URLs of videos found on the domain (empty in this example). |
| --- | --- |
| audio | Lists URLs of audio files found on the domain (empty in this example). |
| comments | Lists HTML comments found in the source code. |



**Automation Recon**

- FinalRecon

Baixar o repositório:

`git clone https://github.com/thewhiteh4t/FinalRecon.git`

Rodar o FinalRecon

```bash
cd FinalRecon

pip3 install -r requirements.txt

chmod +x ./finalrecon.py

./finalrecon.py --help
```

Realizando recon de um site:

`./finalrecon.py --headers --whois --url http://inlanefreight.com`


**Fingerprint de Tecnologias**

`whatweb -a 3 "$URL" | tee "$OUT/whatweb.txt" httpx -u "$URL" -title -sc -server -tech-detect -ip -cdn -probe -follow-redirects | tee "$OUT/httpx.txt"`


# Web Fuzzing

**FFuf**

Instalação

`go install github.com/ffuf/ffuf/v2@latest`


**Gobuster**

`go install github.com/OJ/gobuster/v3@latest`


**FeroxBuster**

`curl -sL https://raw.githubusercontent.com/epi052/feroxbuster/main/install-nix.sh | sudo bash -s $HOME/.local/bin`


**wfuzz/wenum**

`pipx install git+https://github.com/WebFuzzForge/wenum`


**Directory Fuzzing**

`ffuf -w /usr/share/seclists/Discovery/Web-Content/DirBuster-2007_directory-list-2.3-medium.txt -u http://IP:POST/FUZZ`


**File Fuzzing**

`ffuf -w /usr/share/seclists/Discovery/Web-Content/common.txt -u http://IP:POST/w2ksvrus/FUZZ -e .php,.html,.txt,.bak,.js -v`


Enumeração de diretórios com uma leve recursão (casos gerais)

`ffuf -w /usr/share/wordlists/dirb/common.txt -u http://support.example.com/FUZZ -recursion -recursion-depth 1`

Descoberta de conteúdo (dirs/arquivos)

`feroxbuster -u "$URL" -x php,txt,conf,log,bak,old,zip,tar,gz,sql,env,php~ -w /usr/share/seclists/Discovery/Web-Content/raft-medium-words.txt -t 60 -k -o "$OUT/ferox.txt"`


**Recursive Fuzzing**

`ffuf -w /usr/share/seclists/Discovery/Web-Content/DirBuster-2007_directory-list-2.3-medium.txt -ic -v -u http://IP:PORT/FUZZ -e .html -recursion`

`ffuf -w /usr/share/seclists/Discovery/Web-Content/DirBuster-2007_directory-list-2.3-medium.txt -ic -u http://IP:PORT/FUZZ -e .html -recursion -recursion-depth 2 -rate 500`


**Parameter and Value Fuzzing**

`wenum -w /usr/share/seclists/Discovery/Web-Content/common.txt --hc 404 -u "http://IP:PORT/get.php?x=FUZZ"`

- POST

`ffuf -u http://IP:PORT/post.php -X POST -H "Content-Type: application/x-www-form-urlencoded" -d "y=FUZZ" -w /usr/share/seclists/Discovery/Web-Content/common.txt -mc 200 -v`

`curl -d "y=SU..." http://IP:PORT/post.php`


**Virtual Host and Subdomain Fuzzing**

- Gobuster

Vhost fuzzing:

`gobuster vhost -u http://inlanefreight.htb:81 -w /usr/share/seclists/Discovery/Web-Content/common.txt --append-domain`

`ffuf -u "$URL" -H "Host: FUZZ.$DOM" -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-20000.txt -fs 0 -mc all -of md -o "$OUT/vhosts.md"`


Subdomain fuzzing:

`gobuster dns -d inlanefreight.com -w /usr/share/seclists/Discovery/DNS/subdomains-top1million-5000.txt`


**Filtering Fuzzing Output**

- Gobuster

Encontrar diretórios com status codes 200 ou 301, mas excluir respostas com o tamanho 0 (respostas vazias)

`gobuster dir -u http://example.com/ -w wordlist.txt -s 200,301 --exclude-length 0`


- FFUF

Encontrar diretórios com status code 200, baseados na quantidade de palavras e num tamanho de resposta maior que 500 bytes

`ffuf -u http://example.com/FUZZ -w wordlist.txt -mc 200 -fw 427 -ms >500`


Filtrar respostas com status code 404, 401 e 302

`ffuf -u https://example.com/FUZZ -w wordlist.xt -fc 404,401,302`


Encontrar arquivos de backup com a extensão .bak e tamanho entre 10KB e 100KB

`ffuf -u http://example.com/FUZZ.bak -w wordlist.txt -fs 0-10239 -ms 10240-102400`


Descobrir endpoints que levam mais de 500ms para responder

`ffuf -u http://example.com/FUZZ -w wordlist.txt -mt >500`


- Wenum

Mostrar somente requests bem sucedidas e redirects:

`wenum -w wordlist.txt --sc 200,301,302 -u http://example.com/FUZZ`


Ocultar respostas com error codes comuns:

`wenum -w wordlist.txt -hc 404,400,500 -u http://example.com/FUZZ`


Mostrar somente mensagens de erro curtas (respostas com 5-10 palavras):

`wenum -w wordlist.txt --sw 5-10 -u http://example.com/FUZZ`


Ocultar arquivos grandes e forcar em respostas menores:

`wenum -w wordlist.txt --hs 10000 -u http://example.com/FUZZ`


Filtrar para obter respostas contendo informações específicas:

`wenum -w wordlist.txt --sr "admin\|password" -u http://example.com/FUZZ`


- Feroxbuster

Encontrar diretórios com status code 200, excluindo respostas maiores que 10KB ou contendo a palavra "error"

`feroxbuster --url http://example.com -w wordlist.txt -s 200 -S 10240 -X "error"`


**Mais exemplos**

POST

`ffuf -u http://IP:PORT/post.php -X POST -H "Content-Type: application/x-www-form-urlencoded" -d "y=FUZZ" -w /usr/share/seclists/Discovery/Web-Content/common.txt -v`


Filtro incluindo todos os status codes:

`ffuf -u http://IP:PORT/post.php -X POST -H "Content-Type: application/x-www-form-urlencoded" -d "y=FUZZ" -w /usr/share/seclists/Discovery/Web-Content/common.txt -v -mc all`


**API Fuzzing**

Baixar e instalar a ferramenta `webfuzz_api`

```bash
git clone https://github.com/PandaSt0rm/webfuzz_api.git
cd webfuzz_api
pip3 install -r requirements.txt
```

Rodando o fuzzer:

`python3 api_fuzzer.py http://IP:PORT`


Baseado na saída do comando acima, podemos explorar os endpoints válidos:

`curl http://localhost:8000/cz...`


**URLs escondidas**

`katana -u "$URL" -jc -ps -silent | tee "$OUT/urls.txt" gau -subs "$DOM" | anew "$OUT/urls.txt" >/dev/null`
