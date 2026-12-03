# DESIGN.md: valores de la interfaz de Monetro

Fuente de verdad visual de `apps/web`. Ningún valor de color, tamaño, radio, espaciado o duración
puede salir de este archivo. Los tokens viven en `src/index.css`; si cambia un valor, se cambia acá
y en `index.css` en el mismo commit.

> Esta guía es el objetivo del rediseño, que se aplica en pasos (ver `plan-pasos-atomicos.md`). Hasta
> que cada paso esté hecho, la UI puede no cumplir una sección. Lo que ya existe como token está en
> `index.css`: superficies, `--raised`, roles de texto, tintes, paleta `--series-*`, radios y utilidades
> `text-title`, `text-figure*` y `text-label`. Alturas, espaciado, motion y componentes compartidos
> todavía son objetivo; `StatBlock` y `EmptyState size="sm"` ya existen.

## Color

Un neutro de cuatro escalones para superficies, un solo color con significado en el chrome y
tonos categóricos solo para gráficos.

| Rol | Token | Oscuro (default) | Claro |
|---|---|---|---|
| Página | `--background` | `#09090b` | `#f8f8f6` |
| Sidebar | `--sidebar` | `#0e0e11` | `#f3f3f1` |
| Card | `--card` | `#141418` | `#ffffff` |
| Elevado (hover, fila activa, escalón) | `--raised` | `#1c1c21` | `#f4f4f2` |
| Popover / diálogo | `--popover` | `#222228` | `#ffffff` |
| Línea fina | `--border` | blanco 7 % | negro 8 % |
| Texto principal | `--foreground` | `#f3f3f5` | `#17171a` |
| Texto secundario | `--secondary-foreground` | `#a1a1a8` | `#52525a` |
| Texto apagado (muted) | `--muted-foreground` | `#7c7c85` | `#66666d` |
| Marca / entra | `--primary`, `--positive` | `#2fb37f` | `#0f7f57` |
| Primario al hover (un paso más oscuro) | `--primary-hover` | `#27a275` | `#0c6a48` |
| Sale / empeora | `--negative` | `#ff6b70` | `#d23f45` |
| Pendiente | `--warning` | `#f6b100` | `#b07800` |
| Tinte positivo (chips de estado) | `--positive-soft` | esmeralda 8 % | esmeralda 8 % |
| KPI elegida (fondo y borde) | `--raised` + `--border` | `#1c1c21` + blanco 7 % | `#f4f4f2` + negro 8 % |
| Tinte negativo | `--negative-soft` | rosa 10 % | rosa 8 % |
| Tinte pendiente | `--warning-soft` | ámbar 10 % | ámbar 10 % |
| USD | `--usd` | `#7b96ff` | `#3e63dd` |

Reglas de uso:
- Esmeralda (`primary`, `positive`) es la marca y el dinero que entra. Rosa (`negative`) es lo que sale
  o empeora. Ámbar (`warning`) es lo pendiente. Son los únicos colores con significado.
- El chrome (fondos, bordes, botones, labels) va en neutros. El color aparece en pocos "momentos":
  montos que entran o salen, el KPI elegido, la acción primaria.
- Montos con signo: `positive` si entra, `negative` si sale. Chips de categoría y estado: fondo tintado
  al 10 %, sin borde de color.

### Paleta categórica (solo gráficos y barras por categoría, cuenta o tarjeta)

Orden fijo: cada categoría conserva su color aunque cambie el filtro. De la séptima en adelante se
agrupan en "Otras". No usar verde ni rojo acá: se leerían como "entra" o "sale".

| Slot | Tono | Oscuro | Claro | Token |
|---|---|---|---|---|
| 1 | Azul | `#3987e5` | `#2a78d6` | `--series-1` |
| 2 | Naranja | `#d95926` | `#e0602a` | `--series-2` |
| 3 | Violeta | `#9085e9` | `#6250d6` | `--series-3` |
| 4 | Oro | `#c98500` | `#c98500` | `--series-4` |
| 5 | Magenta | `#d55181` | `#d55181` | `--series-5` |
| 6 | Cian | `#1a9bb5` | `#1d8fa8` | `--series-6` |
| — | Otras | `#5b5b63` | `#a1a1a8` | `--series-other` |

`--chart-1` a `--chart-5` siguen siendo colores semánticos (entra, sale, comparación) y no son alias de
`--series-*`. Los tokens `--series-*` ya existen pero todavía no los usa ningún gráfico (cada categoría
de la dona sigue en un solo tono con opacidades); aplicarlos es un paso aparte.

## Tipografía

- Familia: Geist Variable (`@fontsource-variable/geist`). Sin Google Fonts.
- Base: 14 px, `line-height` 20 px. Números siempre `tabular-nums`.
- Tamaños permitidos: 12, 13, 14, 16, 20, 24 y las cifras de 28, 36. Nada de `text-[Npx]` suelto.
- Pesos: 400 (texto), 500 (labels, cifras, controles), 600 solo en títulos de página (`text-title`).
- Sentence case. Sin `uppercase`, sin `tracking-wide`. Tracking 0 por debajo de 16 px.
- Sin punto final en títulos, labels ni botones.

Utilidades de tipo (en `index.css`):

| Clase | Tamaño / alto | Peso | Uso |
|---|---|---|---|
| `text-title` | 24 / 32 | 600 | título de página y de sección grande |
| `text-figure` | 28 / 32 | 500 | cifra de card (`StatBlock` default) |
| `text-figure-hero` | 36 / 40 | 500 | saldo principal (`StatBlock` hero) |
| `text-figure-compact` | 20 / 24 | 500 | cifra de franja compacta (`StatBlock` compact) |
| `text-label` | 12 / 16 | 500, muted | label de bloque, encabezado de tabla |
| (base) | 14 / 20 | 400 | cuerpo y controles |
| (small) | 12 / 16 | 400 | texto secundario, Delta, metadatos |

