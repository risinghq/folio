# Dar formato a una página

Todos los formatos de esta página son markdown simple. El archivo se sigue
leyendo bien en GitHub y en la copia en Markdown de la página.

Un contenedor se abre con `:::` y su tipo, y se cierra con `:::`. Si contiene
otro, se abre y se cierra con más dos puntos, como `::::`. Un contenedor de un
tipo que no está en esta página queda como texto.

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
o el nombre de archivo de cada uno:

````md
::: code-group

```ts [vite.config.ts]
export default {};
```

```json [package.json]
{ "type": "module" }
```

:::
````

## Gestores de paquetes

Escribe un bloque con comandos de npm y márcalo con `packages`. La página lo
muestra para npm, pnpm, yarn y bun:

````md
```sh packages
npm install -D @risinghq/folio
npm exec folio build
```
````

```sh packages
npm install -D @risinghq/folio
npm exec folio build
```

El bloque acepta `npm install`, `uninstall`, `run`, `test`, `start`, `create` y
`exec`, y `npx`. Usa `npm exec` para una herramienta que el proyecto instala, y
`npx` para una que se descarga y se ejecuta una sola vez. La generación del
sitio falla con un comando que no puede traducir.

## Pestañas

`::: tabs` convierte una lista en pestañas. Cada elemento empieza con el nombre
de la pestaña en negrita y puede llevar todo lo que lleva una página:

```md
::: tabs

- **Panel**

  Abre **Ajustes** y elige **Nueva clave**.

- **API**

  Envía una petición `POST` a `/keys`.

:::
```

::: tabs

- **Panel**

  Abre **Ajustes** y elige **Nueva clave**.

- **API**

  Envía una petición `POST` a `/keys`.

:::

Al elegir una pestaña se abren las que tienen el mismo nombre en todo el sitio,
y la siguiente página lo recuerda. Las pestañas también funcionan sin
JavaScript.

## Pasos

`::: steps` dibuja una lista numerada como un camino:

```md
::: steps

1. Crea la carpeta `docs`.

2. Escribe la primera página.

   Empiézala con un encabezado `#`.

3. Agrega la página a `README.md`.

:::
```

::: steps

1. Crea la carpeta `docs`.

2. Escribe la primera página.

   Empiézala con un encabezado `#`.

3. Agrega la página a `README.md`.

:::

## Tarjetas

`::: cards` dibuja una lista de enlaces como tarjetas. Cada elemento empieza con
el enlace, y lo demás es su texto:

```md
::: cards

- [Islas](islands.md): Pon un componente vivo en una página.
- [Tema](theme.md): Cambia los colores y las fuentes.

:::
```

::: cards

- [Islas](islands.md): Pon un componente vivo en una página.
- [Tema](theme.md): Cambia los colores y las fuentes.

:::

Una línea que solo tiene `<!-- pages -->` se convierte en tarjetas de las
páginas que el índice [pone debajo de esta](write-the-manual.md#el-índice), cada
una con su primer párrafo. Si no tiene ninguna debajo, muestra las que están a
su lado.

## Texto compartido

Una línea que solo tiene un comentario `include` se convierte en el texto de
otro archivo:

```md
<!-- include shared/requirements.md -->
```

La ruta funciona como la de un enlace: parte de la página, o de la carpeta del
manual si empieza con `/`. Los enlaces y las imágenes del archivo compartido
parten de la carpeta de ese archivo. No pongas el archivo en el índice, para que
no sea una página aparte. Si una traducción no tiene el archivo, usa el de la
carpeta del manual.

## Avisos

Una alerta de GitHub se convierte en un aviso con el título de su tipo: `NOTE`,
`TIP`, `IMPORTANT`, `WARNING` o `CAUTION`.

```md
> [!WARNING]
> Esto borra la carpeta.
```

> [!WARNING]
> Esto borra la carpeta.

Un contenedor hace lo mismo con `::: note`, `info`, `tip`, `important`,
`warning`, `caution` o `danger`. El texto que sigue al tipo reemplaza el título
y puede llevar markdown. `::: details` pliega su contenido bajo el título.

```md
::: tip Sé breve
Una idea por página.
:::
```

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
un elemento pone un bloque sobre la placa por cada uno de los suyos.

## Tablas

En una pantalla angosta, una tabla de markdown se desplaza hacia los lados y no
se sale de la página.

| Columna | Significado         |
| ------- | ------------------- |
| `a`     | La primera columna. |
| `b`     | La segunda columna. |

## Notas

`[^nombre]` en el texto cita una nota, y `[^nombre]:` al inicio de una línea la
escribe. Las notas van al final de la página, numeradas en el orden en que el
texto las cita.

```md
La generación toma 13 segundos.[^medida]

[^medida]: Medida con 7200 páginas y 4 núcleos.
```

La generación toma 13 segundos.[^medida]

[^medida]: Medida con 7200 páginas y 4 núcleos.
