# Tema

La opción `theme` define el color de acento y las fuentes del sitio:

```json
{
  "folio": {
    "theme": {
      "accent": "#3b82f6",
      "font": "inter",
      "mono": "jetbrains-mono"
    }
  }
}
```

Todos los campos son opcionales.

## Acento

`accent` acepta cualquier color de CSS. folio lo oscurece en el tema claro y lo
aclara en el oscuro hasta que se pueda leer como texto, así que basta con un
color. El icono de la pestaña, las tarjetas y las palabras clave del código lo
siguen.

Para elegir los dos colores, escribe un par. folio los usa tal como están:

```json
{ "accent": { "light": "#1d4ed8", "dark": "#93c5fd" } }
```

## Fuentes

`font` define la fuente del texto y `mono` la del código. Cada una es el nombre
de una fuente variable de [Fontsource](https://fontsource.org) instalada en tu
proyecto:

```sh
bun add -d @fontsource-variable/inter @fontsource-variable/jetbrains-mono
```

Tu sitio sirve los archivos de las fuentes y los carga por adelantado. Las
tarjetas siguen con Figtree.

## Tu propia hoja de estilos

`css` nombra una hoja de estilos, desde la raíz de Vite, que se carga después de
la de folio. Úsala para cambiar cualquier otro valor:

```json
{ "folio": { "theme": { "css": "docs/theme.css" } } }
```

```css
:root {
  --bg: oklch(0.15 0.01 260);
  --r-md: 4px;
}
:root[data-theme="light"] {
  --bg: white;
}
```

`:root` tiene el tema oscuro y los valores que comparten los dos temas. El tema
claro vuelve a definir sus colores, así que un color que cambies necesita un
valor en cada uno. La lista está en
[`theme/tokens.css`](https://github.com/risinghq/folio/blob/master/theme/tokens.css).

Para una fuente que no está en Fontsource, pon `font` en `false`, que evita que
folio cargue Figtree, y declara la tuya en la hoja de estilos:

```css
@font-face {
  font-family: "Brand Sans";
  src: url("./brand-sans.woff2") format("woff2");
}
:root {
  --font: "Brand Sans", sans-serif;
}
```
