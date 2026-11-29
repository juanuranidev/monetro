import { Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

export function App() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));

  function toggleTheme() {
    const next = !dark;
    document.documentElement.classList.toggle('dark', next);
    localStorage.setItem('theme', next ? 'dark' : 'light');
    setDark(next);
  }

  return (
    <main className="mx-auto flex max-w-3xl items-center justify-between p-4">
      <h1 className="text-2xl font-semibold">Monetro</h1>
      <Button
        variant="outline"
        size="icon"
        onClick={toggleTheme}
        aria-label={dark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
      >
        {dark ? <Sun /> : <Moon />}
      </Button>
    </main>
  );
}
