import { AVATAR_MAX_BYTES, type UpdateProfileInput, type UserProfile } from '@monetro/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus, Trash2 } from '@/components/icons';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiRequestError, api } from '@/lib/api';
import { sessionQuery } from '@/features/auth/session';

const PHOTO_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MB = 1024 * 1024;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

export function ProfileTab() {
  const queryClient = useQueryClient();
  const { data: session } = useQuery(sessionQuery);
  // Los campos sin tocar siguen el perfil; `undefined` = sin cambios.
  const [name, setName] = useState<string>();
  const [avatar, setAvatar] = useState<string | null>();
  const fileInput = useRef<HTMLInputElement>(null);

  const user: UserProfile | undefined = session?.user;
  const save = useMutation({
    mutationFn: (body: UpdateProfileInput) =>
      api<UserProfile>('/users/me', { method: 'PATCH', body }),
    onSuccess: (profile) => {
      queryClient.setQueryData(sessionQuery.queryKey, (s) => s && { ...s, user: profile });
      setName(undefined);
      setAvatar(undefined);
      toast.success('Perfil guardado');
    },
    onError: (e) =>
      toast.error(e instanceof ApiRequestError ? e.body.error.message : 'No se pudo guardar'),
  });

  if (!user) return null;

  const shownName = name ?? user.name;
  const shownAvatar = avatar === undefined ? user.avatar : avatar;
  const dirty = (name !== undefined && name.trim() !== user.name) || avatar !== undefined;
  const nameMissing = shownName.trim() === '';

  const pickPhoto = (file: File | undefined) => {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) {
      toast.error('La foto tiene que ser PNG, JPG o WebP.');
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      toast.error(
        `La foto pesa ${(file.size / MB).toFixed(1)} MB. El máximo es ${AVATAR_MAX_BYTES / MB} MB.`,
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setAvatar(reader.result as string);
    reader.readAsDataURL(file);
  };

  const submit = () => {
    const body: UpdateProfileInput = {};
    if (name !== undefined && name.trim() !== user.name) body.name = name.trim();
    if (avatar !== undefined) body.avatar = avatar;
    save.mutate(body);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Perfil</CardTitle>
        <CardDescription>Cómo te ven en Monetro.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-6">
        <div className="flex flex-wrap items-center gap-5">
          <Avatar className="size-20 rounded-lg">
            {shownAvatar && <AvatarImage src={shownAvatar} alt="" className="rounded-lg" />}
            <AvatarFallback className="rounded-lg bg-primary/15 text-lg text-primary">
              {initials(shownName) || '?'}
            </AvatarFallback>
          </Avatar>
          <div className="grid gap-2">
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                <ImagePlus /> Cambiar foto
              </Button>
              {shownAvatar && (
                <Button variant="ghost" size="sm" onClick={() => setAvatar(null)}>
                  <Trash2 /> Quitar
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">PNG, JPG o WebP de hasta 2 MB.</p>
            <input
              ref={fileInput}
              type="file"
              accept={PHOTO_TYPES.join(',')}
              className="hidden"
              onChange={(e) => {
                pickPhoto(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>
        </div>

        <div className="grid max-w-md gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="profile-name">Nombre</Label>
            <Input
              id="profile-name"
              value={shownName}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" value={user.email} disabled />
            <p className="text-xs text-muted-foreground">Por ahora el email no se puede cambiar.</p>
          </div>
        </div>

        <div className="flex gap-2 border-t pt-4">
          <Button onClick={submit} disabled={!dirty || nameMissing || save.isPending}>
            Guardar cambios
          </Button>
          {dirty && (
            <Button
              variant="ghost"
              onClick={() => {
                setName(undefined);
                setAvatar(undefined);
              }}
            >
              Descartar
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
