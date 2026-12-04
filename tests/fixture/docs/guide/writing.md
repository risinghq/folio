---
title: Writing pages
description: How a page in a folder links, warns and labels code.
outline: deep
---

See [the start](../getting-started.md), [createThing](/create-thing#options) and
the [config](../../vite.config.ts).

> [!WARNING]
> Mind the gap.

::: tip Keep it short
A **tip** that links [createThing](../create-thing.md).
:::

::: details
Hidden text.
:::

> A plain quote.

```ts [vite.config.ts]
export default {};
```

![The fixture](../images/shot.svg)

::: code-group
```sh [npm]
npm i folio
```

```js [diff.js]
old(); // [!code --]
next(); // [!code ++]
```
:::

::: layers The stack

- **App.** Your code.
  - Views
  - Routes
- **Store.** What it keeps.

:::

```sh packages
npm install folio
```

::: tabs

- **npm** comes with Node.js.
- **bun** is a runtime.

:::
