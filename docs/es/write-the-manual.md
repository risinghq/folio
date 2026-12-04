# Escribir el manual

Un manual es una carpeta de archivos markdown con un índice, `README.md`, que
los ordena.

## El índice

Las listas de `docs/README.md` nombran las páginas. Cada elemento enlaza a un
archivo de la carpeta, y el texto del enlace es el título de la página en la
barra lateral. Un encabezado `##` abre un grupo: la barra lateral y `llms.txt`
lo muestran encima de sus páginas.

```md
- [Primeros pasos](getting-started.md)
- [`createThing`](create-thing.md)

## Guía

- [Escribir páginas](guide/writing.md)
```

El nombre de un archivo, y el de cada carpeta que lo contiene, lleva solo
minúsculas, dígitos y guiones. La ruta sin `.md` es la dirección de la página:
`guide/writing.md` queda en `docs/guide/writing`. La barra lateral quita los
acentos graves del texto del enlace. La generación del sitio falla si un
elemento no enlaza a un archivo así. Una página que no está en el índice no
forma parte del sitio.

Una lista dentro de un elemento se pliega debajo de él. El elemento puede ser
una página o solo un nombre. Un `index.md` se abre en la dirección de su
carpeta. Un elemento también puede enlazar a otro sitio, y un texto entre
acentos graves después del enlace es su etiqueta:

```md
- [Rutas](routing/index.md) `beta`
  - [Rutas dinámicas](routing/dynamic.md)
- Referencia
  - [Opciones](reference/options.md)
- [Cambios](https://example.com/changelog)
```

## Secciones

Un elemento que enlaza al `README.md` de otra carpeta abre una sección. Ese
archivo es el índice de la sección, y sus páginas tienen su propia barra
lateral. El nombre que está arriba de la barra abre la lista de secciones.

```md
- [Primeros pasos](getting-started.md)
- [API](api/README.md)
```

## Una página

El primer encabezado `#` es el título de la página. El primer párrafo que le
sigue es su descripción para los buscadores. La barra lateral numera las páginas
en el orden del índice, salvo que algunas se plieguen.

