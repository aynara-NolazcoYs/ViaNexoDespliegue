const express = require("express");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT || 3001);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.use(express.json({ limit: "32kb" }));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function requiredText(value, field) {
  if (typeof value !== "string" || value.trim() === "") {
    throw httpError(400, `${field} is required`);
  }
  return value.trim();
}

async function inTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Routes transaction rollback failed", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS routes.routes (
      id BIGSERIAL PRIMARY KEY,
      origin TEXT NOT NULL,
      destination TEXT NOT NULL,
      UNIQUE (origin, destination)
    );
    CREATE TABLE IF NOT EXISTS routes.trips (
      id BIGSERIAL PRIMARY KEY,
      route_id BIGINT NOT NULL REFERENCES routes.routes(id),
      departure_at TIMESTAMPTZ NOT NULL,
      fare NUMERIC(10, 2) NOT NULL CHECK (fare >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);
}

app.get("/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", service: "routes" });
}));

app.get("/api/routes", asyncRoute(async (_req, res) => {
  const result = await pool.query(
    "SELECT id, origin, destination FROM routes.routes ORDER BY origin, destination"
  );
  res.json(result.rows);
}));

app.post("/api/routes", asyncRoute(async (req, res) => {
  const origin = requiredText(req.body.origin, "origin");
  const destination = requiredText(req.body.destination, "destination");
  const result = await pool.query(
    `INSERT INTO routes.routes (origin, destination)
     VALUES ($1, $2)
     ON CONFLICT (origin, destination) DO UPDATE
     SET origin = EXCLUDED.origin
     RETURNING id, origin, destination`,
    [origin, destination]
  );
  res.status(201).json(result.rows[0]);
}));

app.post("/api/trips", asyncRoute(async (req, res) => {
  const origin = requiredText(req.body.origin, "origin");
  const destination = requiredText(req.body.destination, "destination");
  const departureAt = req.body.departureAt;
  const fare = Number(req.body.fare);

  if (typeof departureAt !== "string" || Number.isNaN(Date.parse(departureAt))) {
    throw httpError(400, "departureAt must be a valid date");
  }
  if (!Number.isFinite(fare) || fare < 0) {
    throw httpError(400, "fare must be a non-negative number");
  }

  const trip = await inTransaction(async (client) => {
    const route = await client.query(
      `INSERT INTO routes.routes (origin, destination)
       VALUES ($1, $2)
       ON CONFLICT (origin, destination) DO UPDATE
       SET origin = EXCLUDED.origin
       RETURNING id`,
      [origin, destination]
    );
    const result = await client.query(
      `INSERT INTO routes.trips (route_id, departure_at, fare)
       VALUES ($1, $2, $3)
       RETURNING id, route_id AS "routeId", departure_at AS "departureAt", fare`,
      [route.rows[0].id, departureAt, fare]
    );
    return { ...result.rows[0], origin, destination };
  });

  res.status(201).json(trip);
}));

app.get("/api/trips", asyncRoute(async (req, res) => {
  const filters = [];
  const values = [];
  for (const [field, column] of [["origin", "r.origin"], ["destination", "r.destination"]]) {
    if (typeof req.query[field] === "string" && req.query[field].trim() !== "") {
      values.push(req.query[field].trim());
      filters.push(`LOWER(${column}) = LOWER($${values.length})`);
    }
  }

  const where = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";
  const result = await pool.query(
    `SELECT t.id, t.route_id AS "routeId", r.origin, r.destination,
            t.departure_at AS "departureAt", t.fare
     FROM routes.trips t
     JOIN routes.routes r ON r.id = t.route_id
     ${where}
     ORDER BY t.departure_at
     LIMIT 100`,
    values
  );
  res.json(result.rows);
}));

app.get("/api/trips/:id", asyncRoute(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw httpError(400, "trip id must be a positive integer");
  }
  const result = await pool.query(
    `SELECT t.id, t.route_id AS "routeId", r.origin, r.destination,
            t.departure_at AS "departureAt", t.fare
     FROM routes.trips t
     JOIN routes.routes r ON r.id = t.route_id
     WHERE t.id = $1`,
    [id]
  );
  if (result.rowCount === 0) {
    throw httpError(404, "trip not found");
  }
  res.json(result.rows[0]);
}));

app.use((error, _req, res, _next) => {
  console.error("Routes request failed", error);
  const status = error.status || (error.code === "23505" ? 409 : 500);
  res.status(status).json({
    error: status === 500 ? "internal server error" : error.message,
  });
});

async function start() {
  await initializeDatabase();
  app.listen(port, "0.0.0.0", () => {
    console.log(`Routes Service listening on ${port}`);
  });
}

start().catch((error) => {
  console.error("Routes Service failed to start", error);
  process.exitCode = 1;
});
