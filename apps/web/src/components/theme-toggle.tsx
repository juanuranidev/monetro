import { Moon, Sun } from '@/components/icons';
import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';

const listeners = new Set<() => void>();

export function setTheme(theme: 'light' | 'dark') {
  document.documentElement.classList.toggle('dark', theme === 'dark');
  localStorage.setItem('theme', theme);
  listeners.forEach((l) => l());
}

/** Tema actual, compartido entre el botón, el menú de usuario y el buscador. */
export function useTheme() {
  const dark = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => document.documentElement.classList.contains('dark'),
  );
  return { dark, toggle: () => setTheme(dark ? 'light' : 'dark') };
}

export function ThemeToggle() {
  const { dark, toggle } = useTheme();
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggle}
      aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
    >
      {dark ? <Sun /> : <Moon />}
    </Button>
  );
}
