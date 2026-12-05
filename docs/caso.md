# Sistema de reservas para VíaNexo Transportes

> **Empresa ficticia y nombre provisional:** VíaNexo Transportes. Verificar que el nombre esté disponible en los comentarios de Classroom antes de registrarlo.  
> **Estudiante y código:** completar solo si se prepara el informe final.

## Problema y usuarios

VíaNexo Transportes es una empresa ficticia que realiza viajes de pasajeros entre ciudades con carros y vans. En su operación diaria, el personal coordina horarios, asigna vehículos y responde consultas sobre asientos disponibles. Cuando esa información se mantiene en registros separados, confirmar una reserva requiere revisar manualmente el horario y llamar al personal de flota. Esto puede ocasionar demoras, datos desactualizados y la asignación del mismo asiento a más de un pasajero. Además, una cancelación podría no reflejarse a tiempo en la disponibilidad que se comunica a otros clientes. Los pasajeros necesitan consultar viajes por origen y destino, conocer el horario y la tarifa, reservar un asiento y revisar o cancelar su reserva. El personal de operaciones necesita registrar rutas, programar viajes y administrar los vehículos asignados desde una vista común. El administrador necesita que el sistema sea observable, que los problemas puedan diagnosticarse y que un despliegue nuevo sea repetible. Se propone una aplicación web que centraliza esas tareas y separa el catálogo de viajes, la disponibilidad de la flota y las reservas en microservicios independientes. El sistema no procesará pagos reales; el alcance de esta práctica es demostrar la consulta y gestión de reservas de punta a punta.

## Objetivo

Centralizar la consulta de viajes y la gestión de reservas, evitando reservas duplicadas y permitiendo que el servicio de reservas escale de forma independiente. La solución se desplegará en AWS con contenedores en Amazon EKS y una base de datos privada.

## Actores

- **Pasajero:** consulta viajes, reserva un asiento y revisa o cancela su reserva.
- **Personal de operaciones:** registra rutas, viajes programados y vehículos.
- **Administrador:** supervisa el sistema y sus despliegues.

## Casos de uso demostrables

1. **Registrar un vehículo:** el personal crea un vehículo con placa, tipo y capacidad.
2. **Programar un viaje:** el personal registra el origen, destino, horario y tarifa en Routes Service, y asigna un vehículo existente desde Fleet Service.
3. **Consultar viajes disponibles:** el pasajero filtra viajes por origen y destino en Routes Service y consulta los asientos libres en Fleet Service.
4. **Reservar un asiento:** el sistema valida el viaje y solicita a Flota retener el asiento antes de registrar la reserva. Este caso integra los tres microservicios.
5. **Consultar una reserva:** el pasajero obtiene el detalle de una reserva por su identificador.
6. **Cancelar una reserva:** el sistema cancela la reserva y solicita a Flota liberar el asiento.

## Microservicios

| Servicio | Responsabilidad | API REST mínima | Datos de los que es propietario |
|---|---|---|---|
| **Routes Service** | Administrar ciudades, rutas y viajes programados; ofrecer viajes para consulta. | `GET /health` · `GET /api/routes` · `POST /api/routes` · `GET /api/trips?origin={origin}&destination={destination}` · `GET /api/trips/{id}` · `POST /api/trips` | Tablas `routes` y `trips`: origen, destino, horario, tarifa y estado del viaje. |
| **Fleet Service** | Administrar vehículos y controlar de forma atómica la disponibilidad de asientos por viaje. | `GET /health` · `GET /api/fleet/vehicles` · `POST /api/fleet/vehicles` · `GET /api/fleet/vehicles/{id}` · `POST /api/fleet/trips/{tripId}/vehicle` · `GET /api/fleet/trips/{tripId}/seats` · `POST /api/fleet/trips/{tripId}/seats/hold` · `POST /api/fleet/trips/{tripId}/seats/release` | Tablas `vehicles`, `trip_vehicles` y `trip_seats`: placa, capacidad, asignación de vehículos y estado de cada asiento. |
| **Reservations Service** | Crear, consultar y cancelar reservas; coordinar la validación del viaje y la retención de un asiento. | `GET /health` · `POST /api/reservations` · `GET /api/reservations/{id}` · `GET /api/reservations?passengerEmail={email}` · `POST /api/reservations/{id}/cancel` | Tabla `reservations`: pasajero, viaje, asiento, estado y fechas de la reserva. |

Cada servicio accede únicamente a sus propias tablas. Para ajustarse a la práctica y mantener bajo el costo, se propone una instancia privada de Amazon RDS for PostgreSQL con esquemas separados y credenciales/permisos distintos por servicio; ningún servicio consulta directamente los datos de otro.

## Flujo principal: reservar un asiento

1. El pasajero envía el identificador del viaje, sus datos y el asiento elegido a Reservations Service.
2. Reservations consulta Routes Service mediante el Kubernetes Service interno para confirmar que el viaje existe y está programado.
3. Reservations solicita a Fleet Service, también mediante su Kubernetes Service, retener el asiento. Fleet valida la disponibilidad y evita una asignación duplicada.
4. Si la retención resulta exitosa, Reservations registra la reserva y devuelve su identificador.
5. Si no se puede guardar la reserva después de retener el asiento, Reservations solicita liberar el asiento y devuelve un error; no informa una reserva como confirmada.

## Alcance y supuestos

- Los viajes son entre ciudades y tienen horario programado.
- Los pagos están fuera del alcance y no se procesan.
- Los datos del pasajero se limitan a lo necesario para identificar la reserva; no se implementa una plataforma completa de cuentas.
- La retención de un asiento debe ser atómica. La expiración automática de retenciones puede agregarse si el tiempo de implementación lo permite.
- La infraestructura objetivo incluye VPC con subredes públicas y privadas en dos zonas de disponibilidad, Amazon EKS, un ALB Ingress, RDS privado, S3/CloudFront para el frontend, ECR, Secrets Manager, CloudWatch y SNS.
