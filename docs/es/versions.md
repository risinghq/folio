# Versiones

Quien usa una versión anterior necesita el manual de esa versión. Nombra cada
una en [`versions`](options.md), con la etiqueta o la rama de git que la
contiene:

```json
{
  "folio": { "versions": { "2.x": "v2.8.1", "1.x": "v1.9.0" } }
}
```

folio lee la carpeta `docs/` de esa etiqueta, así que no hay que guardar una
copia en el repositorio. El `docs/start.md` de `v1.9.0` queda en
`/docs/1.x/start`. El manual de tu copia de trabajo es la versión actual y
conserva sus direcciones.

La versión que aparece en el encabezado se convierte en un menú que abre la
misma página en otra versión. Si una versión no tiene la página, el menú lo
indica, y el lector llega a una página con un enlace a la versión más reciente
que sí la tiene.

## Corregir un manual antiguo

Una etiqueta no cambia nunca. Para corregir un manual antiguo, haz que su
versión apunte a una rama:

```json
{
  "folio": { "versions": { "1.x": "1.x-docs" } }
}
```

La próxima vez que generes el sitio, usará el último commit de la rama.

## Qué no incluye una página antigua

Cada página antigua dice a qué versión corresponde y enlaza a la actual. La
búsqueda cubre la versión que está abierta. Los buscadores van a la versión
actual de la página, si todavía existe.

Las [islas](islands.md) ejecutan el código de la versión actual, así que una
página antigua pone en su lugar un enlace a la página actual.

Un enlace roto en una versión antigua no detiene la generación del sitio.

## En CI

Un clon de CI muchas veces no trae etiquetas. folio descarga de `origin` las que
necesita, y la generación falla si la etiqueta o la rama de una versión no
existe.
