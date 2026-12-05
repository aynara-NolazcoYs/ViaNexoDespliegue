# VíaNexo Transportes

Sistema académico de consulta y reserva de asientos para viajes entre ciudades.

## Ejecutar localmente

Requisitos: Docker y Docker Compose.

```sh
cp .env.example .env
docker compose up --build
```

Abre <http://localhost:8080>. La aplicación permite registrar vehículos y viajes, consultar asientos, reservar y cancelar. Las API también quedan disponibles en los puertos `3001` (Routes), `3002` (Fleet) y `3003` (Reservations).

Para detener el entorno local:

```sh
docker compose down
```

`docker compose down -v` elimina también el volumen local de PostgreSQL y todos los datos de prueba.

## Servicios

- `services/routes-service`: rutas y viajes.
- `services/fleet-service`: vehículos y disponibilidad de asientos.
- `services/reservations-service`: reservas y coordinación de Routes/Fleet.
- `frontend`: interfaz estática servida por Nginx, con proxy local a las API.

Los valores de `.env.example` son exclusivamente para desarrollo local. No deben usarse en AWS. Las credenciales productivas se integrarán con AWS Secrets Manager en la fase de despliegue.

## Documentación

- `docs/caso.md`: problema, actores, casos de uso y APIs.
- `docs/arquitectura.drawio`: diagrama editable.
- `docs/arquitectura.png`: vista previa del diagrama.
- `docs/adr-001-arquitectura-aws.md`: decisiones, alternativas y costos pendientes.
- `docs/operacion-y-costos.md`: pre-requisitos, CI/CD, monitoreo y limpieza.
- `docs/informe.md`: informe de las fases de despliegue y evidencias.
- `docs/evidencias/`: capturas PNG organizadas por fase.

## Preparación AWS (no desplegada)

La infraestructura propuesta está en `infra/terraform/`, los manifiestos de Kubernetes en `k8s/` y el workflow en `.github/workflows/ci-cd.yml`.

Validaciones locales sin crear recursos:

```sh
terraform -chdir=infra/terraform fmt -check -recursive
terraform -chdir=infra/terraform init -backend=false
terraform -chdir=infra/terraform validate
```

Antes de usar Terraform, copia `infra/terraform/terraform.tfvars.example` como `terraform.tfvars` y reemplaza el CIDR administrativo de ejemplo por tu IP pública `/32`. `terraform plan` requiere una cuenta/perfil AWS y puede consultar recursos/precios; `terraform apply` no debe ejecutarse sin autorización explícita. El primer despliegue también requiere los pasos manuales indicados en `docs/operacion-y-costos.md`.

La preparación de IaC **no significa que se hayan desplegado recursos**. No subir `.env`, `terraform.tfvars`, state, contraseñas ni credenciales al repositorio.

## Estado de la práctica

- [x] Caso de negocio y diseño inicial.
- [x] Microservicios, Dockerfiles multi-stage y frontend local.
- [x] Borrador de infraestructura Terraform (pendiente validación y pre-requisitos).
- [x] Manifiestos base de Kubernetes (requieren ALB Controller y Secret de DB).
- [x] Workflow de CI/CD condicionado a configuración AWS/GitHub.
- [ ] Despliegue en EKS.
- [ ] Estimación de costos con región/cuenta específicas, evidencia y limpieza.
