# Opciones

Escribe las opciones en el campo `folio` de `package.json`:

```json
{
  "name": "mi-paquete",
  "folio": {
    "islands": "docs/islands.ts",
    "nav": [{ "text": "Galería", "href": "showcase.md" }],
    "footer": "Con licencia MIT."
  }
}
```

Un proyecto con su propia configuración de Vite pasa el mismo objeto al plugin,
`folio({ islands: "src/islands.ts" })`. Una opción del plugin reemplaza a la de
`package.json`.

| Opción        | Valor predeterminado       | Efecto                                                                                                                                                      |
| ------------- | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`       | `name`, sin su ámbito      | El nombre del proyecto, en el encabezado y al final del título de cada página.                                                                              |
| `version`     | `version`                  | La versión que aparece junto al nombre.                                                                                                                     |
| `description` | `description`              | La descripción de la página de inicio para los buscadores.                                                                                                  |
| `logo`        | el cuadrado de acento      | Un archivo SVG, desde la raíz de Vite: la marca del encabezado, de las tarjetas y de la pestaña.                                                            |
| `theme`       | el de folio                | El color de acento, las fuentes y la hoja de estilos. Consulta [Tema](theme.md).                                                                            |
| `repository`  | `repository`, o `origin`   | La dirección del repositorio. Agrega el enlace a GitHub y Editar esta página.                                                                               |
| `npm`         | `name`, si no es `private` | El paquete de npm que enlaza el encabezado. `false` no enlaza ninguno.                                                                                      |
| `package`     | ninguno                    | La carpeta del paquete documentado, desde la raíz de Vite. Se explica más abajo.                                                                            |
| `docs`        | `"docs"`                   | La carpeta del manual, desde la raíz de Vite.                                                                                                               |
| `branch`      | la rama predeterminada     | La rama que abre Editar esta página.                                                                                                                        |
| `docsPath`    | la ruta de la carpeta      | La ruta de la carpeta del manual dentro del repositorio.                                                                                                    |
| `authors`     | `{}`                       | El nombre, el enlace y la foto de los autores. `false` no nombra a nadie. Consulta [Autores](write-the-manual.md#autores).                                  |
| `updated`     | `true`                     | Si una página muestra la fecha de su último cambio.                                                                                                         |
| `languages`   | `["en"]`                   | Los idiomas del manual, con el predeterminado primero. Consulta [Idiomas](languages.md).                                                                    |
| `text`        | `{}`                       | Las palabras de la interfaz en cada idioma. Consulta [Idiomas](languages.md#la-interfaz).                                                                   |
| `versions`    | `{}`                       | Las versiones anteriores del manual y sus etiquetas de git. Consulta [Versiones](versions.md).                                                              |
| `islands`     | ninguno                    | Un módulo que asocia cada isla con la función que la carga.                                                                                                 |
| `nav`         | `[]`                       | Más enlaces en el encabezado: una dirección o una [página](write-the-manual.md#una-página-fuera-del-manual). Pueden [traducirse](languages.md#la-interfaz). |
| `footer`      | `""`                       | Una línea al pie, en HTML. Puede [traducirse](languages.md#la-interfaz).                                                                                    |
| `url`         | `homepage`                 | La dirección pública del sitio. Agrega el mapa del sitio, los enlaces canónicos, las tarjetas y los enlaces Preguntar.                                      |
| `ogImage`     | una tarjeta por página     | La imagen que comparten todas las páginas: una URL o una ruta del sitio. `false` no comparte ninguna.                                                       |

Los valores predeterminados con letra de código son campos del `package.json`
más cercano a la raíz de Vite, hacia arriba. `repository` acepta `o/r`,
`github:o/r` y direcciones `git+https`, `git://` y `git@`. folio ignora
`homepage` si apunta a GitHub, que es lo que escribe `npm init`.

Si falta el campo `repository`, folio toma la dirección del remoto `origin` de
git, o de la ejecución de GitHub Actions. `docsPath` sale del lugar de la
carpeta en el repositorio, así que solo hace falta si generas el sitio fuera de
él.

La rama predeterminada es la que nombra `origin/HEAD`. En GitHub Actions no
existe `origin/HEAD`, así que folio la toma del evento del workflow. Si no hay
ninguna de las dos, es `master`.

## Búsqueda y vistas previas

Cada página lleva su título y su resumen en etiquetas Open Graph. Con `url`,
lleva también su dirección canónica y una imagen para compartir, y el sitio
incluye
[`sitemap.xml`, `robots.txt` y las tarjetas](build-and-host.md#buscadores). Cada
tarjeta muestra el título y el resumen de la página sobre el tema oscuro.

## Un sitio en una subcarpeta

Si la configuración de Vite está en una subcarpeta, indica en `docs` dónde está
el manual. El sitio de folio lo hace en
[`site/vite.config.ts`](https://github.com/risinghq/folio/blob/master/site/vite.config.ts):

```ts
folio({ docs: "../docs", islands: "src/islands.ts" });
```

## Un monorepo

Ejecuta `folio` en la carpeta del paquete. El título, la versión y el enlace a
npm salen de su `package.json`, y Editar esta página abre
`packages/<nombre>/docs/…` en el repositorio.

```sh
cd packages/thing
bunx folio dev
```

Si el sitio es un paquete privado aparte, nombra en `package` el paquete que
documenta:

```json
{
  "name": "thing-site",
  "private": true,
  "folio": { "docs": "../docs", "package": "../packages/thing" }
}
```

El campo `folio` se queda en el `package.json` del sitio. Los demás valores
salen del paquete que nombra `package`.
