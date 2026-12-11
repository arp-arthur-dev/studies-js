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


# Event Listeners

Event listeners são o que faz das web pages interativas. Eles nos permitem responder a ações do usuário como cliques, input de teclado, submissões de form e muito mais.


## What Are Events?

Eventos são coisas que acontecem no browser - um usuário clica em um botão, digita no input field, submete um form, redimensiona a janela, etc. Event listeners são funções que "ouvem" esses eventos e rodam código quando eles ocorrem.


## The Event Object

Funções do Event listener recebe automaticamente um **event object** que contém informação sobre o evento:

```javascript
button.addEventListener("click", (event) => {
  console.log(event) // MouseEvent object with lots of info
})
```

### Common Event Object Properties

```javascript
button.addEventListener("click", (e) => {
  // The element that triggered the event
  console.log(e.target) // The button element
  
  // The element the listener is attached to
  console.log(e.currentTarget)
  
  // Mouse position (for mouse events)
  console.log(e.clientX, e.clientY)
  
  // Modifier keys
  console.log(e.ctrlKey) // true if Ctrl was held
  console.log(e.shiftKey) // true if Shift was held
  console.log(e.altKey) // true if Alt was held
})
```

`target` vs `currentTarget`
- `target` - O elemento de fato que disparou o evento (pode ser um child)
- `currentTarget` - O elemento que o event listener está anexado


# Event Delegation

Event Delegation é um recurso do JavaScript que passa eventos de child elements para um parent element, nos permitindo lidar com eventos de maneira mais eficiente e trabalhar com elementos adicionados dinamicamente.


## Understanding Event Flow

Antes de irmos para event delegation, precisamos entender como os eventos fluem no DOM. Quando clicamos em um elemento, estamos na verdade clicando em vários elementos ao mesmo tempo!

```html
<html>
  <body>
    <div class="container">
      <button>Click Me</button>
    </div>
  </body>
</html>
```

Quando clicamos no botão, estamos também clicando em:

- `div`
- `body`
- `html`
- `document`


### Event Flow Phases

Os eventos fluem no DOM em três fases:

- **Phase 1 - Captura:** O evento viaja do documento para o elemento target
- **Phase 2 - Target:** O evento alcança o elemento target
- **Phase 3 - Bubble:** O evento viaja de volta do target para o documento


## Seeing Evento Bubbling in Action

Por padrão os eventos disparam no bubble phase, o que significa que eles começam no elemento target e emergem para seus ancestrais.

```html
<div id="outer">
  <div id="middle">
    <button id="inner">Click Me</button>
  </div>
</div>
```

```javascript
const outer = document.querySelector("#outer")
const middle = document.querySelector("#middle")
const inner = document.querySelector("#inner")

outer.addEventListener("click", () => {
  console.log("Outer div clicked")
})

middle.addEventListener("click", () => {
  console.log("Middle div clicked")
})

inner.addEventListener("click", () => {
  console.log("Button clicked")
})

// When you click the button, you'll see:
// "Button clicked"
// "Middle div clicked"
// "Outer div clicked"
```

O evento começa no botão (target) e emerge pelos seus ancestrais.


## Controlling Event Flow

Pode ser que não queiramos esse comportamento de emergir padrão, então há algumas formas de controlá-lo:

### Stopping Event Propagation - `stopPropagation`

Podemos querer parar um evento de propagar para outros elementos chamando `stopPropagation()` no event object:

```html
<div id="outer">
  <div id="middle">
    <button id="inner">Click Me</button>
  </div>
</div>
```

```javascript
inner.addEventListener("click", (e) => {
  console.log("Button clicked")
  e.stopPropagation() // Stop the event here!
})

middle.addEventListener("click", () => {
  console.log("This won't run!")
})

outer.addEventListener("click", () => {
  console.log("This won't run either!")
})

// When you click the button, you'll see:
// "Button clicked"
```


### Capture Phase Event Listeners

Por padrão, event listeners rodam durante a fase de emergir, mas podemos fazer eles rodando durante a fase de captura:

```html
<div id="outer">
  <button id="inner">Click Me</button>
</div>
```

```javascript
// This runs during the CAPTURE phase (document → target)
outer.addEventListener(
  "click",
  () => {
    console.log("Outer div clicked (capture)")
  },
  { capture: true }
)

// This runs during the BUBBLE phase (target → document)
inner.addEventListener("click", () => {
  console.log("Button clicked (bubble)")
})

// When clicking the button, you'll see:
// "Outer div clicked (capture)"
// "Button clicked (bubble)"
```

### When To Use Each Phase

Por padrão devemos usar a fase de emergir na maioria dos event listeners, mas a fase de captura pode ser útil se você quiser parar um evento antes que ele chegue no element target.

```html
<div id="outer">
  <button id="inner">Click Me</button>
</div>
```

```javascript
outer.addEventListener(
  "click",
  (e) => {
    e.stopPropagation() // Stop the event from reaching the target
  },
  { capture: true }
)

inner.addEventListener("click", () => {
  console.log("This never runs!")
})
```

### Not All Events Can Be Delegated

Todos os eventos passam pelas fases bubble(emergir)/captura normais, mas alguns eventos não emergem. `focus` e `blur` são os mais comuns eventos que não emergem.


# DOM Traversal

DOM traversal é o processo de navegar pela árvore do DOM para se mover de um elemento para elementos relacionados. Ao invés de selecionar elementos pelos seus IDs ou classes toda hora, podemos começar com um elemento e atravessar pelos seus ancestrais, filhos ou siblings.


## Understanding the DOM Tree Structure

O DOM é estruturado como uma árvore familiar. Todo elemento possui relacionamentos com outros elementos:

