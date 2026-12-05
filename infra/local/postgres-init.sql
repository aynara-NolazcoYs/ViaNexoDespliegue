\set ON_ERROR_STOP on
\getenv routes_password ROUTES_DB_PASSWORD
\getenv fleet_password FLEET_DB_PASSWORD
\getenv reservations_password RESERVATIONS_DB_PASSWORD

CREATE ROLE routes_user LOGIN PASSWORD :'routes_password';
CREATE ROLE fleet_user LOGIN PASSWORD :'fleet_password';
CREATE ROLE reservations_user LOGIN PASSWORD :'reservations_password';

REVOKE ALL ON DATABASE vianexo FROM PUBLIC;
GRANT CONNECT ON DATABASE vianexo TO routes_user, fleet_user, reservations_user;
REVOKE ALL ON SCHEMA public FROM PUBLIC;

CREATE SCHEMA routes AUTHORIZATION routes_user;
CREATE SCHEMA fleet AUTHORIZATION fleet_user;
CREATE SCHEMA reservations AUTHORIZATION reservations_user;
