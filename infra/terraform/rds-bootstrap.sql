\set ON_ERROR_STOP on

\getenv routes_db_password ROUTES_DB_PASSWORD
\getenv fleet_db_password FLEET_DB_PASSWORD
\getenv reservations_db_password RESERVATIONS_DB_PASSWORD

SELECT format('CREATE ROLE routes_user LOGIN PASSWORD %L', :'routes_db_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'routes_user')
\gexec
SELECT format('ALTER ROLE routes_user LOGIN PASSWORD %L', :'routes_db_password')
\gexec
CREATE SCHEMA IF NOT EXISTS routes AUTHORIZATION routes_user;
ALTER SCHEMA routes OWNER TO routes_user;
GRANT CONNECT ON DATABASE vianexo TO routes_user;
GRANT USAGE, CREATE ON SCHEMA routes TO routes_user;

SELECT format('CREATE ROLE fleet_user LOGIN PASSWORD %L', :'fleet_db_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'fleet_user')
\gexec
SELECT format('ALTER ROLE fleet_user LOGIN PASSWORD %L', :'fleet_db_password')
\gexec
CREATE SCHEMA IF NOT EXISTS fleet AUTHORIZATION fleet_user;
ALTER SCHEMA fleet OWNER TO fleet_user;
GRANT CONNECT ON DATABASE vianexo TO fleet_user;
GRANT USAGE, CREATE ON SCHEMA fleet TO fleet_user;

SELECT format('CREATE ROLE reservations_user LOGIN PASSWORD %L', :'reservations_db_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'reservations_user')
\gexec
SELECT format('ALTER ROLE reservations_user LOGIN PASSWORD %L', :'reservations_db_password')
\gexec
CREATE SCHEMA IF NOT EXISTS reservations AUTHORIZATION reservations_user;
ALTER SCHEMA reservations OWNER TO reservations_user;
GRANT CONNECT ON DATABASE vianexo TO reservations_user;
GRANT USAGE, CREATE ON SCHEMA reservations TO reservations_user;
