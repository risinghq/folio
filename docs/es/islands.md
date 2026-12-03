# Islas

Una isla es un componente de Solid dentro de una página estática. Ponla con un
comentario en su propia línea:

```md
<!-- island counter -->
```

Esta está en vivo:

<!-- island counter -->

## El módulo de islas

La opción `islands` nombra un módulo, con una ruta que parte de la raíz de Vite.
Con los comandos `folio`, esa raíz es la carpeta del paquete, así que
`"docs/islands.ts"` funciona. Su exportación por defecto asocia cada isla con la
función que carga su componente:

```ts
// src/islands.ts
export default {
  counter: () => import("./counter.ts"),
};
```

El nombre de una isla lleva solo minúsculas, dígitos y guiones. Cada isla va en
su propio archivo, y una página carga solo las islas que muestra.

## Cuándo aparece una isla

Una isla se carga cuando está a menos de 400 px de la parte visible de la
página.

`vite build` falla si una página usa un nombre que el módulo de islas no
exporta, e indica la página y la isla. Lee los nombres de la exportación por
defecto: un objeto literal, o una constante que lo contiene. Si un spread o una
clave calculada oculta los nombres, la generación sigue, y el error aparece en
la consola del navegador.

## El idioma de la página

folio pasa a la isla el idioma del texto que la rodea, en `lang`. Así una sola
isla sirve para todas las [traducciones](languages.md):

```ts
export default function Counter(props: { lang: string }) {
  return props.lang === "es" ? "Sumar uno" : "Add one";
}
```

## Estilos

Los estilos del artículo no entran en una isla: sus títulos, listas, enlaces y
bloques de código se ven como diga el CSS de la isla. Las propiedades que se
heredan, como el color del texto y la fuente, sí le llegan.

## Controles

El tema da estilo a estas clases para que las islas las usen: `btn`,
`btn-primary`, `btn-ghost` y `btn-sm` para botones, `select` alrededor de un
`<select>`, y `label` para un texto pequeño de ancho fijo. Los controles
deslizantes y las casillas toman el color de acento. Los valores del tema, como
`--text`, `--line` y `--accent`, son propiedades de CSS en la raíz, así que los
estilos de una isla siguen el tema claro y el oscuro.
