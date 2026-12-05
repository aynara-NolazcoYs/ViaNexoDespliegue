# ADR-001: Arquitectura AWS para VíaNexo

- **Estado:** propuesta para práctica académica; no desplegada.
- **Fecha:** 2026-12-04.
- **Contexto:** demostrar tres microservicios de reservas en contenedores, una base de datos privada, automatización de entrega y monitoreo, manteniendo el gasto bajo control.

## Decisión

- Usar una VPC en dos zonas de disponibilidad, con subredes públicas para entrada y privadas para EKS/RDS.
- Ejecutar los tres microservicios y el frontend en Amazon EKS mediante un grupo administrado inicial de un nodo bajo demanda; permitir escalar hasta dos nodos.
- Usar Amazon RDS for PostgreSQL, sin acceso público, cifrado en reposo y credenciales maestras administradas por RDS/Secrets Manager.
- Separar los datos por esquemas y usuarios de servicio; las aplicaciones acceden solo a su propio esquema.
- Guardar imágenes inmutables en ECR; servir los archivos del frontend desde S3 privado con CloudFront y Origin Access Control.
- Centralizar logs del plano de control de EKS en CloudWatch y enviar alarmas básicas de RDS a SNS.
- Usar GitHub Actions para validar, construir imágenes y publicar; el despliegue depende de configurar OIDC/IAM y los valores del entorno.

## Alternativas consideradas

1. **Una instancia EC2 con Docker Compose:** menor costo y complejidad, pero no demuestra orquestación EKS ni escalado independiente.
2. **Una base de datos por microservicio:** mejor aislamiento, pero mayor costo y carga operativa para esta práctica. Se eligió una instancia RDS con esquemas/usuarios separados; no se permiten consultas cruzadas.
3. **Dos NAT Gateways:** más disponibilidad de salida, pero duplica el costo de NAT para la demostración. La propuesta usa uno; su pérdida interrumpe el egreso desde subredes privadas.
4. **RDS Multi-AZ y más nodos:** mejor disponibilidad, con costo mayor; se pospone para producción.

## Consecuencias y límites

- EKS, RDS, NAT Gateway, balanceadores, CloudFront y transferencia pueden generar cargos. No desplegar hasta revisar el estimador de AWS para la región/cuenta y obtener autorización expresa.
- La configuración de desarrollo no es una base para producción: una sola réplica y un nodo, RDS Single-AZ, sin WAF, dominio propio, alta disponibilidad ni recuperación ante desastres probada.
- El acceso público al endpoint de Kubernetes debe limitarse a la IP pública administrativa `/32`; el valor de ejemplo bloquea el acceso salvo que se cambie.
- El controlador AWS Load Balancer Controller, el secreto de base de datos de cada servicio y el bootstrap de roles/esquemas requieren preparación antes del primer despliegue; no se guardan secretos en Git.
- Terraform puede registrar en su state identificadores sensibles y metadatos de infraestructura. El state debe guardarse de forma privada y cifrada antes de uso compartido o despliegue.

## Costos: análisis pendiente

No se declara un monto estimado sin fijar región, horas de operación, tráfico, almacenamiento y precios vigentes. Antes del despliegue, registrar una estimación del AWS Pricing Calculator para EKS, EC2, NAT Gateway, RDS, ALB, ECR, CloudWatch, SNS, S3 y CloudFront. Etiquetar todos los recursos y destruirlos al acabar, previa eliminación intencional de la protección contra borrado de RDS.

## Verificación

La infraestructura se valida estáticamente con `terraform fmt -check`, `terraform init -backend=false` y `terraform validate`. Estos comandos no crean recursos. `terraform plan` solo se ejecutará después de configurar cuenta, región, variables y permisos; `terraform apply` requiere aprobación explícita aparte.