## Espaciado

Grilla de 4 px. Escala: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64.

- Card: padding 20 (`p-5`).
- Panel y sidebar: padding 16 (`p-4`).
- Página: padding 32 en escritorio, 24 en celular. Ancho máximo 1440.
- Dentro de un grupo, menos espacio que entre grupos. Cosas iguales miden lo mismo.
- Label de sección: 24 arriba, 8 abajo.
- Gap entre controles de una fila: 8. Entre filas de sidebar o menú: 2 a 4.
- Inset de texto dentro de card o fila: al menos 12.

## Alturas de control y fila

| Elemento | Alto |
|---|---|
| Botón default | 32 |
| Botón `lg` (formularios) | 36 |
| Botón `sm` / `xs` | 28 / 24 |
| Input, select, MonthPicker, franja de totales | 36 |
| Filas de tabla y listas | 44 |
| Fila de sidebar | 32 (subítems 28) |
| Encabezado de tabla | 40 |
| Tabs (subrayado y segmented) | 32 |

## Radios

Radio interno = radio externo − padding (mínimo 4).

- Controles (botón, input, select, tabs segmented, chip): 8 (`rounded-lg`).
- Cards y paneles: 12 (`rounded-xl`).
- Diálogos, sheets y popovers grandes: 16 (`rounded-2xl`).
- Badges y avatares: pill / círculo (`rounded-full`).

## Elevación y bordes

- Oscuro: profundidad por escalones de superficie (`background` < `card` < `raised` < `popover`) y línea
  fina. Sin sombras de color.
- Card: borde 1 px en `border`.
- Popover y menú: `shadow-md` más anillo de 10 % (`ring-foreground/10`).
- Foco visible: anillo de 3 px en `ring` al 50 %.

## Motion

Un solo easing para todo: `cubic-bezier(0.22, 1, 0.36, 1)` (`--ease-out-quint`).

| Qué | Duración | Animación |
|---|---|---|
| Hover, press y cambio de color | 120 a 150 ms | solo `color`, `background-color`, `border-color`, `transform` |
| Botón al presionar | 120 ms | `scale(0.98)` |
| Popover, menú, tooltip (`motion-menu`) | 180 ms | fade + 4 px desde el borde de apertura |
| Dialog (`motion-dialog`) | 220 ms | fade + scale de 0.97 a 1 |
| Sheet en celular (`motion-sheet`) | 280 ms | slide desde abajo |
| Indicador que se desliza (tabs, KPI elegido, ítem activo) | 220 ms | `layoutId` |
| Entrada de página | 300 ms | fade + 8 px, una vez, stagger de 40 ms en las primeras 6 cards |
| Skeleton | 150 ms | fade-in estático (sin pulso) |
| Números | 450 ms | rodar los dígitos solo cuando cambia el dato (`Money`) |
| Gráficos | 500 ms | se dibujan solo la primera vez |

Reglas:
- Solo animar `opacity`, `transform` y colores. Nunca `width`, `height`, `top` ni `transition-all`.
- Nada en loop: sin pulse, ping, shimmer ni spinners permanentes.
- Sin `hover:scale` en cards.
- `prefers-reduced-motion: reduce` deja las transiciones en ~0 (regla global en `index.css`).

## Patrones prohibidos

Si aparece uno de estos en una pantalla nueva o en una revisión, se corrige antes de cerrar el trabajo.

1. Tres cards iguales en fila como relleno, o grillas de métricas que no comparan nada.
2. Gradientes de color (violeta, azul-rosa, texto con gradiente), glows, blobs u orbes que brillan.
3. Pills o badges brillantes y contadores en pastilla de color. Los contadores van en texto muted.
4. Labels en MAYÚSCULAS con tracking (`uppercase`, `tracking-wide`).
5. Valores sueltos: `text-[Npx]`, `mt-[13px]`, `px` en clases, tamaños fuera de la escala.
6. `transition-all`, `animate-pulse`, `animate-spin` permanente, shimmer.
7. `hover:scale` en cards; cambios de borde bruscos donde corresponde un indicador deslizante.
8. Emoji como íconos de navegación o de acción. Los íconos son Tabler (`components/icons.ts`).
   Excepción consciente: emoji de cuentas y categorías (CLAUDE.md), dentro de una caja de tamaño fijo.
9. Estados vacíos con borde punteado o texto suelto centrado. Usar `EmptyState` (una línea, ícono
   muted, una acción).
10. Listas o cards que dejan un vacío grande debajo del contenido.
11. Botón primario con hover translúcido (`bg-primary/80`) o que cambia a gris.
12. Tablas con scroll horizontal en celular. Ahí va una lista de dos líneas.
13. Hero con dos botones de igual peso. Una sola acción primaria por pantalla.
14. Títulos con punto final, saludos, signos de exclamación.
15. Variaciones sin comparación ("+12 %" sin decir contra qué). Toda variación dice "vs. nov" o similar.
16. Pestañas con dos estilos distintos en la misma app.

## Componentes compartidos

- Botones, inputs, select, tabs, diálogos, sheets, popovers, menús, tooltips, tablas, badges y
  skeletons: `src/components/ui/*` (shadcn, adaptados a esta guía).
- `PageHeader`: título `text-title` y acciones alineadas en la misma línea.
- `EmptyState` (`components/page-header.tsx`): `size="sm"` para dentro de cards.
- `StatBlock` (`components/stat-block.tsx`): label + cifra `<Money>` + `Delta`. Variantes `hero`, `default`, `compact`.
- `MonthPicker` y `TotalsStrip`: 36 px de alto. En celular, la franja pasa a grilla de 2 o 3.
