# Scope

## Global Scope

É o tipo de escopo mais comum - seu arquivo inteiro. Variáveis declaradas aqui podem ser acessadas de qualquer lugar no código.

**Nota**: O global scope vai ser global (acessível) entre todos o javascript carregados na página. Mas é diferente quando usa-se modules.

```javascript
const name = "Kyle";

function sayHi() {
  console.log(name); // pode acessar a variável global.
}

sayHi()
```

## Block Scope

Um novo **block scope** é criado para qualquer código entre os colchetes:

```javascript
function myFunction() {
  const x = 3; // novo block scope
}

if (true) {
  const x = 1; // novo block scope
}

{
  const x = 2; // novo block scope
}
```


## Function Scope

Uma **function scope** é criada sempre que definimos uma função. Uma function scope é muito similar a um block scope, mas alguns recursos do JavaScript (cobertos depois) usam function scope ao invés de block scope:

```javascript
function myFunc() {
  const x = 5;
}
```


## Nested Scopes

Você pode ter vários níveis de escopos:

```javascript
let c = 3 // Global scope

{
  // Outer block scope
  let a = 1
  
  {
    // Inner block scope
    let b = 2
    
    console.log(a) // 1 - pode ver outer scope
    console.log(b) // 2 - pode ver o próprio scope
    console.log(c) // 3 - pode ver global scope
  }
  
  console.log(a) // 1 - pode ver o próprio scope
  console.log(c) // 3 - pode ver global scope
  // console.log(b) // Error - não pode ver inner scope
}
```

    


# Hoisting (Içamento)

Hoisting é um comportamento do javascript onde declarações de funções são movidas para o topo do seu escopo durante a compilação. Isso nos permite usar funções antes que eles sejam definidas no nosso código.

## Normal JavaScript Execution Order

Normalmente, JavaScript executa código de cima para baixo:

```javascript
// isso funciona - variável definida antes de ser usada
let a = 1
console.log(a) // 1
```

```javascript
// isso não funciona - variável usada antes da definição
console.log(b) // ReferenceError: Cannot access 'b' before initialization
let b = 2
```


## Function Hoisting in Action

Contudo, funções funcionam de forma diferente. Podemos chamar uma funções **antes** de sua definição:

```javascript
// Isso funciona!
console.log(sum(1,2)) // 3

function sum(a, b) {
  return a + b
}
```

Isso acontece porque o JavaScript "move a função para o topo" durante a compilação, mas não faz isso com variáveis. Na real, ele não move fisicamente a função para o topo... é só a forma como ele "vê" o nosso código.

Funções são ou içadas para o topo do escopo global ou para o topo das seu escopo de função, dependendo de onde elas estão definidas.


## Arrow Functions Are **NOT** Hoisted

Arrow functions se comportam como variáveis e não são içadas:

```javascript
// isso funciona com funções normais
console.log(sum(1, 2)) // 3

function sum(a, b) {
  return a + b
}
```

```javascript
// isso não funciona
console.log(sum(1, 2)) // 3

const sum = (a, b) => {
  return a + b
}
```


## Why Hoisting Is Useful

Hoisting nos permite organizar nosso código de forma mais flexível. Podemos colocar a nossa lógica principal no topo e as helpers functions em baixo, melhorando a leitura de código.


# Closures

Closures são um dos recursos mais populares do JavaScript, mas muitas vezes intimidam devs. 


## What is a Closure?

Uma "closure" acontece quando uma inner function tem acesso a variáveis de um outer scope.

### Simple Closure Example

```javascript
const a = 1

function print() {
  console.log(a) // Acessando variável do outer scope
}

print() // Exibe: 1
```

Isso é tecnicamente uma closure. A função `print` tem acesso à variável `a` do outer scope.


## Closures with Dynamic Values

O que faz de closures confuso é que eles acessam o valor **atual** das variáveis, não o valor que elas tinham quando a closure foi criada:

```javascript
let a = 1

function print() {
  console.log(a)
}

a = 2 // Muda o valor antes de chamar a função
print()
```

