import { TrendingUp } from 'lucide-react';

/** Herramientas disponibles. Cada una tiene su pantalla (ruta) y su subitem en la sidebar. */
export const TOOLS = [
  {
    to: '/herramientas/interes-compuesto',
    label: 'Calculadora de interés compuesto',
    description:
      'Cuánto crece un capital reinvirtiendo el interés: elegí cuántas veces por año se capitaliza (mensual, trimestral, diaria) y compará contra retirar el interés.',
    icon: TrendingUp,
  },
] as const;
