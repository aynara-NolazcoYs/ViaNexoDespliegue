# Operación, monitoreo y costos

## Antes de desplegar

1. Confirmar que el nombre VíaNexo está registrado y disponible en Classroom.
2. Publicar el proyecto en un repositorio privado o autorizado y limitar el rol AWS OIDC de GitHub Actions al repositorio y rama exactos.
3. Elegir región y solicitar autorización de AWS. Revisar costos estimados para EKS (plano de control), EC2, NAT Gateway, RDS, ALB, CloudWatch, ECR, S3 y CloudFront.
4. Cambiar `cluster_admin_cidrs` a la IP pública administrativa en formato `/32`. No usar `0.0.0.0/0`.
5. Configurar el backend remoto de Terraform con cifrado, versionado y bloqueo antes del primer `apply`; el state local no debe compartirse.
6. Revisar `terraform plan` y confirmar por separado antes de cualquier `terraform apply`.

## Base de datos

RDS crea una base `vianexo` y genera la contraseña del usuario maestro en Secrets Manager. `infra/terraform/rds-bootstrap.sql` crea de forma idempotente los usuarios y esquemas de servicio. Antes de arrancar las aplicaciones, ejecutar ese script con variables de entorno temporales (`ROUTES_DB_PASSWORD`, `FLEET_DB_PASSWORD` y `RESERVATIONS_DB_PASSWORD`) y cargar en el Secret de Kubernetes `vianexo-database` las claves `routes-database-url`, `fleet-database-url` y `reservations-database-url`. Cada URL debe usar TLS (`sslmode=require`) y su usuario limitado al esquema que posee. El script `infra/k8s/create-db-secret.py` solicita las URLs sin mostrarlas en pantalla y las envía directamente a `kubectl`; requiere que exista el namespace `vianexo`. No registrar contraseñas en archivos versionados, comandos compartidos ni logs.

El bootstrap SQL y la carga del Secret deben ejecutarse con un procedimiento aprobado desde una estación que tenga acceso privado a RDS. La sincronización de Secrets Manager con Kubernetes todavía no es automática; no se simula que esté lista.

## Kubernetes e ingreso

Los manifiestos de `k8s/` despliegan los tres microservicios y un Ingress de clase `alb`; el frontend estático se publica en S3/CloudFront. Para que el Ingress cree un ALB se requiere instalar y configurar AWS Load Balancer Controller con permisos IAM de mínimo privilegio y acceso a los subnets etiquetados. El controlador y su rol aún no son creados por Terraform; instalarlos es un prerrequisito pendiente, no ejecutar los manifiestos aisladamente.

## CI/CD

`.github/workflows/ci-cd.yml` valida sintaxis, lockfiles, Compose e imágenes en cada PR. El trabajo de publicación solo se activa en `main` si están configuradas las variables de repositorio `AWS_ACCOUNT_ID`, `AWS_REGION`, `AWS_ROLE_ARN`, `EKS_CLUSTER_NAME`, `FRONTEND_BUCKET` y `CLOUDFRONT_DISTRIBUTION_ID`.

El rol debe confiar en GitHub OIDC para el repositorio y rama exactos, con permisos mínimos de ECR, EKS, S3 y CloudFront. No guardar claves AWS permanentes en GitHub. Para que el despliegue a EKS funcione, el rol también debe estar autorizado en el clúster (EKS access entry/RBAC). Los valores se completarán cuando exista el repositorio AWS/GitHub aprobado. Configurar además `api_origin_domain_name` con el DNS del ALB para que CloudFront reenvíe `/api/*` a la API; hasta entonces solo estará publicado el contenido estático.

## Alarmas existentes en IaC

- CPU de RDS sobre 80% durante dos periodos de cinco minutos.
- Espacio libre de RDS por debajo de 2 GiB.
- Logs de auditoría/control del clúster EKS con retención de 30 días.
- SNS opcional: se requiere confirmar el email de la suscripción.

No se han creado dashboard, alarmas de disponibilidad de servicios, trazas distribuidas ni alarmas de presupuesto. Deben añadirse antes de una demostración evaluada si la rúbrica las exige.

## Limpieza

Cuando se autorice el despliegue, guardar evidencias, detener el pipeline y eliminar el clúster/recursos con un plan revisado. RDS tiene `deletion_protection = true`; desactivarla deliberadamente solo al limpiar y conservar snapshot únicamente si se acordó asumir su costo. Revisar la consola de AWS y la facturación después de destruir: snapshots, IPs, logs, imágenes, buckets y distribuciones pueden persistir o seguir generando cargos.