A função lê sempre o valor mais recente de `a`.


## Functions inside Functions

Um exemplo clássico de closures envolve funções dentro de outras funções:

```javascript
function outer(a) {
  // essa função retorna uma outra função
  
  function inner(b) {
    console.log(a)
    console.log(b)
  }
  
  return inner // retorna a inner function
}

// cria uma nova função chamando a outer
const newFunc = outer(1)

// chama a função retornada
newFunc(2)
// Output:
// 1
// 2
```



# Creating Variables with `var`

Temos usado `let` e `const` para criar variáveis, mas há uma terceira opção `var` que também nos permite criar variáveis.


## What is `var`?

A keyword `var` funciona de forma similar ao `let` para criação básica de variáveis:

```javascript
var a = 1
console.log(a) // 1
a = 2
console.log(a) // 2
```

Foi o primeiro jeito de criar variável disponível no js. É o mais antigo.

Se parece muito com `let`, mas se comporta de forma muito diferente por trás dos panos.


## Why `var` Exists

Originalmente, quando o JavaScript foi criado, `var` era a única maneira de criar variáveis. Mais tarde, `let` e `const` foram adicionados para corrigir o comportamento estranho e confuso do `var`.


## Problems With `var`

Enquanto `var` pode ser usado para criar variáveis, ele possui vários problemas.


### `var` Uses Function Scope

O maior problema com `var` é que ele ignora completamente o block scope e usa function scope:

```javascript
function func() {
  {
    var a = 1 // Function scope
  }
  
  console.log(a)
}

func()
```


### `var` Gets Hoisted Strangely

Variáveis declaradas com `var` são içadas (hoisted) para o topo do seu escopo, mas somente a declaração (não o valor):

```javascript
console.log(a) // Exibe undefined
var a = 1
console.log(a) // 1
```

JavaScript trata isso como se tivéssemos escrito:

```javascript
var a
console.log(a) // Exibe undefined
a = 1 // Atribuição acontece aqui
console.log(a) // 1
```

Aqui é como se comporta com `let`:

```javascript
console.log(a) // ReferenceError
let a = 1
```


### `var` Allows Redeclaration

Você pode declarar a mesma variável `var` várias vezes, o que pode levar a confusão:

```javascript
let a = 1
let a = 2 // não apresenta erro
console.log(a) // 2
```

Com `let`, teríamos um erro.


## When you Might See `var`

1. **Código legado**


## Best Practice

- Nunca usar `var` em javascript moderno.

A única razão de saber sobre o `var` é entender código legado e evitar suas armadilhas.


# Type Coercion

Type Coercion é a maneira do javascript de converter automaticamente um tipo de dado em outro. Isso pode ser conveniente, mas muitas vezes leva a confusão e comportamento inesperado.


## JavaScript Data Types Recap

Antes de mergulharmos em type coercion, vamos revisar os principais tipos de dados no JavaScript:

- **Numbers** - `1`, `2.5`, `-10`
- **Strings** - `"hello"`, `"123"`
- **Booleans** - `true`, `false`
- `null` - representa a ausência intencional de valor
- `undefined` - representa valor não inicializado ou faltante



## Explicit Type Coercion

Type coercion explícito é quando você diz ao JS para converter um tipo em outro.

### Converting String to Numbers

```javascript
const a = "1"
console.log(typeof a) // "string"

// Convert to integer
const numberA = parseInt(a)
console.log(typeof numberA) // "number"
```

#### parseInt vs parseFloat

- **parseInt**: Converte para números inteiros (integers)
- **parseFloat**: converte para números decimais (floats)


### Converting Variables to Strings

```javascript
const num = 1.34
const stringNum = num.toString()

console.log(typeof stringNum) // "string"
```


## Implicit Type Coercion

Implicit Type Coercion acontece quando o JS converte automaticamente tipos para nós sem pedirmos. É aí que as coisas ficam confusas.


### The Plus `+` Operator Problem

Quando usamos `+` com string e números, o JS converte o número para uma string:

