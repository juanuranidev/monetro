import type { TutorialKey } from '@monetro/shared';

export interface TutorialStep {
  /** Elemento de la pantalla que señala el paso: `data-tutorial` del elemento. */
  target: string;
  title: string;
  /** Qué es y para qué sirve. */
  body: string;
  /** Caso concreto para entender el paso. */
  example?: string;
}

export interface TutorialContent {
  /** Nombre de la pantalla, para el encabezado del tutorial. */
  screen: string;
  steps: TutorialStep[];
}

/** Textos de los tutoriales. Una entrada por pantalla; las claves están en `@monetro/shared`. */
export const TUTORIALS: Record<TutorialKey, TutorialContent> = {
  dashboard: {
    screen: 'Dashboard',
    steps: [
      {
        target: 'dashboard-cards',
        title: 'Las cards son tu resumen',
        body: 'Cada card muestra un número o un gráfico: ingresos, gastos, neto, evolución del saldo o gastos por categoría.',
        example: 'La card de gastos por categoría te dice en qué se va la plata del período.',
      },
      {
        target: 'dashboard-currency',
        title: 'Moneda',
        body: 'ARS y USD cambian la moneda de todo el resumen. Lo que está en USD se convierte con el dólar de Ámbito.',
        example: 'Con USD ves el mes en dólares, aunque cobres en pesos.',
      },
      {
        target: 'dashboard-period',
        title: 'Período',
        body: 'Elige el rango que se analiza. Cada número se compara con el tramo anterior y la flecha te muestra si subió o bajó.',
        example: 'Con "Este mes" ves si gastaste más o menos que el mes pasado.',
      },
      {
        target: 'dashboard-edit',
        title: 'Editar el dashboard',
        body: 'Pulsa Editar para mover, cambiar de tamaño, quitar o agregar cards. Después guarda o cancela.',
        example: 'Arrastra "Transacciones recientes" arriba de todo y guarda.',
      },
    ],
  },
  movimientos: {
    screen: 'Movimientos',
    steps: [
      {
        target: 'tx-list',
        title: 'Tus movimientos',
        body: 'Cada fila es un ingreso o un gasto, con su monto, cuenta, categoría y fecha.',
        example: 'Pagaste el súper: gasto de $25.000 en Supermercado.',
      },
      {
        target: 'tx-new',
        title: 'Nuevo movimiento',
        body: 'Carga un gasto o un ingreso a mano. El monto siempre es positivo: el tipo indica si el dinero entra o sale.',
        example: 'Gasto de $4.500 en Transporte, desde la cuenta Banco.',
      },
      {
        target: 'tx-filters',
        title: 'Buscar y filtrar',
        body: 'Busca por descripción y filtra por tipo, cuenta o mes. Los filtros se combinan.',
        example: 'Escribe "Mercado" y elige la cuenta Banco para ver solo esas compras.',
      },
      {
        target: 'tx-list',
        title: 'Pendientes',
        body: 'Los pendientes son avisos que llegaron por mail y esperan tu revisión. Ábrelos, revisa y guarda para confirmarlos.',
        example: 'Un aviso de compra con tarjeta: abre, revisa la categoría y guarda.',
      },
    ],
  },
  cuentas: {
    screen: 'Cuentas',
    steps: [
      {
        target: 'accounts-list',
        title: 'Tus cuentas y saldos',
        body: 'Cada cuenta muestra su saldo actual. Las tarjetas aparecen dentro de la cuenta a la que pertenecen.',
        example: 'Banco Santander con $900.000 y, adentro, la Visa 4242.',
      },
      {
        target: 'accounts-new',
        title: 'Nueva cuenta',
        body: 'Crea una cuenta por cada banco, billetera o caja de efectivo. La moneda se elige al crearla y no se puede cambiar después.',
        example: 'Efectivo en ARS con saldo inicial de $20.000.',
      },
      {
        target: 'accounts-card',
        title: 'Nueva tarjeta',
        body: 'Agrega una tarjeta de crédito a una cuenta. Sus consumos no mueven el saldo hasta que pagas el resumen.',
        example: 'Visa terminada en 4242, colgada de Banco Santander.',
      },
    ],
  },
  tarjetas: {
    screen: 'Tarjeta',
    steps: [
      {
        target: 'card-summary',
        title: 'Datos de la tarjeta',
        body: 'Aquí ves la marca, el nivel y los últimos cuatro números de la tarjeta, junto con el consumo del mes.',
        example: 'Visa · terminada en 4242.',
      },
      {
        target: 'card-new',
        title: 'Cargar un consumo',
        body: 'Agrega una compra hecha con esta tarjeta. Se suma a los consumos del mes, pero no mueve el saldo de la cuenta hasta pagar el resumen.',
        example: 'Compra de $12.000 en Restaurantes.',
      },
    ],
  },
  categorias: {
    screen: 'Categorías',
    steps: [
      {
        target: 'categories-list',
        title: 'Tus categorías',
        body: 'Sirven para agrupar movimientos y ver en qué se va la plata. Cada una tiene un emoji para reconocerla de un vistazo.',
        example: '🛒 Supermercado y 🚌 Transporte.',
      },
      {
        target: 'categories-new',
        title: 'Nueva categoría',
        body: 'Crea una categoría con su nombre y su emoji. Después la eliges al cargar cada movimiento.',
        example: '🍕 Delivery.',
      },
      {
        target: 'categories-list',
        title: 'Editar',
        body: 'Pulsa una categoría para cambiar su nombre o su emoji. Los movimientos que la usan se actualizan solos.',
        example: 'Renombra "Comida" a "Restaurantes".',
      },
    ],
  },
  reglas: {
    screen: 'Reglas',
    steps: [
      {
        target: 'rules-list',
        title: 'Tus reglas',
        body: 'Cada regla tiene condiciones (cuándo se cumple) y acciones (qué hace). Se aplica sola a los movimientos nuevos y a lo que llega por mail.',
        example: 'Si la descripción contiene "uber", asigna la categoría Transporte.',
      },
      {
        target: 'rules-list',
        title: 'El orden importa',
        body: 'Se evalúan de arriba hacia abajo y, para cada acción, gana la primera que coincide. Usa las flechas para subir o bajar prioridad.',
        example: '"Uber → Transporte" arriba gana sobre "Uber → Viajes".',
      },
      {
        target: 'rules-new',
        title: 'Nueva regla',
        body: 'Crea una regla con sus condiciones y acciones. También puedes aplicarla a movimientos que ya cargaste.',
        example: 'Corrige de una vez los 30 viajes viejos de Uber.',
      },
    ],
  },
  configuracion: {
    screen: 'Configuración',
    steps: [
      {
        target: 'settings-tabs',
        title: 'Perfil e importación',
        body: 'Perfil tiene tu nombre y tu foto. Importación por mail configura cómo entran los avisos del banco.',
        example: 'Cambia tu nombre o sube una foto de hasta 2 MB.',
      },
      {
        target: 'settings-tutorials',
        title: 'Volver a ver los tutoriales',
        body: 'Reinicia las guías: vuelven a aparecer al entrar a cada pantalla. Está al final de Perfil.',
      },
    ],
  },
  importacion: {
    screen: 'Importación por mail',
    steps: [
      {
        target: 'mail-card',
        title: 'Qué hace',
        body: 'Revisa tu casilla de Gmail cada 5 minutos y busca los avisos de Banco Santander: consumos con tarjeta y transferencias. Se conecta con una contraseña de aplicación de Gmail, no con tu clave normal.',
        example: 'Genera la clave en myaccount.google.com/apppasswords y pégala en el formulario.',
      },
      {
        target: 'mail-mode',
        title: 'Qué pasa con lo importado',
        body: 'Pendiente: queda para que lo revises antes de que cuente. Confirmado: entra directo al saldo.',
        example: 'Para empezar, deja Pendiente.',
      },
      {
        target: 'mail-sync',
        title: 'Revisar ahora',
        body: 'Pide una revisión en el momento, sin esperar los 5 minutos.',
        example: 'Acabas de pagar algo y quieres verlo ya.',
      },
    ],
  },
};