```html
<div id="grandparent">
  <div id="parent-1">
    <div id="child-1">Child 1</div>
    <div id="child-2">Child 2</div>
  </div>
  <div id="parent-2">Parent 2</div>
</div>
```

### Visual Representation

```txt
grandparent
├── parent-1
│   ├── child-1
│   └── child-2
└── parent-2
```

Nesta estrutura:

- `grandparent` é o ancestral direto de `parent-1` e `parent-2`
- `parent-1` e `parent-2` são **siblings**
- `child-1` e `child-2` são **filhos** de `parent-1`
- `child-1` e `child-2` são **siblings** entre si


### Traversing to Child Elements

A propriedade `children` retorna um **live HTMLCollection** de todos os filhos diretos:

```html
<div id="grandparent">
  <div id="parent-1">Parent 1</div>
  <div id="parent-2">Parent 2</div>
</div>
```

```javascript
const grandparent = document.querySelector("#grandparent")
const children = grandparent.children

console.log(children) // HTMLCollection with parent-1 and parent-2

// Access individual children by index
const firstChild = children[0]
const secondChild = children[1]
```

#### Getting Specific Children

Podemos usar `querySelector` e `querySelectorAll` em qualquer elemento, não só em `document`:

```html
<div id="container">
  <div class="item">Item 1</div>
  <div class="item">Item 2</div>
  <span class="item">Item 3</span>
</div>
```

```javascript
const container = document.querySelector("#container")

// Find all elements with class "item" inside the container
const items = container.querySelectorAll(".item")
console.log(items.length) // 3

//Find the first div with class "item" inside the container
const firstDiv = container.querySelector("div.item")
console.log(firstDiv.textContent) // "Item 1"
```

#### Traversing to Sibling Elements

`nextElementSibling` e `previousElementSibling` nos permitem mover entre elementos sibling no mesmo nível na árvore do DOM.

```html
<div id="one">1</div>
<div id="two">2</div>
<div id="three">3</div>
```

```javascript
const two = document.querySelector("#two")
const three = two.nextElementSibling
const one = two.previousElementSibling
```

##### What About `nextSibling` and `previousSibling`?

`nextSibling` e `previousSibling` podem parecer a mesma coisa, mas eles retornam qualquer nó, incluindo nós de texto (como espaço em branco):

```html
<div id="one">1</div>
<div id="two">2</div>
<div id="three">3</div>
```

```javascript
const two = document.querySelector("#two")
const three = two.nextSibling
const one = two.previousSibling

console.log(three) // Pega o texto entre divs (espaço em branco)
console.log(one) // Pega o texto entre divs (espaço em branco)
```


#### Traversing to Parent Elements

`parentElement` nos permite mover para cima na árvore do DOM para o ancestral direto de um elemento:

```html
<div id="grandparent">
  <div id="parent-1">
    <div id="child-1">Child 1</div>
  </div>
  <div id="parent-2">Parent 2</div>
</div>
```

```javascript
const child1 = document.querySelector("#child-1")
const parent1 = child1.parentElement

console.log(parent1.id) // "parent-1"

// Chain to go up multiple levels
const grandparent = child1.parentElement.parentElement

console.log(grandparent.id) // "grandparent"
```


##### Don't Use `parentNode`

Assim como `nextSibling`, `parentNode` pode retornar nós que não são elementos. Sempre prefira `parentElement` para atravessar para cima na árvore do DOM.

##### Finding Acestors: `closest()`

O método `closest()` é incrivelmente útil - ele busca na árvore do DOM pelo primeiro ancestral que bate com um CSS selector:

```html
<div class="container">
  <div class="section">
    <div class="card">
      <button id="delete-btn">Delete</button>
    </div>
  </div>
</div>
```

```javascript
const deleteBtn = document.querySelector("#delete-btn")

// Find the closest ancestor with class "card"
const card = deleteBtn.closest(".card")

// Find the closest ancestor with class "section"
const section = deleteBtn.closest(".section")

// Find the closest ancestor with class "container"
const container = deleteBtn.closest(".container")

// If no matching ancestor is found, returns null
const nonExistent = deleteBtn.closest(".does-not-exist")
console.log(nonExistent) // null

```

### Prefer `closest` and `querySelector` Over Other Methods

Se usarmos `children`, `nextElementSibling`, `previousElementSibling` e `parentElement` demais, nosso código pode se tornar frágil e se quebrar se a estrutura HTML mudar.

Ao invés disso, `closest` e `querySelector`/`querySelectorAll` para encontrar elementos baseados em seus relacionamentos e CSS selectors. Isso faz do seu código mais flexível e mais fácil de manter.

```html
<div class="post">
  <h2 class="post-title">My First Post</h2>
  <p class="post-content">This is the content of my first post.</p>
  <button class="edit-btn">Edit</button>
</div>
```

```javascript
const editBtn = document.querySelector(".edit-btn")
editBtn.addEventListener("click", () => {
  // This works, but brittle if HTML structure changes
  const post = editBtn.parentElement
  const title = post.children[0]
  console.log(title) // <h2 class="post-title">My First Post</h2>
})
```

Agora, imagine se mudarmos a estrutura do HTML:

```html
<div class="post">
  <h2 class="post-title">My First Post</h2>
  <p class="post-content">This is the content of my first post.</p>
  <div class="actions">
    <button class="edit-btn">Edit</button>
  </div>
</div>
```

Nosso código original quebraria porque `editBtn.parentElement` não é mais o elemento `.post`.

```javascript
const editBtn = document.querySelector(".edit-btn")
editBtn.addEventListener("click", () => {
  const post = editBtn.closest(".post")
  const title = post.querySelector(".post-title")
  console.log(title)
})
```

Usando `closest` e `querySelector`, nosso código pode se adaptar a mudanças na estrutura do HTML sem quebrar.
