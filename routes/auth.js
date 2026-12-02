import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db } from "../db.js";
import { verificarToken } from "../middlewares/auth.js";

const router = express.Router();
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const validarCredenciales = (email, password, esRegistro) => {
    const errores = {};

    if (typeof email !== "string" || email.trim() === "") {
        errores.email = "Escribe tu correo.";
    } else if (!EMAIL_VALIDO.test(email.trim()) || email.trim().length > 100) {
        errores.email = "Escribe un correo válido.";
    }

    if (typeof password !== "string" || password === "") {
        errores.password = "Escribe tu contraseña.";
    } else if (esRegistro && password.length < 6) {
        errores.password = "La contraseña debe tener al menos 6 caracteres.";
    }

    return errores;
};

router.post("/register", async (req, res) => {
    const { email, password } = req.body || {};

    const errores = validarCredenciales(email, password, true);
    if (Object.keys(errores).length > 0) {
        return res.status(400).json({ errores });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    try {
        await db.query(
            "INSERT INTO usuarios (email, password, rol) VALUES (?, ?, ?)",
            [email.trim(), hashedPassword, "usuario"]
        );
    } catch (error) {
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(400).json({ errores: { email: "Ese correo ya está registrado." } });
        }
        throw error;
    }

    res.status(201).json({ mensaje: "Usuario registrado exitosamente", rol: "usuario" });
});

router.post("/login", async (req, res) => {
    const { email, password } = req.body || {};

    const errores = validarCredenciales(email, password, false);
    if (Object.keys(errores).length > 0) {
        return res.status(400).json({ errores });
    }

    const [filas] = await db.query("SELECT * FROM usuarios WHERE email = ?", [email.trim()]);
    if (filas.length === 0) {
        return res.status(401).json({ error: "Correo o contraseña incorrectos." });
    }

    const usuario = filas[0];
    const ok = await bcrypt.compare(password, usuario.password);
    if (!ok) {
        return res.status(401).json({ error: "Correo o contraseña incorrectos." });
    }

    const token = jwt.sign(
        { id: usuario.id, rol: usuario.rol },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "1h" }
    );

    res.status(200).json({
        token,
        uso: "Authorization: Bearer <token>",
    });
});

router.get("/verify", verificarToken, (req, res) => {
    res.status(200).json({ id: req.usuario.id, rol: req.usuario.rol });
});

export const crearAdmin = async () => {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;

    if (!email || !password) {
        console.log("Falta ADMIN_EMAIL o ADMIN_PASSWORD en el archivo .env");
        return;
    }

    const [usuarios] = await db.query("SELECT rol FROM usuarios WHERE email = ?", [email]);
    if (usuarios.length > 0) {
        if (usuarios[0].rol === "admin") {
            console.log("El administrador ya existe, no se hizo nada");
        } else {
            console.log("Ese correo ya es de un usuario normal, no se le cambia el rol");
        }
        return;
    }

    const [admins] = await db.query("SELECT id FROM usuarios WHERE rol = 'admin'");
    if (admins.length > 0) {
        console.log("Ya existe un administrador, no se creó otro");
        return;
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await db.query(
        "INSERT INTO usuarios (email, password, rol) VALUES (?, ?, ?)",
        [email, hashedPassword, "admin"]
    );
    console.log("Administrador creado: " + email);
};

export default router;
