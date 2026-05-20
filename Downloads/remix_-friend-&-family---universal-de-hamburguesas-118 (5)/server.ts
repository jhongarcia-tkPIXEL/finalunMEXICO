import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface Registration {
  id: string;
  name: string;
  phone: string;
  date: string;
  timeSlot: string;
  guests: number;
  timestamp: string;
}

// In-memory store
let registrations: Registration[] = [];
let isPaused = false;
const ADMIN_PASSWORD = "UFFFRICO";

const CAPACITY_LIMITS: Record<string, Record<string, number>> = {
  "Miércoles 27": {
    "1:00 PM": 20, "2:00 PM": 20, "3:00 PM": 20, "4:00 PM": 20, "7:00 PM": 20, "8:00 PM": 20, "9:00 PM": 20
  },
  "Jueves 28": {
    "1:00 PM": 20, "2:00 PM": 20, "3:00 PM": 20, "4:00 PM": 20, "7:00 PM": 20, "8:00 PM": 20, "9:00 PM": 20
  },
  "Viernes 29": {
    "1:00 PM": 20, "2:00 PM": 20, "3:00 PM": 20, "4:00 PM": 20, "7:00 PM": 30, "8:00 PM": 30, "9:00 PM": 30
  }
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // --- API Routes ---

  // Get status and remaining spots
  app.get("/api/status", (req, res) => {
    // Calculate current counts for all slots
    const counts: Record<string, Record<string, number>> = {};
    
    registrations.forEach(r => {
      if (!counts[r.date]) counts[r.date] = {};
      counts[r.date][r.timeSlot] = (counts[r.date][r.timeSlot] || 0) + r.guests;
    });

    res.json({ isPaused, counts, limits: CAPACITY_LIMITS });
  });

  // Public Registration
  app.post("/api/register", (req, res) => {
    if (isPaused) {
      return res.status(503).json({ error: "Registro temporalmente pausado" });
    }

    const { name, phone, date, timeSlot, guests } = req.body;

    if (!name || !phone || !date || !timeSlot || guests === undefined) {
      return res.status(400).json({ error: "Faltan datos obligatorios" });
    }

    // Capacity Check
    const limit = CAPACITY_LIMITS[date]?.[timeSlot] || 0;
    const currentCount = registrations
      .filter(r => r.date === date && r.timeSlot === timeSlot)
      .reduce((sum, r) => sum + r.guests, 0);
    
    const requestedAmount = Number(guests);

    if (currentCount + requestedAmount > limit) {
      return res.status(400).json({ error: `Lo sentimos, este turno no tiene suficientes cupos disponibles (Disponibles: ${limit - currentCount})` });
    }

    // Phone validation (numeric, min 7 digits)
    if (!/^\d{7,}$/.test(phone)) {
      return res.status(400).json({ error: "Número de teléfono inválido" });
    }

    const newRegistration: Registration = {
      id: Math.random().toString(36).substring(7),
      name: name.toUpperCase(),
      phone,
      date,
      timeSlot,
      guests: Number(guests),
      timestamp: new Date().toISOString(),
    };

    registrations.push(newRegistration);
    res.status(201).json(newRegistration);
  });

  // Admin Routes Middleware
  const adminAuth = (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const password = req.headers["x-admin-password"];
    if (password !== ADMIN_PASSWORD) {
      return res.status(401).json({ error: "No autorizado" });
    }
    next();
  };

  // Get all registrations
  app.get("/api/admin/registrations", adminAuth, (req, res) => {
    res.json(registrations);
  });

  // Toggle Pause
  app.post("/api/admin/toggle-pause", adminAuth, (req, res) => {
    isPaused = !isPaused;
    res.json({ isPaused });
  });

  // Clear all data
  app.post("/api/admin/clear", adminAuth, (req, res) => {
    registrations = [];
    res.json({ success: true });
  });

  // --- Vite / Static Files ---

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
