import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes, { crearAdmin } from "./routes/auth.js";
import albumesRoutes from "./routes/albumes.js";

if (process.argv[2] === "crear-admin") {
    try {
        await crearAdmin();
    } catch (error) {
        console.log("Error al crear el administrador: " + error.message);
    }
    process.exit();
}

const app = express();
const puerto = process.env.PORT || 3002;
const origenes = (process.env.FRONTEND_URL || "http://127.0.0.1:5500").split(",").map((origen) => origen.trim());

app.use(cors({
    origin: origenes,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json());
app.set("json spaces", 2);

app.use("/uploads", express.static("uploads"));
app.use("/auth", authRoutes);
app.use("/albumes", albumesRoutes);

app.use((req, res) => {
    res.status(404).json({ error: "Ruta no encontrada" });
});

app.use((err, req, res, next) => {
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ error: "El cuerpo de la petición no es un JSON válido" });
    }
    console.error(err);
    res.status(500).json({ error: "Error en el servidor" });
});

app.listen(puerto, () => console.log(`API corriendo en http://localhost:${puerto}`));
