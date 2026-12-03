# Páginas para agentes

folio escribe cada página también como Markdown, para agentes de IA y otras
herramientas que leen texto. Si el manual está en varios
[idiomas](languages.md), reciben solo el predeterminado:

```sh
curl https://opensource.rising.sh/folio/docs/options.md
```

```markdown
---
title: "Options"
description: "Set options in the folio field of package.json:"
url: "https://opensource.rising.sh/folio/docs/options"
---

# Options

Set options in the `folio` field of `package.json`:
```

| Ruta             | Contenido                                                           |
| ---------------- | ------------------------------------------------------------------- |
| `docs/<slug>.md` | Una página del manual.                                              |
| `index.md`       | La página de inicio, si la carpeta del manual tiene `index.md`.     |
| `llms.txt`       | El índice del manual en el formato [llms.txt](https://llmstxt.org). |
| `llms-full.txt`  | Todas las páginas del manual en un archivo, en el orden del manual. |

Cada archivo es el markdown de la página con tres cambios. Un enlace a otra
página del manual apunta a su archivo `.md`, y una imagen apunta a su dirección
en el sitio. Las dos direcciones son completas si el sitio tiene
[`url`](options.md). Una isla se convierte en una línea con un enlace a la
página web, donde funciona.

Cada página HTML indica dónde está su Markdown en una etiqueta
`<link rel="alternate" type="text/markdown">`. Al inicio de cada página del
manual, Copiar página copia su Markdown, y el menú que está al lado lo abre.

Si un proyecto de Vite tiene su propio `public/llms.txt`, o cualquier otro de
estos archivos, se usa el suyo.

## Markdown en la misma dirección

Un agente que envía `Accept: text/markdown` recibe el Markdown en la dirección
de la propia página. Claude Code y OpenCode lo envían:

```sh
curl -H 'Accept: text/markdown' https://opensource.rising.sh/folio/docs/options
```

La respuesta lleva `Content-Type: text/markdown` y `Vary: Accept`. Un navegador,
o `curl` sin opciones, pide cualquier tipo con `*/*` y recibe el HTML.

`bun run docs:dev` responde así. Un servidor estático tiene un solo archivo para
cada ruta, así que necesita una función delante. En Cloudflare Workers,
`@risinghq/folio/negotiate` hace esa elección sin otras dependencias:

```ts
import { markdownPath, prefersMarkdown } from "@risinghq/folio/negotiate";

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const markdown = prefersMarkdown(request.headers.get("Accept"))
      ? markdownPath(url.pathname)
      : undefined;
    if (markdown) {
      const response = await env.ASSETS.fetch(new URL(markdown, url));
      if (response.ok) return response;
    }
    return env.ASSETS.fetch(request);
  },
};
```

`markdownPath` acepta la ruta base del sitio como segundo argumento. El sitio de
folio usa este código en
[`site/worker.ts`](https://github.com/risinghq/folio/blob/master/site/worker.ts),
que también agrega las cabeceras de arriba. Su
[`site/wrangler.jsonc`](https://github.com/risinghq/folio/blob/master/site/wrangler.jsonc)
conecta los archivos como `ASSETS` y ejecuta primero el Worker en `/` y
`/docs/*`.
