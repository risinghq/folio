# Generar y publicar

`bun run docs:build` escribe un sitio estático en `.folio/`:

```text
.folio/
  index.html
  404.html
  docs/getting-started.html
  docs/getting-started/index.html
  docs/getting-started.md
  docs/images/...
  index.md
  llms.txt
  llms-full.txt
  assets/...
  assets/search-<hash>.json
  favicon.svg
  og/index.png
  og/docs/getting-started.png
  sitemap.xml
  robots.txt
  _headers
  .nojekyll
```

Las tarjetas de `og/`, `sitemap.xml` y `robots.txt` necesitan la
[`url`](options.md) del sitio. Los archivos `.md` y `llms` son para agentes;
consulta [Páginas para agentes](agents.md). `favicon.svg` es la marca del
encabezado con el color de acento, y cada página lo usa como icono de su
pestaña.

Con un [`logo`](options.md), el logo reemplaza al cuadrado de acento en el
encabezado y en las tarjetas, y `favicon.svg` es una copia suya. folio también
dibuja `favicon.ico` de 32 píxeles y `apple-touch-icon.png` de 180, con el logo
centrado en un cuadrado transparente. El encabezado muestra el logo tal como es.
Un logo que cambia de color con `prefers-color-scheme` sigue el ajuste del
sistema del lector, no el botón de claro y oscuro del sitio. El ICO, el PNG y
las tarjetas dibujan el logo con los estilos que están fuera de toda media
query.

Si un proyecto de Vite tiene su propio `public/favicon.svg`, `favicon.ico` o
`apple-touch-icon.png`, se usa ese archivo.

Cada página se escribe dos veces, como `docs/<slug>.html` y como
`docs/<slug>/index.html`, para que `docs/<slug>` abra en cualquier servidor. Las
demás rutas deben mostrar `404.html`, que lista las páginas del manual. Un
proyecto con su propia configuración de Vite ejecuta `vite build`, que escribe
los mismos archivos en el `outDir` de Vite.

## Ver el resultado

```sh
bun run docs:preview
```

Muestra los archivos generados igual que un servidor estático, con la página 404
incluida.

## Un sitio dentro de una ruta

Si el sitio no está en la raíz de su dominio, pasa su dirección con `--url`.
folio pone todos los enlaces y archivos bajo esa ruta:

```sh
bunx folio build --url https://example.com/mi-paquete/
```

`--base /mi-paquete/` define solo la ruta. Con una configuración de Vite, usa
`base` de Vite y la [`url`](options.md) de folio.

## GitHub Pages

En los ajustes del repositorio, en Pages, elige GitHub Actions como origen.
Agrega este workflow como `.github/workflows/docs.yml`, con tu rama
predeterminada:

```yaml
name: docs
on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  deploy:
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deploy.outputs.page_url }}
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 0
      - uses: oven-sh/setup-bun@v2
      - run: bun install --frozen-lockfile
      - id: pages
        uses: actions/configure-pages@v6
      - run: bunx folio build --url "${{ steps.pages.outputs.base_url }}"
      - uses: actions/upload-pages-artifact@v5
        with:
          path: .folio
      - id: deploy
        uses: actions/deploy-pages@v5
```

`configure-pages` conoce la dirección del sitio, así que el mismo workflow sirve
para `owner.github.io/repo` y para un dominio propio. `fetch-depth: 0` descarga
el historial, de donde sale la fecha de actualización de cada página.

## Vercel

Importa el repositorio y escribe `folio build` como comando de build. Si no,
Vercel ejecuta el script `build` del paquete, que genera el paquete. Deja vacío
el directorio de salida.

En Vercel, folio escribe también `.vercel/output/`, que es lo que Vercel
publica. Contiene el sitio con sus rutas: direcciones limpias, la página 404, un
año de caché para `assets/` y Markdown para los agentes que lo piden. Si
`package.json` no indica la dirección del sitio ni el repositorio, folio los
toma de Vercel.

Vercel clona solo los últimos commits, así que ahí las páginas no muestran la
fecha de actualización.

## Cloudflare

En Cloudflare Workers, sirve la carpeta como archivos estáticos con
`not_found_handling` en `404-page`. El sitio de folio lo hace en
[`site/wrangler.jsonc`](https://github.com/risinghq/folio/blob/master/site/wrangler.jsonc).

## Buscadores

`sitemap.xml` lista la página de inicio y todas las páginas del manual con su
dirección completa. `robots.txt` indica a los buscadores dónde está. Los
buscadores solo leen `robots.txt` en la raíz de un dominio, así que un sitio con
`--base` no lo incluye. `404.html` pide a los buscadores que no la guarden. Si
un proyecto de Vite tiene su propio `public/sitemap.xml` o `public/robots.txt`,
se usa ese archivo.

## Cambio de página

Cloudflare y Netlify leen `_headers`, que pide a los navegadores guardar durante
un año los archivos de `assets/`. Si un proyecto de Vite tiene su propio
`public/_headers`, se usa ese archivo. En Vercel se aplica la misma regla.
GitHub Pages usa la suya y no permite cambiarla.

Cuando el lector pasa el puntero sobre un enlace, el navegador prepara esa
página, así que aparece en cuanto hace clic. Los navegadores que no pueden
prepararla la descargan por adelantado. El cambio de página es un fundido, si el
navegador lo permite y el lector acepta animaciones.