```javascript
const a = 1 // number
const b = "3" // string

console.log(a + b) // "13" (não 4)
```

Isso é o mesmo que escrever:

`console.log(a.toString() + b) // "13"`

Para corrigir isso fazemos explicit type coercion:

`console.log(a + parseInt(b)) // 4 (proper addition)`


## Other Operators Behave Differently

Diferente de `+`, outros operadores matemáticos convertem string em números:

```javascript
const a = 3 // number
const b = "1" // string

console.log(a - b) // 2 (converte "1" em 1, então 3 - 1)
console.log(a * b) // 3 (converte "1" em 1, então 3 * 1)
```

## Which To Use?

Geralmente, é melhor evitar implicit coercion porque pode levar a resultados não esperados. Ao invés disso, use funções de explicit coercion como `parseInt`, `parseFloat` ou `toString` quando precisarmos converter tipos.



# `NaN (Not a Number)

`NaN` é um valor especial no JavaScript que significa "Not a Number".


## What Causes `NaN`?

`NaN` ocorre quando tentamos converter variáveis não-numéricas (como strings) em números:

```javascript
const result = parseInt("hello")

console.log(result) // NaN
console.log(typeof result) // "number"
```

Mesmo que `NaN` signifique "Not a Number", seu tipo é na verdade `"number"`.


## Checking for `NaN`

Podemos pensar que podemos verificar `NaN` da seguinte forma, mas não funciona:

```javascript
const a = parseInt("hello")

console.log(a == NaN) // false
```

Por que não funciona? `NaN` nunca é igual a alguma coisa, incluindo ele mesmo!


### The Correct Way: `isNaN()`

Para verificar se um valor é `NaN`, use a função builtin `isNaN()`:

```javascript
const a = parseInt("hello") // NaN
const b = 5 // number

console.log(isNaN(a)) // true (a is NaN)
console.log(isNaN(b)) // false (b is a valid number)
```


# Equality: `==` vs `===`

JavaScript possui duas formas de verificar igualdade e elas se comportam de maneiras bem diferentes.


## Double Equals `==` - With Type Coercion

O operador `==` realiza type coercion antes de comparar:

```javascript
console.log(1 == "1") // true (converte string "1" para número 1)

console.log(0 == false) // true (0 is "falsy")

console.log("" == false) // true (empty string is "falsy")
```

Por que? JavaScript converte esses valores para o mesmo tipo antes da comparação. Zero e strings vazias são considerados valores "falsy" que são iguais a `false`. 


## Triple Equals `===` - No Type Coercion

O operador `===` compara ambos os valores **E** tipos sem qualquer coerção:

```javascript
console.log(1 === 1) // true (mesmo tipo e valor)

console.log(1 === "1") // false (tipos diferentes)

console.log(0 === false) // false (tipos diferentes)

console.log("" === false) // false (tipos diferentes)
```

# Not Equals: `!=` vs `!==`

As mesmas regras se aplicam a não iguais:

```javascript
console.log(1 != "1") // false (converte tipos, então compara)

console.log(1 !== "1") // true (diferentes tipos, não são iguais)
```

# Which To Use?

Sempre prefira `===` e `!==` para evitar problemas de type coercion inesperados.

Um caso defensável talvez para se usar loose comparison é quando quero saber se um valor é ou null ou undefined... então, não importaria... qualquer um dos dois valores satisfaria minha condição.

```javascript
const a = null
console.log(a == undefined)
```


# Objects

```javascript
const person = {
  name: "Kyle",
  age: 30
}
console.log(person)
```

## Calling functions

```javascript
const person = {
  name: "Kyle",
  age: 30,
  sayHi: function () {
    console.log("Hi")
  },
}

person.sayHi()
```


# Reference vs Value

No javascript, quando fazemos atribuição de uma variável de tipo primitivo à outra, o JS simplesmente copia o valor da variável de origem para a de destino.

A cópia de valor no JS funciona dessa forma.

## Copying Reference Types

Quando copiamos uma variável que guarda um array ou object, o JS copia a **referência** (endereço de memória), não o dado.

