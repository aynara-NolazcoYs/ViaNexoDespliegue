const notice = document.querySelector("#notice");
const vehicleSelect = document.querySelector("#vehicle-select");
const tripSelect = document.querySelector("#trip-select");
const seatSelect = document.querySelector("#seat-select");
const tripResults = document.querySelector("#trip-results");
const reservationDetails = document.querySelector("#reservation-details");
const cancelButton = document.querySelector("#cancel-reservation");
let currentReservation = null;
let tripsById = new Map();

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...options.headers,
    },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(body.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return body;
}

function showNotice(message, isError = false) {
  notice.textContent = message;
  notice.classList.toggle("error", isError);
}

function formValues(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function setOptions(select, items, labelFor, valueFor) {
  select.replaceChildren();
  for (const item of items) {
    const option = document.createElement("option");
    option.value = valueFor(item);
    option.textContent = labelFor(item);
    select.append(option);
  }
}

async function loadVehicles() {
  const vehicles = await api("/api/fleet/vehicles");
  setOptions(
    vehicleSelect,
    vehicles,
    (vehicle) => `${vehicle.plate} · ${vehicle.kind} · ${vehicle.capacity} asientos`,
    (vehicle) => vehicle.id
  );
  const list = document.querySelector("#vehicle-list");
  list.textContent = vehicles.length
    ? `Vehículos registrados: ${vehicles.map((vehicle) => vehicle.plate).join(", ")}`
    : "Aún no hay vehículos registrados.";
}

async function loadSeatInfo(tripId) {
  try {
    return await api(`/api/fleet/trips/${tripId}/seats`);
  } catch (error) {
    if (error.status === 404) {
      return null;
    }
    throw error;
  }
}

async function refreshTrips(filters = {}) {
  const params = new URLSearchParams();
  if (filters.origin) params.set("origin", filters.origin);
  if (filters.destination) params.set("destination", filters.destination);
  const query = params.size ? `?${params}` : "";
  const trips = await api(`/api/trips${query}`);
  const records = await Promise.all(trips.map(async (trip) => ({
    trip,
    seatInfo: await loadSeatInfo(trip.id),
  })));
  tripsById = new Map(records.map(({ trip }) => [String(trip.id), trip]));

  tripResults.replaceChildren();
  tripSelect.replaceChildren();
  for (const { trip, seatInfo } of records) {
    const row = document.createElement("tr");
    const routeCell = document.createElement("td");
    routeCell.textContent = `#${trip.id} · ${trip.origin} → ${trip.destination}`;
    const departureCell = document.createElement("td");
    departureCell.textContent = new Date(trip.departureAt).toLocaleString();
    const fareCell = document.createElement("td");
    fareCell.textContent = `S/ ${Number(trip.fare).toFixed(2)}`;
    const seatsCell = document.createElement("td");
    const availableSeats = seatInfo?.seats.filter((seat) => seat.status === "available") || [];
    seatsCell.textContent = seatInfo
      ? `${availableSeats.length} de ${seatInfo.seats.length}`
      : "Vehículo no asignado";
    row.append(routeCell, departureCell, fareCell, seatsCell);
    tripResults.append(row);

    if (seatInfo && availableSeats.length > 0) {
      const option = document.createElement("option");
      option.value = trip.id;
      option.textContent = `#${trip.id} · ${trip.origin} → ${trip.destination}`;
      tripSelect.append(option);
    }
  }

  if (tripSelect.options.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No hay viajes con asientos disponibles";
    tripSelect.append(option);
  }
  await loadSeatsForSelectedTrip();
}

async function loadSeatsForSelectedTrip() {
  const tripId = tripSelect.value;
  if (!tripId) {
    setOptions(seatSelect, [], () => "", () => "");
    return;
  }
  const seatInfo = await loadSeatInfo(tripId);
  const availableSeats = seatInfo?.seats.filter((seat) => seat.status === "available") || [];
  setOptions(
    seatSelect,
    availableSeats,
    (seat) => `Asiento ${seat.seatNumber}`,
    (seat) => seat.seatNumber
  );
}

function renderReservation(reservation) {
  currentReservation = reservation;
  reservationDetails.textContent =
    `Reserva #${reservation.id} · viaje #${reservation.tripId} · asiento ${reservation.seatNumber} · ` +
    `${reservation.passengerName} (${reservation.passengerEmail}) · ${reservation.status}`;
  cancelButton.disabled = reservation.status !== "confirmed";
}

document.querySelector("#vehicle-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const values = formValues(form);
    await api("/api/fleet/vehicles", {
      method: "POST",
      body: JSON.stringify({ ...values, capacity: Number(values.capacity) }),
    });
    form.reset();
    form.elements.capacity.value = "8";
    await loadVehicles();
    showNotice("Vehículo registrado.");
  } catch (error) {
    showNotice(error.message, true);
  }
});

