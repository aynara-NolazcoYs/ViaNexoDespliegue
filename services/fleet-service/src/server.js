const express = require("express");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT || 3002);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

app.use(express.json({ limit: "32kb" }));

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function positiveInteger(value, field) {
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1) {
    throw httpError(400, `${field} must be a positive integer`);
  }
  return number;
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
      console.error("Fleet transaction rollback failed", rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
}

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS fleet.vehicles (
      id BIGSERIAL PRIMARY KEY,
      plate TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL,
      capacity INTEGER NOT NULL CHECK (capacity BETWEEN 1 AND 60),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS fleet.trip_vehicles (
      trip_id BIGINT PRIMARY KEY,
      vehicle_id BIGINT NOT NULL REFERENCES fleet.vehicles(id),
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE TABLE IF NOT EXISTS fleet.trip_seats (
      trip_id BIGINT NOT NULL,
      seat_number INTEGER NOT NULL CHECK (seat_number > 0),
      status TEXT NOT NULL DEFAULT 'available'
        CHECK (status IN ('available', 'reserved')),
      PRIMARY KEY (trip_id, seat_number)
    );
  `);
}

app.get("/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", service: "fleet" });
}));

app.post("/api/fleet/vehicles", asyncRoute(async (req, res) => {
  const plate = typeof req.body.plate === "string" ? req.body.plate.trim().toUpperCase() : "";
  const kind = typeof req.body.kind === "string" ? req.body.kind.trim() : "";
  const capacity = Number(req.body.capacity);
  if (!plate || !kind) {
    throw httpError(400, "plate and kind are required");
  }
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 60) {
    throw httpError(400, "capacity must be an integer between 1 and 60");
  }

  const result = await pool.query(
    `INSERT INTO fleet.vehicles (plate, kind, capacity)
     VALUES ($1, $2, $3)
     RETURNING id, plate, kind, capacity`,
    [plate, kind, capacity]
  );
  res.status(201).json(result.rows[0]);
}));

app.get("/api/fleet/vehicles", asyncRoute(async (_req, res) => {
  const result = await pool.query(
    "SELECT id, plate, kind, capacity FROM fleet.vehicles ORDER BY plate"
  );
  res.json(result.rows);
}));

app.get("/api/fleet/vehicles/:id", asyncRoute(async (req, res) => {
  const id = positiveInteger(req.params.id, "vehicle id");
  const result = await pool.query(
    "SELECT id, plate, kind, capacity FROM fleet.vehicles WHERE id = $1",
    [id]
  );
  if (result.rowCount === 0) {
    throw httpError(404, "vehicle not found");
  }
  res.json(result.rows[0]);
}));

app.post("/api/fleet/trips/:tripId/vehicle", asyncRoute(async (req, res) => {
  const tripId = positiveInteger(req.params.tripId, "trip id");
  const vehicleId = positiveInteger(req.body.vehicleId, "vehicleId");
  const assignment = await inTransaction(async (client) => {
    const vehicle = await client.query(
      "SELECT id, plate, capacity FROM fleet.vehicles WHERE id = $1",
      [vehicleId]
    );
    if (vehicle.rowCount === 0) {
      throw httpError(404, "vehicle not found");
    }
    const existing = await client.query(
      "SELECT trip_id FROM fleet.trip_vehicles WHERE trip_id = $1",
      [tripId]
    );
    if (existing.rowCount > 0) {
      throw httpError(409, "a vehicle is already assigned to this trip");
    }

    await client.query(
      "INSERT INTO fleet.trip_vehicles (trip_id, vehicle_id) VALUES ($1, $2)",
      [tripId, vehicleId]
    );
    await client.query(
      `INSERT INTO fleet.trip_seats (trip_id, seat_number)
       SELECT $1, seat_number
       FROM generate_series(1, $2::integer) AS seat_number`,
      [tripId, vehicle.rows[0].capacity]
    );
    return { tripId, vehicle: vehicle.rows[0] };
  });
  res.status(201).json(assignment);
}));

app.get("/api/fleet/trips/:tripId/seats", asyncRoute(async (req, res) => {
  const tripId = positiveInteger(req.params.tripId, "trip id");
  const assignment = await pool.query(
    `SELECT v.id, v.plate, v.kind, v.capacity
     FROM fleet.trip_vehicles tv
     JOIN fleet.vehicles v ON v.id = tv.vehicle_id
     WHERE tv.trip_id = $1`,
    [tripId]
  );
  if (assignment.rowCount === 0) {
    throw httpError(404, "no vehicle assigned to this trip");
  }
  const seats = await pool.query(
    `SELECT seat_number AS "seatNumber", status
     FROM fleet.trip_seats
     WHERE trip_id = $1
     ORDER BY seat_number`,
    [tripId]
  );
  res.json({ tripId, vehicle: assignment.rows[0], seats: seats.rows });
}));

app.post("/api/fleet/trips/:tripId/seats/hold", asyncRoute(async (req, res) => {
  const tripId = positiveInteger(req.params.tripId, "trip id");
  const seatNumber = positiveInteger(req.body.seatNumber, "seatNumber");
  const result = await pool.query(
    `UPDATE fleet.trip_seats
     SET status = 'reserved'
     WHERE trip_id = $1 AND seat_number = $2 AND status = 'available'
     RETURNING trip_id AS "tripId", seat_number AS "seatNumber", status`,
    [tripId, seatNumber]
  );
  if (result.rowCount === 1) {
    return res.status(201).json(result.rows[0]);
  }
  const existing = await pool.query(
    "SELECT status FROM fleet.trip_seats WHERE trip_id = $1 AND seat_number = $2",
    [tripId, seatNumber]
  );
  if (existing.rowCount === 0) {
    throw httpError(404, "seat not found for this trip");
  }
  throw httpError(409, "seat is not available");
}));

app.post("/api/fleet/trips/:tripId/seats/release", asyncRoute(async (req, res) => {
  const tripId = positiveInteger(req.params.tripId, "trip id");
  const seatNumber = positiveInteger(req.body.seatNumber, "seatNumber");
  const result = await pool.query(
    `UPDATE fleet.trip_seats
     SET status = 'available'
     WHERE trip_id = $1 AND seat_number = $2 AND status = 'reserved'
     RETURNING trip_id AS "tripId", seat_number AS "seatNumber", status`,
    [tripId, seatNumber]
  );
  if (result.rowCount === 1) {
    return res.json(result.rows[0]);
  }
  const existing = await pool.query(
    "SELECT status FROM fleet.trip_seats WHERE trip_id = $1 AND seat_number = $2",
    [tripId, seatNumber]
  );
  if (existing.rowCount === 0) {
    throw httpError(404, "seat not found for this trip");
  }
  if (existing.rows[0].status === "available") {
    return res.json({ tripId, seatNumber, status: "available" });
  }
  throw httpError(409, "seat cannot be released");
}));

app.use((error, _req, res, _next) => {
  console.error("Fleet request failed", error);
  const status = error.status || (error.code === "23505" ? 409 : 500);
  res.status(status).json({
    error: status === 500 ? "internal server error" : error.message,
  });
});

async function start() {
  await initializeDatabase();
  app.listen(port, "0.0.0.0", () => {
    console.log(`Fleet Service listening on ${port}`);
  });
}

start().catch((error) => {
  console.error("Fleet Service failed to start", error);
  process.exitCode = 1;
});
