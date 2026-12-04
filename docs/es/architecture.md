# Arquitectura

folio convierte una carpeta `docs/` en HTML estático cuando se genera el sitio.
Después, el navegador agrega la búsqueda y las [islas](islands.md).

::: layers De un archivo markdown a una página

- **Tu repositorio.** folio lee el manual y los datos que de otro modo tendría
  que pedirte.
  - `docs/README.md` ordena las páginas.
  - `package.json` da el título, la versión y los enlaces.
  - El historial de git da la fecha y los autores de cada página.
- **La generación.** Un plugin de Vite crea todas las páginas, y el servidor de
  desarrollo usa el mismo código.
  - El markdown pasa a ser un artículo, con sus avisos y figuras.
  - Shiki colorea el código.
  - Cada sección entra en el índice de búsqueda.
- **El sitio estático.** Cualquier servidor estático puede publicar los
  archivos.
  - Las páginas HTML.
  - Una copia en Markdown de cada página, para agentes.
- **El navegador.** Una página se puede leer antes de que cargue su código. Lo
  demás se carga cuando el lector llega a ello.
  - La búsqueda se carga cuando el lector la usa.
  - Una isla se carga cuando el lector se acerca.

:::
