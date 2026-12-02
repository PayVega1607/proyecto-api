# Catálogo de Música: API

API REST con Node.js, Express y MySQL. Tiene registro, inicio de sesión con JWT, roles (`usuario` y `admin`), el CRUD de álbumes, portadas subidas desde archivo y la lista de canciones de cada álbum.

## Estructura

```
proyecto-api/
├── .env.example
├── .gitignore
├── package.json
├── server.js
├── db.js
├── database.sql
├── Catalogo-Musica.postman_collection.json
├── uploads/              ← se crea sola al subir la primera portada
├── middlewares/
│   └── auth.js
└── routes/
    ├── auth.js
    └── albumes.js
```

- `server.js`: CORS, rutas, carpeta pública `/uploads` y comando para crear el admin.
- `db.js`: conexión a MySQL con los datos de `.env`.
- `middlewares/auth.js`: `verificarToken` (401) y `soloAdmin` (403).
- `routes/auth.js`: `/auth/register`, `/auth/login` y `/auth/verify`.
- `routes/albumes.js`: las seis operaciones de álbumes, la subida de la portada y agregar, editar y eliminar canciones.

## 1. Crear la base de datos

En MySQL Workbench abre `database.sql` (File → Open SQL Script) y ejecútalo completo con el rayo ⚡.

El script crea la base `catalogo_musica` con tres tablas:

- `usuarios`
- `albumes`, con la columna `portada`, que guarda la ruta de la imagen como texto
- `canciones`, con número, título y featuring, relacionada con `albumes`

También inserta diez álbumes reales y las canciones de Colores (10), Mañana Será Bonito (17) y Un Verano Sin Ti (23). Puedes ejecutarlo varias veces: no falla ni duplica datos.

**Si ya habías creado la tabla `albumes` antes de las portadas:** ejecuta esta línea una sola vez y después corre `database.sql` completo. Tus álbumes y usuarios se conservan.

```sql
ALTER TABLE catalogo_musica.albumes ADD COLUMN portada VARCHAR(255) NULL;
```

**Para usar tu base anterior `tienda` y conservar los usuarios y el admin que ya tienes:**

1. En `database.sql`, cambia las dos primeras líneas por `USE tienda;`.
2. Ejecútalo. La tabla `usuarios` existente no se modifica: solo se crean `albumes` y `canciones`. La tabla `productos` queda igual.
3. En `.env`, pon `DB_NAME=tienda`.

## 2. Configurar `.env`

Desde Git Bash, en la carpeta del proyecto:

```bash
cp .env.example .env
```

Abre `.env` y cambia los valores:

| Variable | Qué poner |
|---|---|
| `DB_PASSWORD` | La clave de MySQL que usas en Workbench |
| `DB_NAME` | `catalogo_musica` (o `tienda`, si reutilizas la anterior) |
| `JWT_SECRET` | Una frase larga y secreta |
| `JWT_EXPIRES_IN` | Duración del token, por ejemplo `1h` |
| `FRONTEND_URL` | Dirección de la página, separada por comas si son varias |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Datos del primer administrador |

`.env` está en `.gitignore` y no se sube a GitHub.

## 3. Instalar, crear el admin e iniciar (Git Bash)

```bash
npm install
npm run crear-admin
npm start
```

`npm install` instala también `multer`, que se usa para subir las portadas.

Debe aparecer `API corriendo en http://localhost:3002`.

`npm run crear-admin` usa `ADMIN_EMAIL` y `ADMIN_PASSWORD`. Si lo ejecutas otra vez, no crea un segundo admin. Tampoco le cambia el rol a un correo que ya esté registrado como usuario normal. Quien se registra desde la página siempre queda como `usuario`, aunque envíe otro rol.

## 4. Endpoints

Base: `http://localhost:3002`

