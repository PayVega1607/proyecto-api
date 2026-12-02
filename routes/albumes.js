import express from "express";
import fs from "fs";
import path from "path";
import multer from "multer";
import { db } from "../db.js";
import { verificarToken, soloAdmin } from "../middlewares/auth.js";

const router = express.Router();
const CAMPOS = ["titulo", "artista", "genero", "anio"];
const TIPOS_IMAGEN = ["image/jpeg", "image/png", "image/webp"];

const subirPortada = multer({
    storage: multer.diskStorage({
        destination: "uploads/",
        filename: (req, archivo, cb) => {
            const extension = path.extname(archivo.originalname).toLowerCase();
            cb(null, `album-${req.params.id}-${Date.now()}${extension}`);
        },
    }),
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (req, archivo, cb) => cb(null, TIPOS_IMAGEN.includes(archivo.mimetype)),
}).single("portada");

const recibirPortada = (req, res) => {
    return new Promise((resolve) => subirPortada(req, res, resolve));
};

const borrarArchivo = (ruta) => {
    if (ruta) {
        fs.unlink(ruta, () => {});
    }
};

const validarTexto = (valor, maximo, mensajeVacio) => {
    if (typeof valor !== "string" || valor.trim() === "") {
        return mensajeVacio;
    }
    if (valor.trim().length > maximo) {
        return `Escribe máximo ${maximo} caracteres.`;
    }
    return null;
};

const validarAlbum = (album) => {
    const errores = {};
    const anioActual = new Date().getFullYear();

    const errorTitulo = validarTexto(album.titulo, 150, "Escribe el título del álbum.");
    const errorArtista = validarTexto(album.artista, 100, "Escribe el nombre del artista.");
    const errorGenero = validarTexto(album.genero, 50, "Escribe el género musical.");

    if (errorTitulo) errores.titulo = errorTitulo;
    if (errorArtista) errores.artista = errorArtista;
    if (errorGenero) errores.genero = errorGenero;

    if (!Number.isInteger(album.anio)) {
        errores.anio = "El año debe ser un número entero.";
    } else if (album.anio < 1900 || album.anio > anioActual) {
        errores.anio = `El año debe estar entre 1900 y ${anioActual}.`;
    }

    return errores;
};

const validarCancion = (cancion) => {
    const errores = {};

    if (!Number.isInteger(cancion.numero) || cancion.numero < 1 || cancion.numero > 999) {
        errores.numero = "El número debe ser un entero entre 1 y 999.";
    }

    const errorTitulo = validarTexto(cancion.titulo, 150, "Escribe el nombre de la canción.");
    if (errorTitulo) errores.titulo = errorTitulo;

    if (cancion.featuring !== undefined && cancion.featuring !== null) {
        if (typeof cancion.featuring !== "string") {
            errores.featuring = "El featuring debe ser texto.";
        } else if (cancion.featuring.trim().length > 150) {
            errores.featuring = "Escribe máximo 150 caracteres.";
        }
    }

    return errores;
};

const limpiarCancion = (cancion) => ({
    numero: cancion.numero,
    titulo: cancion.titulo.trim(),
    featuring: typeof cancion.featuring === "string" && cancion.featuring.trim() !== ""
        ? cancion.featuring.trim()
        : null,
});

const buscarCancion = async (albumId, cancionId) => {
    if (!/^\d+$/.test(cancionId)) {
        return null;
    }
    const [filas] = await db.query(
        "SELECT id, numero, titulo, featuring FROM canciones WHERE id = ? AND album_id = ?",
        [cancionId, albumId]
    );
    return filas[0] || null;
};

const limpiar = (album) => ({
    titulo: album.titulo.trim(),
    artista: album.artista.trim(),
    genero: album.genero.trim(),
    anio: album.anio,
});

const buscarAlbum = async (id) => {
    if (!/^\d+$/.test(id)) {
        return null;
    }
    const [filas] = await db.query("SELECT * FROM albumes WHERE id = ?", [id]);
    return filas[0] || null;
};

const actualizarAlbum = async (id, album) => {
    await db.query(
        "UPDATE albumes SET titulo = ?, artista = ?, genero = ?, anio = ? WHERE id = ?",
        [album.titulo, album.artista, album.genero, album.anio, id]
    );
    return buscarAlbum(id);
};

router.use(verificarToken);

router.get("/", async (req, res) => {
    const artista = typeof req.query.artista === "string" ? req.query.artista.trim() : "";
    const [filas] = await db.query(
        "SELECT * FROM albumes WHERE artista LIKE ? ORDER BY anio DESC",
        [`%${artista}%`]
    );
    res.status(200).json(filas);
});

router.get("/:id", async (req, res) => {
    const album = await buscarAlbum(req.params.id);
    if (!album) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    const [canciones] = await db.query(
        "SELECT id, numero, titulo, featuring FROM canciones WHERE album_id = ? ORDER BY numero",
        [album.id]
    );

    res.status(200).json({ ...album, canciones });
});

