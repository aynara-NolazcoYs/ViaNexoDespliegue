const express = require("express");
const { Pool } = require("pg");

const app = express();
const port = Number(process.env.PORT || 3003);
const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const routesServiceUrl = process.env.ROUTES_SERVICE_URL;
const fleetServiceUrl = process.env.FLEET_SERVICE_URL;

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

async function serviceRequest(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(3000),
      headers: {
        "content-type": "application/json",
        ...options.headers,
      },
    });
  } catch (error) {
    throw httpError(502, `dependent service is unavailable: ${error.message}`);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw httpError(response.status, body.error || "dependent service returned an error");
  }
  return body;
}

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS reservations.reservations (
      id BIGSERIAL PRIMARY KEY,
      trip_id BIGINT NOT NULL,
      seat_number INTEGER NOT NULL CHECK (seat_number > 0),
      passenger_name TEXT NOT NULL,
      passenger_email TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'confirmed'
        CHECK (status IN ('confirmed', 'cancelling', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      cancelled_at TIMESTAMPTZ
    );
    CREATE UNIQUE INDEX IF NOT EXISTS reservations_active_seat
      ON reservations.reservations (trip_id, seat_number)
      WHERE status = 'confirmed';
  `);
}

app.get("/health", asyncRoute(async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ status: "ok", service: "reservations" });
}));

app.post("/api/reservations", asyncRoute(async (req, res, next) => {
  const tripId = positiveInteger(req.body.tripId, "tripId");
  const seatNumber = positiveInteger(req.body.seatNumber, "seatNumber");
  const passengerName = typeof req.body.passengerName === "string"
    ? req.body.passengerName.trim()
    : "";
  const passengerEmail = typeof req.body.passengerEmail === "string"
    ? req.body.passengerEmail.trim().toLowerCase()
    : "";
  if (!passengerName || !passengerEmail.includes("@")) {
    throw httpError(400, "passengerName and a valid passengerEmail are required");
  }

  await serviceRequest(`${routesServiceUrl}/api/trips/${tripId}`);
  await serviceRequest(
    `${fleetServiceUrl}/api/fleet/trips/${tripId}/seats/hold`,
    {
      method: "POST",
      body: JSON.stringify({ seatNumber }),
    }
  );

  try {
    const result = await pool.query(
      `INSERT INTO reservations.reservations
         (trip_id, seat_number, passenger_name, passenger_email)
       VALUES ($1, $2, $3, $4)
       RETURNING id, trip_id AS "tripId", seat_number AS "seatNumber",
                 passenger_name AS "passengerName", passenger_email AS "passengerEmail",
                 status, created_at AS "createdAt"`,
      [tripId, seatNumber, passengerName, passengerEmail]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    try {
      await serviceRequest(
        `${fleetServiceUrl}/api/fleet/trips/${tripId}/seats/release`,
        {
          method: "POST",
          body: JSON.stringify({ seatNumber }),
        }
      );
    } catch (compensationError) {
      console.error("Could not release seat after reservation failure", compensationError);
    }
    next(error);
  }
}));

app.get("/api/reservations", asyncRoute(async (req, res) => {
  if (typeof req.query.passengerEmail !== "string" || !req.query.passengerEmail.trim()) {
    throw httpError(400, "passengerEmail query parameter is required");
  }
  const result = await pool.query(
    `SELECT id, trip_id AS "tripId", seat_number AS "seatNumber",
            passenger_name AS "passengerName", passenger_email AS "passengerEmail",
            status, created_at AS "createdAt", cancelled_at AS "cancelledAt"
     FROM reservations.reservations
     WHERE passenger_email = $1
     ORDER BY created_at DESC
     LIMIT 100`,
    [req.query.passengerEmail.trim().toLowerCase()]
  );
  res.json(result.rows);
}));

app.get("/api/reservations/:id", asyncRoute(async (req, res) => {
  const id = positiveInteger(req.params.id, "reservation id");
  const result = await pool.query(
    `SELECT id, trip_id AS "tripId", seat_number AS "seatNumber",
            passenger_name AS "passengerName", passenger_email AS "passengerEmail",
            status, created_at AS "createdAt", cancelled_at AS "cancelledAt"
     FROM reservations.reservations
     WHERE id = $1`,
    [id]
  );
  if (result.rowCount === 0) {
    throw httpError(404, "reservation not found");
  }
  res.json(result.rows[0]);
}));

app.post("/api/reservations/:id/cancel", asyncRoute(async (req, res, next) => {
  const id = positiveInteger(req.params.id, "reservation id");
  const claim = await pool.query(
    `UPDATE reservations.reservations
     SET status = 'cancelling'
     WHERE id = $1 AND status = 'confirmed'
     RETURNING id, trip_id AS "tripId", seat_number AS "seatNumber"`,
    [id]
  );
  if (claim.rowCount === 0) {
    const current = await pool.query(
      `SELECT id, trip_id AS "tripId", seat_number AS "seatNumber", status
       FROM reservations.reservations WHERE id = $1`,
      [id]
    );
    if (current.rowCount === 0) {
      throw httpError(404, "reservation not found");
    }
    if (current.rows[0].status === "cancelled") {
      return res.json(current.rows[0]);
    }
    throw httpError(409, "reservation cancellation is already in progress");
  }

  const { tripId, seatNumber } = claim.rows[0];
  try {
    await serviceRequest(
      `${fleetServiceUrl}/api/fleet/trips/${tripId}/seats/release`,
      {
        method: "POST",
        body: JSON.stringify({ seatNumber }),
      }
    );
  } catch (error) {
    try {
      await pool.query(
        `UPDATE reservations.reservations
         SET status = 'confirmed'
         WHERE id = $1 AND status = 'cancelling'`,
        [id]
      );
    } catch (restoreError) {
      console.error("Could not restore reservation after seat-release failure", restoreError);
    }
    throw error;
  }

  try {
    const result = await pool.query(
      `UPDATE reservations.reservations
       SET status = 'cancelled', cancelled_at = NOW()
       WHERE id = $1 AND status = 'cancelling'
       RETURNING id, trip_id AS "tripId", seat_number AS "seatNumber",
                 passenger_name AS "passengerName", passenger_email AS "passengerEmail",
                 status, created_at AS "createdAt", cancelled_at AS "cancelledAt"`,
      [id]
    );
    if (result.rowCount === 0) {
      throw httpError(409, "reservation changed while cancellation was in progress");
    }
    res.json(result.rows[0]);
  } catch (error) {
    try {
      await serviceRequest(
        `${fleetServiceUrl}/api/fleet/trips/${tripId}/seats/hold`,
        {
          method: "POST",
          body: JSON.stringify({ seatNumber }),
        }
      );
      await pool.query(
        `UPDATE reservations.reservations
         SET status = 'confirmed'
         WHERE id = $1 AND status = 'cancelling'`,
        [id]
      );
    } catch (compensationError) {
      console.error("Could not restore reservation after cancellation failure", compensationError);
    }
    next(error);
  }
}));

app.use((error, _req, res, _next) => {
  console.error("Reservations request failed", error);
  const status = error.status || (error.code === "23505" ? 409 : 500);
  res.status(status).json({
    error: status === 500 ? "internal server error" : error.message,
  });
});

async function start() {
  await initializeDatabase();
  app.listen(port, "0.0.0.0", () => {
    console.log(`Reservations Service listening on ${port}`);
  });
}

start().catch((error) => {
  console.error("Reservations Service failed to start", error);
  process.exitCode = 1;
});