```javascript
const c = [1, 2]
const d = c // copia a referência, não o array

d.push(3) // modifica o array que ambos c e d aponta
```

| Variable | Value (Reference) |
| ---- |
| `c` | `0x001` |
| ---- |
| `d` | `0x001` |

| Memory | Actual Data |
| ---- |
| `0x001 | `[1, 2, 3]` |

Ambos `c` e `d` armazenam o mesmo endereço de memória.


## Creating New References

Quando criamos um novo array/object, o JS aloca um novo endereço de memória:

```javascript
let c = [1, 2] // Memory location 0x001
let d = [3, 4, 5] // Memory location 0x002

d.push(6)
```

## Comparing References

Uma vez que JS compara a coluna `Value (Reference)` e não os conteúdos de fato, dois diferentes arrays/objects com o mesmo conteúdo são considerados diferentes:

```javascript
const a = [1, 2]
const b = [1, 2]

console.log(a == b) // false
console.log(a === b) // false
```

| Variable | Value (Reference) |
| ---- |
| `a` | `0x001` |
| ---- |
| `b` | `0x002` |

| Memory Location | Actual Data |
| ---- |
| `0x001` | `[1, 2]` |
| ---- |
| `0x002` | `[1, 2]` |


O JavaScript está perguntando: "`0x001` é o mesmo que `0x002`?"

A resposta é Não, mesmo que os conteúdos sejam idênticos.


### Objects Work the Same Way

```javascript
let person1 = { name: "Kyle" }
let person2 = person1 // Same reference

person2.name = "Joe"

console.log(person1.name) // "Joe"
console.log(person2.name) // "Joe"
console.log(person1 === person2) // true

const person3 = { name: "Joe" }
console.log(person1 === person3) // false
```


### `const` with References

A keyword `const` nos impede de reatribuir valor a uma variável, mas isso não nos impede de modificar o conteúdo de arrays/objects declarados com `const`.

`const` só se preocupa com a coluna `Value (Reference)`.

```javascript
const arr = [1, 2]

// This workd! We're not changing the reference
arr.push(3)
console.log(arr) // [1, 2, 3]

// This fails! We're trying to change the reference
arr = [4, 5, 6] // TypeError: Assignment to constant variable
```


### Functions and References

Quando passamos arrays/objects para funções, estamos passando a referência o que significa que a função pode modificar o dado original:

```javascript
function addElement(array, element) {
  array.push(element) // modifica o array original
}

const numbers = [1, 2, 3]
addElement(numbers, 4)

console.log(numbers) // [1, 2, 3, 4]
```


# The `this`/`new` Keywords

As keywords `this`/`new` são dois dos mais confusos conceitos no JavaScript, mas eles também são muito poderosos. Entender `this`/`new` é essencial para trabalhar com objects, classes e muitos outros recursos builtin.


## What is `this`?

A keyword `this` refere a um object - mas qual object depende de como e onde `this` é usado. Pense em `this` como uma variável especial que o JavaScript cria automaticamente e seu valor é determinado pelo contexto no qual ele é usado.

```javascript
console.log(this) // no browser, isso por padrão se refere ao object window
```

### `this` With Objects

Quando `this` é usado dentro de um método object, ele se refere ao próprio object:

```javascript
const person = {
  name: "Alice",
  age: 25,
  greet() {
    console.log(`Hello, my name is ${this.name}`)
  },
}

person.greet()
```

Isso é útil para acessar propriedades do objeto de dentro de seus métodos.


### Classes

Classes fornecem uma maneira alternativa de definir objects e seus métodos. Dentro dos métodos da classe, `this` se refere à instância da classe. Para criar uma classe no JavaScript, podemos usar a keyword `class` seguida pelo nome da classe e finalmente colocamos todas os métodos da classe e propriedades dentro dos colchetes `{}`.

```javascript
class Person {
  constructor(name, age) {
    this.name = name
    this.age = age
  }
  
