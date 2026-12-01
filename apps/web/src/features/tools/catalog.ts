import { PiggyBank } from 'lucide-react';

/** Herramientas disponibles. Cada una tiene su pantalla (ruta) y su subitem en la sidebar. */
export const TOOLS = [
  {
    to: '/herramientas/plazo-fijo',
    label: 'Plazo fijo con reinversión',
    description:
      'Cuánto te da un plazo fijo que se renueva en cada vencimiento, con interés simple a TNA, y cómo se compara con retirar el interés.',
    icon: PiggyBank,
  },
] as const;