document.querySelector("#trip-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const values = formValues(form);
    const trip = await api("/api/trips", {
      method: "POST",
      body: JSON.stringify({
        origin: values.origin,
        destination: values.destination,
        departureAt: new Date(values.departureAt).toISOString(),
        fare: Number(values.fare),
      }),
    });
    await api(`/api/fleet/trips/${trip.id}/vehicle`, {
      method: "POST",
      body: JSON.stringify({ vehicleId: Number(values.vehicleId) }),
    });
    form.reset();
    await Promise.all([loadVehicles(), refreshTrips()]);
    tripSelect.value = String(trip.id);
    await loadSeatsForSelectedTrip();
    showNotice(`Viaje #${trip.id} creado y vehículo asignado.`);
  } catch (error) {
    showNotice(error.message, true);
  }
});

document.querySelector("#search-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    const values = formValues(form);
    await refreshTrips({
      origin: values.origin.trim(),
      destination: values.destination.trim(),
    });
    showNotice("Búsqueda actualizada.");
  } catch (error) {
    showNotice(error.message, true);
  }
});

document.querySelector("#refresh-trips").addEventListener("click", async () => {
  try {
    await refreshTrips();
    showNotice("Lista de viajes actualizada.");
  } catch (error) {
    showNotice(error.message, true);
  }
});

tripSelect.addEventListener("change", async () => {
  try {
    await loadSeatsForSelectedTrip();
  } catch (error) {
    showNotice(error.message, true);
  }
});

document.querySelector("#reservation-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const values = formValues(event.currentTarget);
    const reservation = await api("/api/reservations", {
      method: "POST",
      body: JSON.stringify({
        tripId: Number(values.tripId),
        seatNumber: Number(values.seatNumber),
        passengerName: values.passengerName,
        passengerEmail: values.passengerEmail,
      }),
    });
    document.querySelector("#booking-result").textContent =
      `Reserva confirmada. Guarda el número #${reservation.id}.`;
    renderReservation(reservation);
    await refreshTrips();
    showNotice("Reserva creada correctamente.");
  } catch (error) {
    showNotice(error.message, true);
  }
});

document.querySelector("#lookup-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    const values = formValues(event.currentTarget);
    const reservation = await api(`/api/reservations/${values.reservationId}`);
    renderReservation(reservation);
    showNotice("Reserva encontrada.");
  } catch (error) {
    currentReservation = null;
    cancelButton.disabled = true;
    showNotice(error.message, true);
  }
});

cancelButton.addEventListener("click", async () => {
  if (!currentReservation || currentReservation.status !== "confirmed") return;
  try {
    const reservation = await api(`/api/reservations/${currentReservation.id}/cancel`, {
      method: "POST",
    });
    renderReservation(reservation);
    await refreshTrips();
    showNotice("Reserva cancelada y asiento liberado.");
  } catch (error) {
    showNotice(error.message, true);
  }
});

Promise.all([loadVehicles(), refreshTrips()]).catch((error) => {
  showNotice(error.message, true);
});