  greet() {
    console.log(`Hello, my name is ${this.name}`)
  }
}
```


# If statement

## Falsy values in JavaScript

false, 0, "", null, undefined, NaN.


## Guard Clauses

Guard clauses são uma forma de lidar com condições mais cedo e sair da função ou quando uma condição não é satisfeita.

```javascript
const weather = "Sunny"

if (weather !== "Sunny") {
  return // Exit early
}

// resto do código
```


## Single Line If Statements

```javascript
if (age >= 18) console.log("You can vote")
else console.log("Cannot vote")
```


# Ternary Operator

Ternary operator é uma maneira curta de escrever if-else simples. É chamado "ternário" porque leva três operandos (partes)


## Basic Syntax

```javascript
const age = 18

age >= 18 ? "trueValue": "falseValue"
```


# Recursion

Recursão é quando uma função chama ela mesma.


## Basic Recursion Example

Vamos começar com uma função recursiva simples que printa números:

```javascript
function printNumbers(number) {
  if (number > 10) return // Base case: stop the recursion
  
  console.log(number)
  printNumbers(number + 1) // Recursive call: function calls itself
}

printNumbers(1) // Prints: 1, 2, 3, 4, 5, 6, 7, 8, 9, 10
```

Isso substitui que deveríamos fazer com um for loop:

```javascript
for (let i = 1; i <= 10; i++) {
  console.log(i)
}
```


## Two Essential Parts of Recursion

Cada função recursiva precisa de dois componentes:

### 1. Base Case (Stopping Condition)

A condição que pára a recursão de continuar eternamente:

```javascript
if (number) return
```

Sem um base case apropriado, teríamos uma recursão infinita e um erro de stack overflow:

```javascript
// This will crash!
function printHi() {
  console.log("Hi")
  printHi() // RangeError: Maximum call stack size exceeded
}

printHi()
```


### 2. Recursive Case (Self-Call)

A função chamando ela mesma com parâmetros modificados:

```javascript
printNumbers(number + 1)
```

## Understanding the Call Stack

Quando uma função chama ela mesma, cada chamada é adicionada à call stack:

```javascript
function countdown(n) {
  console.log(n)
  if (n <= 0) return
  
  console.log("Before")
  countdown(n - 1)
  console.log("After")
}

countdown(3)

// Output:
// 3
// Before
// 2
// Before
// 1
// Before
// 0
// After
// After
// After
```

**Call stack visualization:**

```text
countdown(3) calls countdown(2)
  countdown(2) calls countdown(1)
    countdown(1) calls countdown(0)
      countdown(0) returns
    countdown(1) returns
  countdown(2) returns
countdown(3) returns
```

## When to Use Recursion

Estrutura de dados tipo tree (árvore)

```javascript
const fileSystem = {
  name: "root",
  type: "folder",
  children: [
    {
      name: "documents",
      type: "folder",
      children: [
        { name: "resume.pdf", type: "file" },
        { name: "notes.txt", type: "file" },
      ],
    },
    {
      name: "photos",
      type: "folder",
      children: [{ name: "vacation.jpg", type: "file" }],
    },
    { name: "readme.txt", type: "file" },
  ],
}

// Count all files in the file system
function countFiles(item) {
  // Base case: if it's a file, count it
  if (item.type === "file") return 1

  // Recursive case: if it's a folder, count files in all children
  let count = 0
  for (const child of item.children) {
    count += countFiles(child) // Recursive call for each child
  }
  return count
}

console.log(countFiles(fileSystem)) // 4 files total
```

## Common Mistakes

1. Esquecer o base case

```javascript
// ✅ Good - has base case
function countdown(n) {
  if (n <= 0) return // Base case
  console.log(n)
  countdown(n - 1)
}

// ❌ Bad - no base case
function badCountdown(n) {
  console.log(n)
  badCountdown(n - 1) // This will run forever!
}
```

2. Não alterar o valor para que chegue ao base case

```javascript
// ✅ Good - n gets smaller each time
function countdown(n) {
  if (n <= 0) return
  console.log(n)
  countdown(n - 1) // Moving toward base case
}