| Método | Ruta | Quién | Éxito |
|---|---|---|---|
| POST | `/auth/register` | Público | 201 |
| POST | `/auth/login` | Público | 200 + `token` |
| GET | `/auth/verify` | Con token | 200 `{ id, rol }` |
| GET | `/albumes` | Con token | 200 (acepta `?artista=texto`) |
| GET | `/albumes/:id` | Con token | 200 (incluye `canciones`) |
| POST | `/albumes` | Admin | 201 |
| PUT | `/albumes/:id` | Admin | 200 |
| PATCH | `/albumes/:id` | Admin | 200 |
| DELETE | `/albumes/:id` | Admin | 204 sin cuerpo |
| PUT | `/albumes/:id/portada` | Admin | 200 (form-data, campo `portada`) |
| GET | `/uploads/<archivo>` | Público | La imagen de la portada |

Las rutas protegidas necesitan el encabezado `Authorization: Bearer <token>`.

**Portadas:**
- Se suben con `multer` en formato `form-data`, en un campo llamado `portada`.
- Acepta JPG, PNG o WEBP de máximo 2 MB.
- La imagen se guarda en la carpeta `uploads/`, y en MySQL solo queda la ruta como texto, por ejemplo `uploads/album-3-1733068800000.jpg`.
- Si subes otra portada, la anterior se borra. Al eliminar el álbum también se borra su imagen, y sus canciones se eliminan solas gracias a `ON DELETE CASCADE`.
- `uploads/` está en `.gitignore`: las imágenes no se suben a GitHub.

**Canciones:** `GET /albumes/:id` devuelve el álbum con su lista:

```json
{
  "id": 3, "titulo": "Un Verano Sin Ti", "artista": "Bad Bunny", "genero": "Reguetón", "anio": 2022,
  "portada": "uploads/album-3-1733068800000.jpg",
  "canciones": [
    { "id": 28, "numero": 1, "titulo": "Moscow Mule", "featuring": null },
    { "id": 30, "numero": 3, "titulo": "Me Porto Bonito", "featuring": "Chencho Corleone" }
  ]
}
```

El admin puede gestionar las canciones de cada álbum:

| Método | Ruta | Quién | Éxito |
|---|---|---|---|
| POST | `/albumes/:id/canciones` | Admin | 201 |
| PUT | `/albumes/:id/canciones/:cancionId` | Admin | 200 |
| DELETE | `/albumes/:id/canciones/:cancionId` | Admin | 204 sin cuerpo |

Cuerpo de una canción:

```json
{ "numero": 3, "titulo": "Me Porto Bonito", "featuring": "Chencho Corleone" }
```

- `numero`: entero entre 1 y 999.
- `titulo`: obligatorio.
- `featuring`: opcional. Si llega vacío o `null`, la canción queda sin feat.
- Los errores llegan juntos en `errores` (`numero`, `titulo`, `featuring`).
- Si la canción no pertenece a ese álbum, la respuesta es `404`.

**Cuerpo de un álbum:**

```json
{ "titulo": "Colores", "artista": "J Balvin", "genero": "Reguetón", "anio": 2020 }
```

- **PUT** exige los cuatro campos.
- **PATCH** recibe solo los campos que cambian, por ejemplo `{ "genero": "Urbano" }`. Conserva los demás y rechaza el cuerpo vacío.
- `anio` debe ser un número entero entre 1900 y el año actual.

**Códigos de error:**
- `400`: datos inválidos, con todos los errores juntos:
  ```json
  { "errores": { "titulo": "Escribe el título del álbum.", "anio": "El año debe ser un número entero." } }
  ```
- `401`: correo o contraseña incorrectos, o token ausente, inválido o vencido.
- `403`: el usuario no es administrador.
- `404`: el álbum no existe.

## 5. Postman

1. **Import** → `Catalogo-Musica.postman_collection.json`.
2. En la pestaña **Variables** de la colección revisa `adminEmail` y `adminPassword`. Deben coincidir con tu `.env`.
3. Ejecuta las carpetas en orden, o usa **Run collection**.

El login guarda el token en la variable `token`, y todas las peticiones lo envían. «Crear álbum» guarda el `albumId` que usan las siguientes peticiones, y «Agregar canción» guarda el `cancionId` para editarla y eliminarla.

En «Subir portada» ve a **Body → form-data**. En la fila `portada`, haz clic en **Select Files** y elige una imagen de tu PC antes de enviarla.

## 6. Subir a GitHub

```bash
git init
git add .
git commit -m "API del catálogo de música"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/proyecto-api.git
git push -u origin main
```
