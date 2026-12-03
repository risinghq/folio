# Primeros pasos

Con tres comandos agregas un manual a un paquete y lo ves en tu equipo.
Ejecútalos en la carpeta del paquete:

```sh
bun add -d @risinghq/folio
bunx folio init
bun run docs:dev
```

El primero instala folio con Vite y Solid. El segundo escribe un manual inicial
y tres scripts. El tercero abre el sitio en `localhost:5173` y actualiza la
página cuando cambia un archivo de `docs/`.

## Qué escribe init

`folio init` crea los archivos de esta lista que todavía no existan:

```text
docs/README.md            el índice: su primera lista ordena las páginas
docs/index.md             la página de inicio
docs/getting-started.md   la primera página
```

También agrega `docs:dev`, `docs:build` y `docs:preview` a `package.json`, y
`.folio` a `.gitignore`. `bun run docs:build` escribe el sitio estático en
`.folio/`. [Generar y publicar](build-and-host.md) explica cómo ponerlo en
línea.

El título, la versión, la descripción y el enlace a GitHub salen de
`package.json`. En [Opciones](options.md) está todo lo demás que puedes ajustar.

## Con tu propia configuración de Vite

Si tu proyecto ya usa Vite, o si tus islas necesitan un plugin de Vite como
`vite-plugin-solid` para JSX, agrega folio a esa configuración:

```ts
// vite.config.ts
import { folio } from "@risinghq/folio";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [folio({ islands: "src/islands.ts" })],
});
```

Entonces `vite` muestra el sitio y `vite build` lo escribe en el `outDir` de
Vite. Los comandos `folio` no leen la configuración de Vite.
