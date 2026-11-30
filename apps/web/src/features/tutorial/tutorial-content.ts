import type { TutorialKey } from '@monetro/shared';

export interface TutorialStep {
  title: string;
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
        title: 'Tu resumen del período',
        body: 'Arriba ves ingresos, gastos y neto del rango que elijas. Cada número se compara con el período anterior.',
        example: 'Si cobras $1.000.000 y gastas $350.000, el neto del mes es $650.000.',
      },
      {
        title: 'Elige período y moneda',
        body: 'Los filtros cambian todas las cards a la vez. Si eliges USD, todo se convierte con el dólar de Ámbito.',
        example: 'Elige "Este mes" y USD para ver el mes entero en dólares.',
      },
      {
        title: 'Los colores tienen un significado',
        body: 'El verde es dinero que entra. El rosa es dinero que sale o empeora. El ámbar es lo pendiente de revisar.',
        example:
          'Una comparación de gastos en rosa indica que gastaste más que en el período anterior.',
      },
      {
        title: 'Ordena tu dashboard',
        body: 'Pulsa Editar para mover, cambiar de tamaño, quitar o agregar cards. Guarda para aplicar los cambios.',
        example: 'Arrastra "Transacciones recientes" arriba de todo y guarda.',
      },
    ],
  },
  movimientos: {
    screen: 'Movimientos',
    steps: [
      {
        title: 'Un movimiento es un ingreso o un gasto',
        body: 'Cada plata que entra o sale queda registrada con su monto, fecha, cuenta y categoría.',
        example: 'Pagaste el súper: gasto de $25.000 en Supermercado.',
      },
      {
        title: 'Carga uno nuevo',
        body: 'Pulsa Nuevo movimiento. El monto siempre es positivo: el tipo (ingreso o gasto) indica la dirección.',
        example: 'Gasto de $4.500 en Transporte, desde la cuenta Banco, con fecha de hoy.',
      },
      {
        title: 'Revisa los pendientes',
        body: 'Los avisos que llegan por mail quedan en ámbar hasta que los revisas. Guardarlos desde el formulario los confirma.',
        example: 'Llegó un aviso de compra con tarjeta: ábrelo, revisa la categoría y guárdalo.',
      },
      {
        title: 'Busca lo que necesitas',
        body: 'Usa el buscador por descripción y los filtros de cuenta y período.',
        example: 'Escribe "Mercado" para ver todas las compras del súper.',
      },
    ],
  },
  cuentas: {
    screen: 'Cuentas',
    steps: [
      {
        title: 'Cuentas: dónde tienes tu plata',
        body: 'Una cuenta puede ser un banco, una billetera o efectivo. Cada una tiene una moneda fija y un saldo inicial.',
        example: 'Banco Santander en pesos, con saldo inicial de $200.000.',
      },
      {
        title: 'Así se calcula el saldo',
        body: 'Es el saldo inicial, más ingresos, menos gastos confirmados. Los consumos con tarjeta no mueven el saldo hasta que se paga el resumen.',
        example: '$200.000 + $1.000.000 de sueldo − $300.000 de gastos = $900.000.',
      },
      {
        title: 'Crea una cuenta',
        body: 'Pulsa Nueva cuenta. La moneda no se puede cambiar después, así que elígela con cuidado.',
        example: 'Crea "Efectivo" en ARS para lo que pagas en mano.',
      },
      {
        title: 'Agrega tus tarjetas',
        body: 'Cada tarjeta pertenece a una cuenta. Entra a la cuenta y pulsa Agregar tarjeta.',
        example: 'Visa terminada en 4242, colgada de Banco Santander.',
      },
    ],
  },
  tarjetas: {
    screen: 'Tarjeta',
    steps: [
      {
        title: 'Los consumos de la tarjeta',
        body: 'Aquí ves los gastos cargados a esta tarjeta y el total del período.',
        example: 'Compras del mes en la Visa 4242: $180.000.',
      },
      {
        title: 'Los consumos no mueven la cuenta todavía',
        body: 'El saldo de la cuenta cambia cuando se paga el resumen, no con cada compra.',
        example: 'Compras de $180.000 este mes: el saldo de la cuenta baja al pagar el resumen.',
      },
      {
        title: 'Carga un consumo',
        body: 'Pulsa Nuevo movimiento y elige la tarjeta en el formulario.',
        example: 'Compra de $12.000 en Restaurantes con la Visa 4242.',
      },
      {
        title: 'Vigila el límite',
        body: 'La card de consumo por tarjeta compara lo gastado con el límite que cargaste.',
        example: 'Límite de $500.000 con $180.000 usados: vas por el 36 %.',
      },
    ],
  },
  categorias: {
    screen: 'Categorías',
    steps: [
      {
        title: 'Las categorías agrupan tus movimientos',
        body: 'Sirven para saber en qué se va la plata. Cada persona arranca con categorías por defecto.',
        example: 'Supermercado, Transporte y Restaurantes.',
      },
      {
        title: 'Crea una categoría',
        body: 'Pulsa Nueva categoría, ponle un nombre y elige un emoji para reconocerla de un vistazo.',
        example: '🛒 Supermercado',
      },
      {
        title: 'Edita las que ya existen',
        body: 'Usa Editar para cambiar el nombre o el emoji. Los movimientos que la usan se actualizan solos.',
        example: 'Renombra "Comida" a "Restaurantes" y todos sus movimientos cambian de nombre.',
      },
      {
        title: 'Dónde se ven',
        body: 'El dashboard muestra gastos e ingresos por categoría, para ver en qué se concentra el mes.',
        example: 'Si Restaurantes encabeza el mes, aparece arriba en la card por categoría.',
      },
    ],
  },
  reglas: {
    screen: 'Reglas',
    steps: [
      {
        title: 'Una regla hace el trabajo por ti',
        body: 'Tiene condiciones (cuándo se cumple) y acciones (qué hace). Se aplica sola a los movimientos nuevos.',
        example: 'Si la descripción contiene "uber", asigna la categoría Transporte.',
      },
      {
        title: 'Arma las condiciones',
        body: 'Puedes combinarlas con "todas" o "alguna". Las comparaciones no distinguen mayúsculas ni tildes.',
        example: 'La condición "cafe" también coincide con "Café".',
      },
      {
        title: 'El orden importa',
        body: 'Las reglas se evalúan de arriba hacia abajo. Para cada acción gana la primera que coincide. Sube o baja prioridad con las flechas.',
        example: 'Si "Uber → Transporte" está arriba de "Uber → Viajes", gana Transporte.',
      },
      {
        title: 'Aplicar a existentes',
        body: 'Puedes aplicar una regla a movimientos que ya cargaste. Solo toca los confirmados y reemplaza la categoría que tengan.',
        example: 'Corrige de una sola vez los 30 viajes viejos de Uber.',
      },
    ],
  },
  configuracion: {
    screen: 'Configuración',
    steps: [
      {
        title: 'Tu perfil',
        body: 'Cambia tu nombre y tu foto. Así te ven en Monetro, también si la familia comparte la instalación.',
        example: 'Pon tu nombre completo y una foto de hasta 2 MB.',
      },
      {
        title: 'Importación por mail',
        body: 'En la pestaña Importación por mail conectas tu casilla y eliges cómo entran los movimientos que llegan.',
        example: 'Con "Pendiente" revisas cada aviso antes de que cuente.',
      },
      {
        title: 'Volver a ver los tutoriales',
        body: 'Al final de Perfil está la sección Tutoriales. Si la reinicias, las guías vuelven a aparecer al entrar a cada pantalla.',
      },
    ],
  },
  importacion: {
    screen: 'Importación por mail',
    steps: [
      {
        title: 'Qué hace',
        body: 'Monetro revisa tu casilla de Gmail cada 5 minutos y busca los avisos de Banco Santander: consumos con tarjeta y transferencias.',
        example: 'Un aviso de compra con tu tarjeta se convierte en un movimiento.',
      },
      {
        title: 'Conecta tu casilla',
        body: 'Usa una contraseña de aplicación de Gmail, no tu clave normal. Necesitas la verificación en dos pasos activa.',
        example: 'Genera la clave en myaccount.google.com/apppasswords y pégala en el formulario.',
      },
      {
        title: 'Elige qué pasa con lo importado',
        body: 'Pendiente: lo revisas antes de que cuente. Confirmado: entra directo al saldo.',
        example: 'Para empezar, deja Pendiente y revisa los primeros avisos.',
      },
      {
        title: 'Revisar ahora',
        body: 'La revisión automática corre cada 5 minutos. Si acabas de pagar algo y quieres verlo ya, pulsa Revisar ahora.',
      },
    ],
  },
};
