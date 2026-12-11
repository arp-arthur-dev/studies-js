# Window and Document Objects

Quando JavaScript roda em um browser, ele tem acesso a dois objetos globais fundamentais: `window` e `document`. Entender esses objetos é essencial para webdev, visto que eles fornecem a interface entre o nosso código JS e a web page.


## The Window Object

O objeto `window` representa a janela do browser e serve como **global object** para todo o JavaScript rodando naquela janela. Tudo que acessamos globalmente é, na verdade, uma propriedade do objeto window.


### Understanding the Global Nature of Window

```javascript
// These are equivalent:
console.log("Hello")
window.console.log("Hello")

// Same with other global functions:
alert("Hi there!")
window.alert("Hi there!")
```

Quando usamos qualquer função ou variável global, o JavaScript automaticamente assume que você "quis dizer" `window.something`.


### Exploring the Window Object

```javascript
console.log(window)
```

Se rodarmos isso no console, veremos que o window object possui um grande número de propriedades e métodos.


### When You Actually Need to Use `window`

Na maioria das vezes, não precisamos explicitamente escrever `window`, pois o JavaScript já assume isso. Contudo, há alguns casos onde precisamos usá-lo:

#### 1. Conflito de nomes

Se temos uma variável ou função com o mesmo nome que a propriedade global, precisamos usar `window` para acessar a versão global.

```javascript
// If you create a variable with the same name as a global function
const alert = "This is my custom alert message"

window.alert(alert)
```


#### 2. Creating Global Variables

Se quisermos criar uma variável global que possa ser acessada em qualquer script, podemos atribuí-la diretamente a `window`:

```javascript
window.myGlobalVar = "Hello!"
console.log(myGlobalVar)
```

Isso não é recomendado.


## The Document Object

O objeto `document` representa o document HTML carregado na janela. O HTML da nossa página é muitas vezes referenciada como **DOM** (Document Object Model).

### What is the Document Object?

```javascript
console.log(document)
```

Quando geramos o output do objeto document, vamos ver que ele contém a estrutura completa do HTML da nossa página.

O objeto `document` é na verdade só uma propriedade do objeto `window`:

```javascript
// These are equivalent:
console.log(document)
console.log(window.document)
```


### Key Document Properties

```javascript
// Get the entire HTML element
console.log(document.documentElement) // the <html> element

// Get the body element
console.log(document.body) // the <body> element

// Get the head element
console.log(document.head) // the <head> element

// Get the current URL
console.log(document.URL)
```



# Selecting Elements

## Method 1: `getElementById`

O método `getElementById` seleciona um único elemento baseado no atributo ID.

```html
<div id="header">This is a header</div>
```

```javascript
const header = document.getElementById("header")
console.log(header) // <div id="header">This is a header</div>

// Change the text color
header.style.color = "blue"
```

### Key Points about getElementById:

- retorna um único element (ou `null` se não for encontrado)
- Rápido e eficiente


## Method 2: `getElementsByClassName`

O método `getElementsByClassName` seleciona vários elementos baseados no nome da classe.

```html
<div class="content">First content div</div>
<div class="content">Second content div</div>
<div class="content">Third content div</div>
```

```javascript
const contentDivs = document.getElementsByClassName("content")
console.log(contentDivs) // HTMLCollection with 3 elements

// This is an HTMLCollection, not an array!
console.log(contentDivs.length) // 3
console.log(contentDivs[0]) // First content div
```

#### Working with HTMLCollections

HTMLCollections se parecem com arrays mas não possuem todos os métodos do array:

```javascript
const contentDivs = document.getElementsByClassName("content")

// This won't work = HTMLCollection doesn't have forEach
// contentDivs.forEach(div => console.log(div))

// Convert to array first
const contentArray = Array.from(contentDivs)
contentArray.forEach((div) => {
  div.style.color = "green"
})

// Or use a regular for loop
for (let i = 0; i < contentDivs.length; i++) {
  contentDivs[i].style.backgroundColor = "lightgray"
}

// Or access individual elements by index
contentDivs[0].style.fontWeight = "bold"
```

## Method 3: `querySelector`

```javascript
const header = document.querySelector("#header")


const firstContent = document.querySelector(".content")

const firstDiv = document.querySelector("div")

const submitButton = document.querySelector('[data-action="submit"]')
```

## Method 4: `querySelectorAll` (Recommended)

O método `querySelectorAll` retorna todos os elementos que satisfaçam o filtro como uma NodeList.

```html
<div id="header">This is a header</div>
<div class="content">First content div</div>
<div class="content">Second content div</div>
<div class="content">Third content div</div>
<input type="text" name="username" placeholder="Enter username" />
```

```javascript
// Get all elements with class "content"
const allContent = document.querySelectorAll(".content")

const allDivs = document.querySelectorAll("div")

const allInputs = document.querySelectorAll("input")
```

### Working with NodeLists

NodeLists se parecem com arrays (similar a HTMLCollections) mas faltam alguns métodos de array. Contudo, elas têm `forEach`:

```javascript
const allContent = document.querySelectorAll(".content")

allContent.forEach((div) => {
  div.style.padding = "10px"
})
```


## Live vs Static Collections

A maior diferença entre os métodos `querySelectorAll` e `getElementsByClassName` é que `getElementsByClassName`retorna uma **live** HTMLCollection, enquanto `querySelectorAll` retorna uma NodeList **estática**.

Isso significa que se o DOM mudar depois de você selecionar os elementos com `getElementsByClassName`, o HTMLCollection vai automaticamente atualizar para refletir essas mudanças. Ao contrário, uma NodeList de `querySelectorAll` não vai mudar a não ser que você chame `querySelectorAll` novamente.

```html
<div class="content">First content div</div>
<div class="content">Second content div</div>
<div class="content">Third content div</div>
```

```javascript
// Using getElementsByClassName (live)
const liveCollection = document.getElementsByClassName("content")
console.log(liveCollection.length) // 3

// Add a new content div
const newDiv = document.createElement("div")
newDiv.className = "content"
document.body.appendChild(newDiv)

console.log(liveCollection.length) // 4 (updates automatically)
```

```javascript
// Using querySelectorAll (static)
const staticNodeList = document.querySelectorAll(".content")
console.log(staticNodeList.length) // 3

// Add a new content div
const newDiv = document.createElement("div")
newDiv.className = "content"
document.body.appendChild(newDiv)

console.log(staticNodeList.length) // 3
```


