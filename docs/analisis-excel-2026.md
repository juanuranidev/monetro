# Finanzas 2026.xlsx → Monetro: qué falta

Análisis de las 19 hojas del Excel contra el código de Monetro (leído en `master`, con cambios sin commit de otras sesiones; no probé cada pantalla en el navegador). "Tamaño" es una estimación: **S** = un día o menos, **M** = unos días, **L** = una semana o más.

## Qué hay en el Excel

| Hoja | Qué hace |
|---|---|
| Enero … Noviembre | Un libro por mes: ingresos y gastos con fecha y descripción, detalle del resumen de la tarjeta, «Reglas» del mes, porcentaje ahorrado/gastado, capital con y sin plazo fijo, capital en USD al inicio. |
| Resumen 2026 | Ingresos, gastos y neto de cada mes. |
| Plazos Fijos | Inicio, plazo, TNA, ganancia final y estado. |
| Salarios | Cobrado por mes, valor del dólar, cobrado en USD, bonos. |
| General / compra departamento | Simulador del departamento: préstamo en pesos y dólares, cuotas a 12/24/36 meses, ahorro mensual. |
| 2027 / Predicciones económicas | Proyección de capital con aportes, aguinaldo y bonos. |
| Prestamos | Lo prestado a una persona, lo devuelto y lo que falta. |

## 1. Qué falta para reemplazar el Excel

### Ya cubierto (no hace falta tocarlo)
- **Ingresos, gastos y neto por mes**: dashboard (`monthly_table`, `net_by_month`, `income_vs_expense_by_month`).
- **Capital mes a mes con plazos fijos**: `capital_monthly` y `capital_evolution`. El patrimonio del Excel ya existe.
- **Plazos fijos con interés devengado**: módulo `fixed-deposits`.
- **Gastos que se repiten** (Claro, gimnasio, expensas, Netflix…): `recurring-expenses`, que además detecta los repetidos solo.
- **Resumen de la tarjeta**: `card-statements` lo compara contra tus movimientos. Las cuotas se leen como «(cuota 2 de 3)» en la descripción.
- **«Arreglo» del mes**: `adjustBalance` nivela una cuenta.
- **Dólar de cada día e IPC**: `currencies` e `inflation`; la card «Categoría vs inflación» ya compara.
- **Interés compuesto**: herramienta en `/tools`.

### Falta, de más a menos importante

| # | Qué | Hoja que lo motiva | Qué hace Monetro hoy | Tamaño |
|---|---|---|---|---|
| 1 | **Cargar la historia 2026** (≈400 movimientos de Enero a Noviembre) | Las hojas mensuales | El importador de Excel (`account-import/read-excel.ts`) solo lee el formato de Santander y la primera hoja. Sin historia, los gráficos del año quedan vacíos. | S–M (script de una sola vez o un importador «Fecha / Descripción / Ingreso / Gasto» con vista previa) |
| 2 | **Presupuestos por categoría y metas del mes** («no más de $2,5M de gastos», «más de $4M de ingresos», «no más pedir comida») | «Reglas» al pie de cada mes; «% ahorrado» y «% gastado» | No existe nada (ni módulo, ni card, ni en `CLAUDE.md`). | M–L (módulo `budgets`, avance en dashboard, % ahorrado) |
| 3 | **Cuotas pendientes y próximos resúmenes** | Detalle de tarjeta: «(Cuota 3 de 6)», Pvs, Naldo, Newsport | Lee la cuota como texto pero no sabe cuánto de los próximos resúmenes ya está comprometido. | M (extraer N de M, proyectar los resúmenes siguientes) |
| 4 | **Proyección de caja** a futuro (hecho: herramienta `/tools/cash-projection`, meses a elección, sueldo, extras y renovación de plazos; faltan cuotas y escenarios) | «2027», «Predicciones económicas» (aportes, aguinaldo, bonos, TNA) | No hay card ni pantalla de proyección en `master`. Hay una sesión de «Proyección de caja a 60 días» con plan, sin código mergeado. | M (60 días); L si suma aguinaldo, bonos y aportes a un año |
| 5 | **Salario real** (cobrado en pesos, en USD y contra la inflación) | «Salarios» | El IPC y el dólar están, pero no hay un gráfico que cruce tus ingresos de salario con ellos. | S–M (card de análisis) |
| 6 | **Préstamos entre personas** | «Prestamos» (lo prestado, lo devuelto, lo que falta) | No hay concepto de deuda a terceros: hoy sería un gasto y un ingreso sueltos, sin saldo pendiente. | M |
| 7 | **Simulador de compra del departamento** | «compra departamento» | `tools` solo tiene interés compuesto. Es una calculadora, no un registro. | M (otra herramienta en `/tools`) |
| 8 | **Patrimonio en USD al inicio de cada mes** | «Capital en usd inicio de mes» | `capital_monthly` existe en pesos; revisar que respete la moneda equivalente elegida. | S |

### Cosas del Excel que conviene no copiar
- Los `#REF!` (Capital disponible y Plazo Fijo de Julio a Septiembre) y los montos guardados como texto («$33.966,55») son errores de la planilla; Monetro no los necesita.
- «Fondeo Balanz» y las inversiones: afuera del MVP según `CLAUDE.md`.

## 2. Qué le falta al producto en general

Ordenado por valor para una persona que usa Monetro todos los meses.

1. **Presupuestos y alertas** (mismo ítem 2 de arriba). Es lo que más pide quien usa una app de gastos, y hoy no hay.
2. **Cuotas y próximos resúmenes** (ítem 3).
3. **Proyección de caja** (ítem 4): saldo esperado según recurrentes, cuotas, plazos fijos que vencen y salarios.
4. **Exportar y backup.** Los datos viven en un volumen de Docker; no hay exportación ni respaldo propio. Un CSV/JSON de todo y un backup programado son baratos y evitan el peor caso (S–M).
5. **Suscripciones y aumentos**: ya hay gastos fijos; falta avisar cuando una suscripción sube de precio (S–M).
6. **Santander**: faltan las transferencias enviadas y recibidas (pendiente documentado en `CLAUDE.md`) (M).
7. **Mercado Pago**: no se puede leer el saldo real y el reporte llega una vez por día (límites de su API); «Revisar ahora» pide un reporte manual (cambio en curso en otra sesión).
8. **Celular**: PWA instalable y avisos de pendientes (M).
9. **Metas de ahorro** (aportar a un objetivo con fecha), una vez que existan los presupuestos (M).
10. **Deudas y préstamos** (ítem 6) como módulo propio, reutilizable para tarjeta, alquiler y personas.

## Orden recomendado

1. **Cargar la historia 2026** (S–M): sin datos, ninguna otra mejora se puede mirar con tus números reales.
2. **Presupuestos por categoría con avance y % ahorrado** (M–L): reemplaza las «Reglas» del pie de cada hoja.
3. **Cuotas pendientes y próximos resúmenes** (M): alimenta la proyección.
4. **Proyección de caja** (M, retomando la sesión de 60 días): suma cuotas, recurrentes, plazos y salario.
5. **Exportar y backup** (S–M): se puede hacer en cualquier momento; conviene antes de cargar la historia.

## Pregunta

¿Por cuál empezamos: la **carga de la historia 2026**, los **presupuestos** o las **cuotas**?
