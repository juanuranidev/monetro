import type { TutorialKey } from '@monetro/shared';

export interface TutorialStep {
  /**
   * Elemento de la pantalla que señala el paso: `data-tutorial` del elemento. Sin elemento, el globo
   * queda arriba y centrado.
   */
  target?: string;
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

/**
 * Textos de los tutoriales. Una entrada por pantalla; las claves están en `@monetro/shared`.
 * Tono: voseo rioplatense, como el resto de la app. Cada paso apunta a un `data-tutorial` real de
 * la pantalla: si cambiás una pantalla, revisá su tutorial.
 */
export const TUTORIALS: Record<TutorialKey, TutorialContent> = {
  dashboard: {
    screen: 'Resumen',
    steps: [
      {
        target: 'dashboard-cards',
        title: 'Las cards son tu resumen',
        body: 'Cada card muestra un número o un gráfico: ingresos, gastos, neto, plazos fijos, gastos por categoría o cómo evoluciona tu saldo.',
        example: 'La card de gastos por categoría te dice en qué se va la plata del período.',
      },
      {
        target: 'dashboard-period',
        title: 'Filtros',
        body: 'El ícono de filtros abre un panel para elegir el período (un atajo, uno o varios meses del año, o fechas exactas) y la moneda. Cada número se compara con el tramo anterior y la flecha muestra si subió o bajó.',
        example: 'Con "Este mes" ves si gastaste más o menos que el mes pasado.',
      },
      {
        target: 'dashboard-edit',
        title: 'Editar el dashboard',
        body: 'El lápiz te deja mover, cambiar de tamaño, quitar o agregar cards. Restablecer vuelve al diseño inicial. Guardar cambios lo deja fijo y Cancelar descarta lo que moviste.',
        example: 'Arrastrá "Transacciones recientes" arriba de todo y tocá Guardar cambios.',
      },
    ],
  },
  movimientos: {
    screen: 'Movimientos',
    steps: [
      {
        target: 'tx-list',
        title: 'Tus movimientos',
        body: 'Cada fila es un ingreso o un gasto, con su monto, cuenta, categoría y fecha. En los ⋯ de una fila, Ver detalles muestra las reglas que se aplicaron y el mail de origen si vino por correo.',
        example: 'Pagaste el súper: gasto de $25.000 en Supermercado.',
      },
      {
        target: 'tx-new',
        title: 'Nuevo movimiento',
        body: 'Cargá un gasto o un ingreso a mano. El monto siempre es positivo: el tipo indica si el dinero entra o sale. Si ponés el CBU de otra de tus cuentas en la misma moneda, queda como transferencia y no suma en estadísticas.',
        example: 'Gasto de $4.500 en Transporte, desde la cuenta Banco.',
      },
      {
        target: 'tx-filters',
        title: 'Buscar y filtrar',
        body: 'Tocá + para sumar filtros (tipo, cuenta, categoría, estadísticas) y sacalos con la cruz. También podés buscar por descripción. El mes se elige arriba.',
        example: 'Escribí "Mercado" y con + elegí la cuenta Banco para ver solo esas compras.',
      },
      {
        target: 'tx-filters',
        title: 'Pendientes',
        body: 'Los pendientes son avisos del banco que llegaron por mail y esperan tu revisión. Tocá Pendientes para verlos. En los ⋯ de la fila elegí Editar: el botón dice Confirmar.',
        example: 'Un aviso de compra con tarjeta: abrilo, revisá la categoría y tocá Confirmar.',
      },
    ],
  },
  cuentas: {
    screen: 'Cuentas',
    steps: [
      {
        target: 'accounts-list',
        title: 'Tus cuentas y saldos',
        body: 'Cada cuenta muestra su saldo actual. Las tarjetas aparecen dentro de la cuenta a la que pertenecen, y tocá una cuenta para ver sus movimientos.',
        example: 'Banco Santander con $900.000 y, adentro, la Visa 4242.',
      },
      {
        target: 'accounts-totals',
        title: 'Totales',
        body: 'Arriba se suman tus cuentas en pesos (las que están en dólares se convierten con la cotización del día) y ese total también se muestra en dólares. Las cuentas excluidas de estadísticas no suman.',
        example:
          'Con una cuenta en dólares de US$500 y el dólar a $1.000, el total en pesos suma $500.000.',
      },
      {
        target: 'accounts-new',
        title: 'Nueva cuenta',
        body: 'Creá una cuenta por banco, billetera o caja de efectivo. Podés ponerle alias y CBU: una transferencia desde otra de tus cuentas a ese CBU no suma en estadísticas. También podés agregar un plazo fijo en el mismo paso.',
        example: 'Banco Santander con alias "La del salario" y saldo inicial de $900.000.',
      },
    ],
  },
  cuenta: {
    screen: 'Cuenta',
    steps: [
      {
        target: 'account-balance',
        title: 'Saldo disponible',
        body: 'Es lo que tiene esta cuenta hoy para usar: saldo inicial, más ingresos, menos gastos confirmados sin tarjeta. Debajo ves los plazos fijos vigentes del banco, como referencia: ya están en el total general. A la derecha, el patrimonio mes a mes de todas tus cuentas.',
        example: 'Un gasto pendiente de revisar no mueve el saldo hasta que lo confirmes.',
      },
      {
        target: 'account-tabs',
        title: 'Movimientos y tarjetas',
        body: 'Movimientos son los gastos e ingresos que mueven el saldo de esta cuenta. Tarjetas muestra las que se pagan desde acá: cada una lleva a sus consumos.',
        example: 'Tu Visa 4242 aparece en la pestaña Tarjetas, no en Movimientos.',
      },
      {
        target: 'account-new',
        title: 'Movimiento',
        body: 'Cargá un gasto o un ingreso que ya sale de esta cuenta, sin tener que elegirla.',
        example: 'Expensas de $85.000 pagadas desde esta cuenta.',
      },
      {
        target: 'account-level',
        title: 'Opciones de la cuenta',
        body: 'Acá están Nivelar, editar y borrar la cuenta. Si el saldo de Monetro no coincide con el del banco, Nivelar carga la diferencia: suma al saldo, pero no cuenta en estadísticas.',
        example: 'El banco muestra $412.300 y Monetro $410.000: se carga una diferencia de $2.300.',
      },
    ],
  },
  tarjetas: {
    screen: 'Tarjeta',
    steps: [
      {
        target: 'card-summary',
        title: 'Datos de la tarjeta',
        body: 'Aquí ves la marca, el nivel y los últimos cuatro números de la tarjeta. Abajo están sus consumos del mes.',
        example: 'Visa · terminada en 4242.',
      },
      {
        target: 'card-statement',
        title: 'Cargar resumen',
        body: 'Subí el Excel del resumen que te da el banco. Monetro compara cada consumo, te muestra qué agrega, corrige o no está en el resumen, y no escribe nada hasta que confirmes.',
        example: 'Un consumo que el banco cobró y no cargaste aparece como Agregar.',
      },
      {
        target: 'card-new',
        title: 'Cargar un consumo',
        body: 'Agregá una compra hecha con esta tarjeta. Se suma a los consumos del mes, pero no mueve el saldo de la cuenta hasta que se paga el resumen.',
        example: 'Compra de $12.000 en Restaurantes.',
      },
    ],
  },
  'plazos-fijos': {
    screen: 'Plazos fijos',
    steps: [
      {
        target: 'fixed-totals',
        title: 'Valor a hoy',
        body: 'Cuánto valen hoy tus plazos fijos vigentes y vencidos sin cobrar, por moneda. Debajo van el capital colocado y el interés ganado.',
        example: '$1.000.000 colocados que hoy valen $1.082.000.',
      },
      {
        target: 'fixed-tabs',
        title: 'Activos y cobrados',
        body: 'Activos son los vigentes y los vencidos sin cobrar. Cobrados es el historial. La lista va por banco y, dentro de cada banco, por vencimiento.',
        example: 'Santander: el plazo que vence en marzo aparece antes que el de mayo.',
      },
      {
        target: 'fixed-new',
        title: 'Nuevo plazo fijo',
        body: 'Cargalo a mano o importá la tenencia que descargás del banco. Sale de una cuenta con banco y se descuenta de su saldo como una salida que no cuenta en estadísticas.',
        example: '$500.000 al 37% TNA desde la cuenta Santander, con vencimiento en 30 días.',
      },
      {
        target: 'fixed-list',
        title: 'Cobrar ganancias',
        body: 'En los ⋯ de un plazo elegí Cobrar ganancias. Entra a la cuenta el capital más la ganancia: la ganancia sí cuenta en estadísticas.',
        example: 'Venció un plazo de $500.000 con $18.000 de interés: entran $518.000.',
      },
    ],
  },
  'gastos-recurrentes': {
    screen: 'Gastos recurrentes',
    steps: [
      {
        target: 'recurring-totals',
        title: 'Lo que toca pagar',
        body: 'Cuánto toca pagar en el mes, por moneda. Lo vencido sin pagar aparece en rosa, con su monto.',
        example: 'A pagar $240.000 · 1 vencido por $45.000.',
      },
      {
        target: 'recurring-period',
        title: 'Mes',
        body: 'Cambiá el mes para ver lo que toca en otro período.',
        example: 'Mirá el mes que viene para planear los pagos.',
      },
      {
        target: 'recurring-list',
        title: 'Pagar',
        body: 'Pagar registra el movimiento con el monto previsto y el gasto queda como pagado. En los ⋯ podés pagar con otro monto o fecha, o vincular un movimiento que ya cargaste.',
        example: 'Expensas de $85.000 que ya pagaste desde Banco: vinculalas y no se duplican.',
      },
      {
        target: 'recurring-new',
        title: 'Nuevo gasto recurrente',
        body: 'Cargá lo que pagás todos los meses: monto, día de vencimiento y cuenta por defecto. Con Agregar suscripción elegís un servicio conocido y solo cargás el monto.',
        example: 'Alquiler de $350.000 que vence el día 5.',
      },
    ],
  },
  categorias: {
    screen: 'Categorías',
    steps: [
      {
        target: 'categories-list',
        title: 'Tus categorías',
        body: 'Sirven para agrupar movimientos y ver en qué se va la plata. Cada una tiene un ícono para reconocerla de un vistazo.',
        example: '🛒 Supermercado y 🚌 Transporte.',
      },
      {
        target: 'categories-new',
        title: 'Nueva categoría',
        body: 'Creá una categoría con su nombre y su ícono. Después la elegís al cargar cada movimiento.',
        example: '🍕 Delivery.',
      },
      {
        target: 'categories-list',
        title: 'Editar',
        body: 'En los ⋯ de una categoría elegí Editar para cambiar su nombre o su ícono. Los movimientos que la usan se actualizan solos.',
        example: 'Renombrá "Comida" a "Restaurantes".',
      },
    ],
  },
  reglas: {
    screen: 'Reglas',
    steps: [
      {
        target: 'rules-list',
        title: 'Tus reglas',
        body: 'Cada regla tiene condiciones (cuándo se cumple) y acciones (qué hace). Se aplica sola a los movimientos nuevos y a lo que llega por mail. Lo que cargás a mano solo completa lo que dejaste vacío.',
        example: 'Si la descripción contiene "uber", asigna la categoría Transporte.',
      },
      {
        target: 'rules-list',
        title: 'El orden importa',
        body: 'Se evalúan de arriba hacia abajo y, para cada acción, gana la primera que coincide. Tocá Ordenar prioridad para arrastrar las reglas en el orden que quieras.',
        example: '"Uber → Transporte" arriba gana sobre "Uber → Viajes".',
      },
      {
        target: 'rules-new',
        title: 'Nueva regla',
        body: 'Creá una regla con sus condiciones y acciones. Si ya tenés movimientos cargados, en los ⋯ de la regla elegí Aplicar a movimientos existentes: cambia la categoría y la descripción aunque ya las tuvieran.',
        example: 'Corregí de una vez los 30 viajes viejos de Uber.',
      },
    ],
  },
  herramientas: {
    screen: 'Herramientas',
    steps: [
      {
        target: 'tools-list',
        title: 'Cálculos sueltos',
        body: 'Cada herramienta tiene su pantalla. No guardan nada: cambiás los datos y se recalcula.',
        example:
          'Calculadora de interés compuesto: cuánto crece un capital reinvirtiendo los intereses.',
      },
    ],
  },
  'interes-compuesto': {
    screen: 'Interés compuesto',
    steps: [
      {
        target: 'compound-form',
        title: 'Datos de la simulación',
        body: 'Ingresá el capital, la TNA, la fecha de inicio, cuántas veces por año se capitaliza y el plazo en meses. También podés partir de un plazo fijo que ya cargaste.',
        example: 'Capital de $1.000.000 a 37% TNA, capitalizado mensualmente durante 12 meses.',
      },
      {
        target: 'compound-results',
        title: 'Resultados',
        body: 'Los números y gráficos se actualizan al instante. Ahí ves cuánto crece reinvirtiendo y cuánto daría si retirás el interés en cada período.',
        example: 'La diferencia entre reinvertir y retirar es lo que ganás por capitalizar.',
      },
    ],
  },
  'proyeccion-de-caja': {
    screen: 'Proyección de caja',
    steps: [
      {
        target: 'cash-assumptions',
        title: 'Tus datos',
        body: 'Elegí cuántos meses mirar, tu sueldo (por defecto, el promedio de tus cobros del año), los ingresos extra (aguinaldo, bono) y qué gastos fijos querés contar. Se guardan en este navegador.',
        example: 'Sugerir aguinaldo agrega medio sueldo en junio y diciembre.',
      },
      {
        target: 'cash-results',
        title: 'Cuánta plata vas a tener',
        body: 'El gráfico muestra tu plata día a día y la tabla, mes a mes. Tocá un mes para ver de dónde sale cada monto.',
        example: 'Si aparece un aviso en rojo, ese día te quedás sin plata disponible.',
      },
    ],
  },
  configuracion: {
    screen: 'Configuración',
    steps: [
      {
        target: 'settings-tabs',
        title: 'Perfil, preferencias e integraciones',
        body: 'Perfil tiene tu nombre y tu foto. Preferencias tiene cómo se muestran los montos y el botón para volver a ver los tutoriales. Integraciones tiene un bloque por banco o aplicación que carga movimientos: Mercado Pago se conecta con su aplicación y Banco Santander con tu Gmail.',
        example: 'Cambiá tu nombre o subí una foto de hasta 2 MB.',
      },
    ],
  },
  santander: {
    screen: 'Banco Santander',
    steps: [
      {
        target: 'mail-card',
        title: 'Qué hace',
        body: 'Revisa tu casilla de Gmail cada 5 minutos y busca los avisos de Banco Santander: consumos con tarjeta, anulaciones y transferencias enviadas. Se conecta con una contraseña de aplicación de Gmail, no con tu clave normal.',
        example: 'Generá la clave en myaccount.google.com/apppasswords y pegala en el formulario.',
      },
      {
        target: 'mail-mode',
        title: 'Qué pasa con lo importado',
        body: 'Dejarlos pendientes de revisar: no cuentan en los totales hasta que los confirmes. Crearlos confirmados: entran directo al saldo y a las estadísticas.',
        example: 'Para empezar, dejalos pendientes de revisar.',
      },
      {
        target: 'mail-sync',
        title: 'Revisar ahora',
        body: 'Pide una revisión en el momento, sin esperar los 5 minutos. El botón aparece en cada casilla que conectes.',
        example: 'Acabás de pagar algo y querés verlo ya.',
      },
      {
        target: 'santander-history',
        title: 'Historial de mails',
        body: 'Cada aviso procesado queda acá con su estado y el motivo. Los que fallaron o quedaron sin tarjeta o cuenta se pueden reprocesar, asignar o descartar.',
        example: 'Un aviso pendiente de asignar lo elegís a qué tarjeta o cuenta pertenece.',
      },
    ],
  },
};

/** Primer paso de cada tutorial: qué es la pantalla. No señala ningún elemento. */
export const TUTORIAL_INTROS: Record<TutorialKey, string> = {
  dashboard:
    'Acá ves cómo venís con la plata: ingresos, gastos, neto y cómo evoluciona tu saldo. Las cards se pueden mover y cambiar de tamaño.',
  movimientos:
    'Todos tus ingresos y gastos, de todas las cuentas. Desde acá cargás movimientos a mano y revisás los que llegaron por mail.',
  cuentas:
    'Tus cuentas, billeteras y tarjetas, con el saldo de cada una. Cada movimiento pertenece a una cuenta.',
  cuenta: 'El detalle de una cuenta: su saldo, sus movimientos, sus tarjetas y sus plazos fijos.',
  tarjetas:
    'El detalle de una tarjeta de crédito: los consumos del resumen, su límite y lo que hay que pagar.',
  'plazos-fijos':
    'Tus plazos fijos vigentes y cobrados: capital, tasa, fechas y ganancia de cada uno.',
  'gastos-recurrentes':
    'Los gastos que se repiten cada mes o cada cierto tiempo. Cuando los pagás, Monetro crea el movimiento.',
  categorias:
    'Las categorías ordenan tus gastos e ingresos. Podés crear las tuyas y editar las que ya tenés.',
  reglas:
    'Las reglas completan categorías, descripciones o exclusiones solas. Se aplican en el orden que les des.',
  herramientas: 'Cálculos que no guardan nada: simulá una inversión sin tocar tus datos.',
  'interes-compuesto':
    'Simulá cuánto crece un capital con interés compuesto. Cambiá los datos y el resultado se recalcula al momento.',
  'proyeccion-de-caja':
    'Mirá cuánta plata vas a tener en los próximos meses con tu sueldo y tus gastos fijos.',
  configuracion:
    'Tu perfil, tus preferencias y tus integraciones bancarias. Cada cambio se guarda al confirmarlo.',
  santander:
    'Conectá tu casilla de Gmail para que Monetro cargue solos los avisos de Banco Santander.',
};