// ❌ Bad - n never changes
function badCountdown(n) {
  if (n <= 0) return
  console.log(n)
  countdown(n) // n never changes!
}
```

## When to Use Recursion

- Trabalhar com estruturas de dados aninhadas ou tree-like
- quando o problema pode ser quebrado em sub-problemas menores e similares
- quando a solução recursiva é mais limpa que a iterativa
- Processar dados hierárquicos (sistemas de arquivos, organizational charts, etc)


## Exercise

```javascript
const data = [1, [2, 3], [4, [5, 6]], 7]

function findMax(item) {
  let max = -Infinity

  for (const i of item) {
    if (Array.isArray(i)) {
      // Recursive case: if i is an array, find max in that array
      const subMax = findMax(i)
      max = Math.max(max, subMax)
    } else {
      // Base case: if i is a number, compare with current max
      max = Math.max(max, i)
    }
  }
  return max
}

findMax(data)
```



# Short-Circuit Evaluation

Short-circuit evaluation é um recurso poderoso dos operadores lógicos do JavaScript (`&&` e `||`) que podem fazer nosso código mais eficiente e conciso.


## What is Short-Circuit Evaluation?

Short-circuit evaluation significa que o JavaScript pára de avaliar uma expressão lógica assim que ele sabe o resultado final. Isso "encurta o circuito" ou pula as partes restantes da expressão.


## The `&&` (AND) Operator

Com o operador **AND**, ambos os operandos devem ser `true` para o resultado ser `true`. Se o primeiro operando é `false`, o JavaScript sabe que toda a expressão será `false`, então ele não avalia o segundo operando.

```javascript
const a = false
const b = true

// JavaScript only checks 'a', sees it's false, and stops
const result = a && b
console.log(result) // false

// If we had an expensive function call:
function expensiveFunction() {
  console.log("This is an expensive operation!")
  return true
}

// expensiveFunction() is never called because a is false
const result2 = a && expensiveFunction()
console.log(result2) // false (and no console.log from expensiveFunction)
```

Isso faz do `&&` perfeito para acesso condicional a uma propriedade:

```javascript
// Safe property access
const user = null
user && user.name && console.log(user.name) // Won't error
```

## The `||` (OR) Operator

Com o operador **OR**, se o primeiro operando for `true`, o JavaScript sabe que a expressão inteira será `true`, então ele não avalia o segundo operador.

```javascript
const a = true
const b = false

// JavaScript only checks 'a', sees it's true, and stops
const result = a || b
console.log(result) // true

function expensiveFunction() {
  console.log("This expensive function runs!")
  return false
}

// expensiveFunction() is never called because a is true
const result2 = a || expensiveFunction()
console.log(result2) // true (and no console.log from expensiveFunction)
```

Isso faz do `||` perfeito para fornecer valores de fallback.

```javascript
const userInput = ""
const defaultName = "Guest"

// If userInput is falsy, use defaultName
const displayName = userInput || defaultName
console.log(displayName) // "Guest"

// More examples
const config = {
  theme: null,
  timeout: 0,
}

const theme = config.theme || "light" // "light"
const timeout = config.timeout || 5000 // 5000
const debug = config.debug || false // false
```

## Return Value in Short-Circuit Evaluation

**Important:** Operadores Short-Circuit não somente retornano `true` ou `false` - eles retornam o valor de fato que determinou o resultado!


### AND `&&` Returns:

```javascript
// Returns the first falsy value, or the last value if all are truthy
console.log(false && "hello") // false
console.log(true && "hello") // "hello"
console.log("hi" && "bye") // "bye"
console.log("" && "hello") // "" (empty string is falsy)
console.log(5 && 10 && 15) // 15 (all truthy, returns last)
console.log(5 && 0 && 15) // 0 (first falsy value)
```

### OR `||` Returns:

```javascript
// Returns the first truthy value, or the last value if all are falsy
console.log(false || "hello") // "hello"
console.log(true || "hello") // true
console.log("hi" || "bye") // "hi"
console.log("" || "hello") // "hello"
console.log("" || undefined || "default") // "default"
console.log(0 || false || null) // null (all falsy, returns last)
```

## Modern Alternatives

### Nullish Coalescing `??`

O nullish coalescing operator só considera `null` e `undefined` como falsy então é perfeito para valores default quando `0` ou `false` são válidos:

```javascript
const config = {
  timeout: 0,
  debug: null,
}

