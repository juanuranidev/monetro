-- Agrega las categorías por defecto nuevas (Expensas, Cine) a los usuarios que ya existían.
-- Si el usuario ya tiene una con ese nombre (sin importar mayúsculas, no borrada), no se toca.
INSERT INTO "categories" ("id", "user_id", "name", "emoji", "icon")
SELECT gen_random_uuid(), u."id", d."name", d."emoji", d."icon"
FROM "users" u
CROSS JOIN (VALUES
  ('Expensas', '🏢', 'home'),
  ('Cine', '🎬', 'movie')
) AS d("name", "emoji", "icon")
WHERE u."deleted_at" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "categories" c
    WHERE c."user_id" = u."id"
      AND lower(c."name") = lower(d."name")
      AND c."deleted_at" IS NULL
  );