router.post("/", soloAdmin, async (req, res) => {
    const { titulo, artista, genero, anio } = req.body || {};
    const album = { titulo, artista, genero, anio };

    const errores = validarAlbum(album);
    if (Object.keys(errores).length > 0) {
        return res.status(400).json({ errores });
    }

    const nuevo = limpiar(album);
    const [resultado] = await db.query(
        "INSERT INTO albumes (titulo, artista, genero, anio) VALUES (?, ?, ?, ?)",
        [nuevo.titulo, nuevo.artista, nuevo.genero, nuevo.anio]
    );

    res.status(201).json({ id: resultado.insertId, ...nuevo, portada: null });
});

router.put("/:id", soloAdmin, async (req, res) => {
    const existente = await buscarAlbum(req.params.id);
    if (!existente) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    const { titulo, artista, genero, anio } = req.body || {};
    const album = { titulo, artista, genero, anio };

    const errores = validarAlbum(album);
    if (Object.keys(errores).length > 0) {
        return res.status(400).json({ errores });
    }

    const actualizado = await actualizarAlbum(req.params.id, limpiar(album));
    res.status(200).json(actualizado);
});

router.patch("/:id", soloAdmin, async (req, res) => {
    const existente = await buscarAlbum(req.params.id);
    if (!existente) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    const cuerpo = req.body || {};
    const enviados = CAMPOS.filter((campo) => cuerpo[campo] !== undefined);
    if (enviados.length === 0) {
        return res.status(400).json({
            errores: { general: "Envía al menos un campo: titulo, artista, genero o anio." },
        });
    }

    const album = { ...existente };
    enviados.forEach((campo) => (album[campo] = cuerpo[campo]));

    const todosLosErrores = validarAlbum(album);
    const errores = {};
    enviados.forEach((campo) => {
        if (todosLosErrores[campo]) errores[campo] = todosLosErrores[campo];
    });
    if (Object.keys(errores).length > 0) {
        return res.status(400).json({ errores });
    }

    const actualizado = await actualizarAlbum(req.params.id, limpiar(album));
    res.status(200).json(actualizado);
});

router.post("/:id/canciones", soloAdmin, async (req, res) => {
    const album = await buscarAlbum(req.params.id);
    if (!album) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    const { numero, titulo, featuring } = req.body || {};
    const cancion = { numero, titulo, featuring };

    const errores = validarCancion(cancion);
    if (Object.keys(errores).length > 0) {
        return res.status(400).json({ errores });
    }

    const nueva = limpiarCancion(cancion);
    const [resultado] = await db.query(
        "INSERT INTO canciones (album_id, numero, titulo, featuring) VALUES (?, ?, ?, ?)",
        [album.id, nueva.numero, nueva.titulo, nueva.featuring]
    );

    res.status(201).json({ id: resultado.insertId, ...nueva });
});

router.put("/:id/canciones/:cancionId", soloAdmin, async (req, res) => {
    const album = await buscarAlbum(req.params.id);
    if (!album) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    const existente = await buscarCancion(album.id, req.params.cancionId);
    if (!existente) {
        return res.status(404).json({ error: "Canción no encontrada en este álbum" });
    }

    const { numero, titulo, featuring } = req.body || {};
    const cancion = { numero, titulo, featuring };

    const errores = validarCancion(cancion);
    if (Object.keys(errores).length > 0) {
        return res.status(400).json({ errores });
    }

    const actualizada = limpiarCancion(cancion);
    await db.query(
        "UPDATE canciones SET numero = ?, titulo = ?, featuring = ? WHERE id = ?",
        [actualizada.numero, actualizada.titulo, actualizada.featuring, existente.id]
    );

    res.status(200).json({ id: existente.id, ...actualizada });
});

router.delete("/:id/canciones/:cancionId", soloAdmin, async (req, res) => {
    const album = await buscarAlbum(req.params.id);
    if (!album) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    const existente = await buscarCancion(album.id, req.params.cancionId);
    if (!existente) {
        return res.status(404).json({ error: "Canción no encontrada en este álbum" });
    }

    await db.query("DELETE FROM canciones WHERE id = ?", [existente.id]);
    res.status(204).end();
});

router.put("/:id/portada", soloAdmin, async (req, res) => {
    const existente = await buscarAlbum(req.params.id);
    if (!existente) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    const error = await recibirPortada(req, res);
    if (error) {
        const mensaje = error.code === "LIMIT_FILE_SIZE"
            ? "La imagen debe pesar máximo 2 MB."
            : "No se pudo subir la imagen.";
        return res.status(400).json({ errores: { portada: mensaje } });
    }
    if (!req.file) {
        return res.status(400).json({ errores: { portada: "Elige una imagen JPG, PNG o WEBP." } });
    }

    const ruta = `uploads/${req.file.filename}`;
    await db.query("UPDATE albumes SET portada = ? WHERE id = ?", [ruta, existente.id]);
    borrarArchivo(existente.portada);

    res.status(200).json({ ...existente, portada: ruta });
});

router.delete("/:id", soloAdmin, async (req, res) => {
    const existente = await buscarAlbum(req.params.id);
    if (!existente) {
        return res.status(404).json({ error: "Álbum no encontrado" });
    }

    await db.query("DELETE FROM albumes WHERE id = ?", [req.params.id]);
    borrarArchivo(existente.portada);
    res.status(204).end();
});

export default router;
