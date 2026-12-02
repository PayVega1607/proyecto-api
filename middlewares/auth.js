import jwt from "jsonwebtoken";

export const verificarToken = (req, res, next) => {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1];

    if (!token) {
        return res.status(401).json({ error: "Falta el token. Inicia sesión." });
    }

    jwt.verify(token, process.env.JWT_SECRET, (err, usuario) => {
        if (err) {
            return res.status(401).json({ error: "Token inválido o vencido. Inicia sesión de nuevo." });
        }
        req.usuario = usuario;
        next();
    });
};

export const soloAdmin = (req, res, next) => {
    if (req.usuario.rol !== "admin") {
        return res.status(403).json({ error: "Solo un administrador puede modificar el catálogo." });
    }
    next();
};