// Using || (considers 0 as falsy)
const timeout1 = config.timeout || 5000 // 5000
const debug = config.debug || true // true

// Using ?? (only considers null/undefined as falsy)
const timeout2 = config.timeout ?? 5000 // 0
const debug = config.debug ?? true // true
```


### Optional Chaining `?.`

Só vai acessar propriedades se o valor antes não for `null` ou `undefined`. Isso é ótimo para acessar propriedades de forma aninhada de maneira segura.

```javascript
const user = {
  profile: {
    settings: {
      theme: "dark",
    },
  },
}

// Old way with &&
const theme1 = user && user.profile && user.profile.settings && user.profile.settings.theme

// New way with optional chaining
const theme2 = user?.profile?.settings?.theme

// Works with methods too
user?.notify?.()
```

# Array methods

Array methods são funções que são construídas dentro dos arrays do JavaScript. Podemos chamá-los usando dot notation.

## `forEach` Method

`forEach` é provavelmente o mais comumente usado método de array. Ele faz loop por cada elemento no nosso array e roda uma função para cada um.

```javascript
const numbers = [1, 2, 3, 4, 5]

numbers.forEach((number) => {
  console.log(number)
})
```

## `forEach` with Index

`forEach` também pode nos dar o index de cada elemento:

```javascript
const names = ["Kyle", "Sarah", "John"]

names.forEach((name, index) => {
  console.log(`${name} ${index}`)
})
```

## `map` Method

`map` é similar ao `forEach`, mas com uma diferença: ele **retorna um novo array** baseado no que retornamos da nossa função.

```javascript
const numbers = [1, 2, 3, 4, 5]

const doubled = numbers.map((number) => {
  return number * 2
})

console.log(doubled) // [2, 4, 6,8, 10]
console.log(numbers) // [1, 2, 3, 4, 5]
```


## `filter` Method

`filter` cria um novo array contendo somente os elementos que passaram por um teste. Retorna `true` para manter um elemento, `false` para removê-lo.

```javascript
const members = [1, 2, 3, 4, 5]

const smallNumbers = numbers.filter((number) => {
  return number <= 2
})

console.log(smallNumbers) // [1, 2]
```


## `find` Method

`find` é similar a `filter`, mas só retorna o primeiro elemento que satisfaz a condição.

```javascript
const numbers = [1, 2, 3, 4, 5]

const firstBigNumber = numbers.find((number) => {
  return number > 2
})

console.log(firstBigNumber) // 3 (not an array, just the number)
```


## `some` Method

`some` verifica se **pelo menos um** elemento no array passa no teste. Retorna `true` ou `false`.

```javascript
const numbers = [1, 2, 3, 4, 5]

const hasLargeNumber = numbers.some((number) => {
  number > 2
})

console.log(hasLargeNumber) // true

const hasNegativeNumber = numbers.some((number) => {
  number < 0
})

console.log(hasNegativeNumber) // false
```


## `every` Method

`every` é o oposto do `some`. Ele verifica se todos os elementos passam no teste.

```javascript
const numbers = [1, 2, 3, 4, 5]

const allPositive = numbers.every((number) => {
  return number > 0
})
console.log(allPositive) // true

const allLarge = numbers.every((number) => {
  return number > 3
})
console.log(allLarge) // false
```

## `reduce` Method

`reduce` é o método de array mais poderoso. Ele "reduz" nosso array para um único valor rodando uma função que pega os resultados em um único valor.

```javascript
const numbers = [1, 2, 3, 4, 5]

const sum = numbers.reduce((accumulator, number) => {
  return accumulator + number
}, 0) // 0 é o valor inicial

console.log(sum) // 15 (0+1+2+3+4+5)
```