Una página puede empezar con frontmatter en YAML. `title` reemplaza al
encabezado `#` si falta, `description` al primer párrafo, y `authors` a las
[personas que nombra git](#autores). Las demás claves se ignoran.

```md
---
title: Escribir páginas
description: Cómo una página enlaza, advierte y muestra código.
---
```

Cada encabezado `##` y `###` recibe un ancla y una entrada en el contenido de la
página. En una pantalla ancha, el contenido va en una columna a la derecha. En
una angosta, se pliega al inicio de la página.

Si el sitio tiene [`url`](options.md), el menú junto a Copiar página también
abre ChatGPT o Claude con la petición de leer el Markdown de la página.

## Autores

Debajo del título, la página nombra a las personas que hicieron commits en su
archivo y muestra la fecha del último cambio. Primero va quien hizo más commits.
Los coautores cuentan, los bots no, y un archivo que cambia de lugar conserva su
historial. Un clon sin historial no nombra a nadie.

Quien hace commits con su dirección noreply de GitHub aparece con su foto y un
enlace a su perfil. Para los demás, agrégalos en [`authors`](options.md), por su
usuario de GitHub o por su nombre en git:

```json
"authors": {
  "Ana": { "name": "Ana Ruiz", "url": "https://ana.example", "avatar": "https://ana.example/yo.png" }
}
```

Si git no sabe quién escribió una página, dilo en su frontmatter:

```md
---
authors: Ana, octocat
---
```

Con `authors: false` en las opciones, ninguna página nombra a nadie.

## Búsqueda

El botón Buscar, la tecla `/` y Ctrl+K o Cmd+K abren una búsqueda en todo el
manual. Cada sección `##` y `###` es un resultado bajo el título de su página,
así que el resultado abre justo en su encabezado. Una coincidencia en un
encabezado va antes que una en el texto. Una palabra se encuentra por su
comienzo y aunque tenga un pequeño error. La búsqueda cubre el texto que ve el
lector, incluido el código.

La búsqueda se carga cuando el lector la usa por primera vez. Hasta entonces, la
página no descarga nada de más.

## La página de inicio

`docs/index.md` es la página en `/`. No tiene barra lateral. Su encabezado `#`
es el título grande, y un párrafo que solo tiene enlaces se convierte en una
fila de botones, con el primero relleno:

```md
# mi-paquete

Qué hace mi-paquete, en una línea.

[Empezar](getting-started.md) [GitHub](https://github.com/o/mi-paquete)
```

Una [isla](islands.md) en la última línea de `index.md` va al lado del texto en
una pantalla ancha y debajo en una angosta. Es el lugar para la demostración
principal del proyecto.

Sin `index.md`, la página de inicio muestra el título y un enlace a la primera
página. No pongas `index.md` en la lista de `README.md`.

## Imágenes

Una imagen que está dentro de la carpeta del manual se publica con el sitio:

```md
![El panel de ajustes](images/settings.png)
```

La ruta parte de la página, no sale de la carpeta del manual y termina en
`.png`, `.jpg`, `.jpeg`, `.gif`, `.svg`, `.webp` o `.avif`. El sitio solo copia
las imágenes que muestra alguna página, y la generación falla si falta una. Cada
`<img>` lleva el ancho y el alto del archivo, así que la página no se mueve
cuando carga. Una imagen con dirección `http` o `https` queda como la
escribiste.

## Archivos públicos

El sitio publica cada archivo de `docs/public/` tal como es, desde su raíz:
`docs/public/demo.html` se abre en `/demo`. Un archivo de esa carpeta reemplaza
al que folio escribe con el mismo nombre, como `favicon.svg`, `robots.txt`,
`llms.txt` o `_headers`. Un proyecto con su propia configuración de Vite usa la
carpeta `public/` de Vite.

## Enlaces

Un enlace a otra página, `[Islas](islands.md)`, pasa a ser la dirección de esa
página y conserva su `#ancla`. Un enlace relativo parte de la carpeta de la
página, así que `guide/writing.md` llega a la primera página con
`../getting-started.md`. Un enlace que empieza con `/` parte de la carpeta del
manual y puede omitir `.md`: `/create-thing#options`. Un enlace a cualquier otro
archivo del repositorio, como `../src/index.ts` o una página que no está en el
índice, lo abre en GitHub si la opción `repository` tiene valor.

Cualquier otra ruta es una dirección del sitio, como `/demo` para un
[archivo público](#archivos-públicos). La generación falla si ahí no hay nada, e
indica la página y el enlace.

Las mismas reglas valen para `href`, `src`, `srcset` y `poster` en HTML. Un
enlace de markdown a una dirección `http` o `https` lleva `rel="noreferrer"`.

## Bloques de código

Shiki colorea el código de cualquier lenguaje que conoce. Los demás se muestran
como texto simple. Cada bloque muestra su lenguaje y un botón Copiar. Una
etiqueta entre corchetes después del lenguaje lo reemplaza, por ejemplo para dar
el nombre de un archivo:

````md
```ts [vite.config.ts]
export default {};
```
````

Los números de línea entre llaves después del lenguaje marcan esas líneas, como
en `ts {1,3-5}`. Un comentario al final de una línea marca esa línea:

| Comentario           | La línea                                                        |
| -------------------- | --------------------------------------------------------------- |
| `// [!code ++]`      | se agregó, en verde.                                            |
| `// [!code --]`      | se quitó, en rojo. Copiar no la incluye.                        |
| `// [!code focus]`   | queda nítida; las demás se ven borrosas hasta pasar el puntero. |
| `// [!code hl]`      | está resaltada.                                                 |
| `// [!code error]`   | está marcada como error.                                        |
| `// [!code warning]` | está marcada como advertencia.                                  |

El comentario usa la sintaxis de su lenguaje, como `# [!code ++]` en un bloque
de shell. folio lo quita de la página.

`::: code-group` muestra los bloques que contiene como pestañas, con el lenguaje
o el nombre de archivo de cada uno. Las pestañas funcionan sin JavaScript.

````md
::: code-group

```sh [npm]
npm install @risinghq/folio
```

```sh [bun]
bun add @risinghq/folio
```

:::
````

## Avisos

Una alerta de GitHub se convierte en un aviso con el título de su tipo: `NOTE`,
`TIP`, `IMPORTANT`, `WARNING` o `CAUTION`.

```md
> [!WARNING]
> Esto borra la carpeta.
```

Un contenedor hace lo mismo con `::: note`, `info`, `tip`, `important`,
`warning`, `caution` o `danger`. El texto que sigue al tipo reemplaza el título
y puede llevar markdown. `::: details` pliega su contenido bajo el título,
`::: code-group` muestra bloques de código como pestañas (consulta
[Bloques de código](#bloques-de-código)) y `::: layers` dibuja una lista como
una pila (consulta [Capas](#capas)). Un contenedor de otro tipo queda como
texto.

```md
::: tip Sé breve
Una idea por página.
:::
```

Una cita sin marca sigue siendo una cita.

## Capas

`::: layers` dibuja una lista como una pila de placas, con el primer elemento
arriba. Al elegir una placa se ve su texto. El texto después de `layers` es la
leyenda.

```md
::: layers Una petición

- **Router.** Busca la función que corresponde a la URL.
  - Rutas
  - Middleware
- **Función.** Ejecuta tu código.
- **Base de datos.** Responde la consulta.

:::
```

::: layers Una petición

- **Router.** Busca la función que corresponde a la URL.
  - Rutas
  - Middleware
- **Función.** Ejecuta tu código.
- **Base de datos.** Responde la consulta.

:::

Cada elemento empieza con el nombre de la capa en negrita. Una lista dentro de
un elemento pone un bloque sobre la placa por cada uno de los suyos. En GitHub y
en la copia en Markdown sigue siendo una lista, y la figura funciona sin
JavaScript.

## Tablas

En una pantalla angosta, una tabla de markdown se desplaza hacia los lados y no
se sale de la página.

| Columna | Significado         |
| ------- | ------------------- |
| `a`     | La primera columna. |
| `b`     | La segunda columna. |
