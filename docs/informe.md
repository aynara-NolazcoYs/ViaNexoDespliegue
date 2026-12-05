# Despliegue de VíaNexo Transportes en Amazon EKS

Instituto: Completar

Carrera: Completar

Unidad didáctica: Orquestadores y Automatización de Software

Estudiante: Completar

Docente: Completar

Repositorio: VíaNexo Transportes en GitHub

Lugar y fecha: Cañete, 4 de diciembre de 2026

## Resumen ejecutivo

VíaNexo Transportes es una aplicación académica para consultar viajes y reservar asientos. El proyecto separa rutas y viajes, vehículos y disponibilidad, y reservas en tres microservicios independientes. Cada servicio utiliza su propio esquema de PostgreSQL y coordina las operaciones necesarias para evitar reservas duplicadas.

El entorno local se ejecutó con Docker Compose y el flujo completo fue comprobado: registrar vehículo, crear viaje, asignar vehículo, reservar asiento y cancelar la reserva. Para AWS se preparó una arquitectura con VPC, EKS, RDS PostgreSQL, ECR, S3, CloudFront, ALB, CloudWatch y SNS.

El diseño fue validado con Terraform y se generó un plan en `us-east-2` antes de crear infraestructura. El despliegue no se ha aplicado y todavía requiere aprobación explícita por el costo y los permisos reales de la cuenta.

## Cómo está organizada la aplicación

Las solicitudes del pasajero llegan al frontend publicado como archivos estáticos. Routes Service administra rutas y viajes; Fleet Service administra vehículos y controla cada asiento; Reservations Service valida el viaje y coordina la retención y liberación del asiento.

La infraestructura propuesta separa las cargas públicas y privadas. VPC contiene subredes públicas para entrada desde internet y subredes privadas para EKS y RDS. ECR conserva imágenes privadas con etiquetas inmutables. CloudFront entrega el frontend desde un bucket privado y el ALB recibe las llamadas a la API.

## Evidencias de la actividad

Las siguientes imágenes deben guardar las capturas reales con los nombres indicados. Hasta que los archivos existan en `docs/evidencias/`, las fases se consideran documentadas pero no evidenciadas.

### Fase uno. Cuenta, región y planificación

La cuenta AWS utilizada fue `536069280436` y el usuario identificado fue `admin-cli`. La región seleccionada fue `us-east-2`, donde ya está configurada la CLI.

Se obtuvo la IP pública administrativa y se configuró el acceso público de la API de EKS con un CIDR `/32`. Esta restricción evita exponer el endpoint a `0.0.0.0/0`.

![Identidad AWS](evidencias/fase-1-aws-caller-identity.png)

![Configuración regional](evidencias/fase-1-aws-region-config.png)

![IP pública y variables de Terraform](evidencias/fase-1-tfvars.png)

### Fase dos. Validación local

Docker Compose inició la base de datos y los tres microservicios con sus health checks. El frontend respondió por el puerto `8080` y las API por los puertos `3001`, `3002` y `3003`.

El flujo local creó el vehículo `DEMO-012498`, asignó cuatro asientos al viaje número `1`, confirmó la reserva número `1` y canceló la reserva liberando nuevamente todos los asientos.

![Servicios Docker Compose activos](evidencias/fase-2-docker-compose.png)

![Frontend local](evidencias/fase-2-front-end-local.png)

![Resultado del flujo punta a punta](evidencias/fase-2-flujo-integrado.png)

### Fase tres. Validación de Terraform

Los comandos `terraform fmt -check`, `terraform validate` y `terraform plan` validaron la configuración. Terraform produjo un plan de `82 to add, 0 to change, 0 to destroy` para crear el entorno `vianexo-dev` en `us-east-2`.

El plan incluye VPC, EKS, nodo administrado, RDS, ECR, S3, CloudFront, CloudWatch y recursos de red relacionados.

![Terraform validate](evidencias/fase-3-terraform-validate.png)

![Estado de Terraform sin diferencias](evidencias/fase-3-terraform-plan.png)

![Recursos principales del plan](evidencias/fase-3-plan-recursos.png)

### Fase cuatro. Estimación de costos

Se consultaron precios públicos de AWS para `us-east-2`. La estimación inicial incluye el plano de control de EKS, un nodo `t3.small`, RDS `db.t4g.micro`, NAT Gateway, ALB, registro de imágenes, almacenamiento y monitoreo.

Con todos los recursos activos durante un mes, la base inicial se estimó entre $170 y $200 USD. Esta cifra debe comprobarse con AWS Pricing Calculator y Cost Explorer antes de aplicar.

![Estimación de costos](evidencias/fase-4-costos.png)

### Fase cinco. Aplicación de infraestructura

Esta fase fue aplicada en `us-east-2` después de revisar el plan y confirmar la autorización de despliegue.

Al aplicarse, la evidencia deberá mostrar el inicio de la operación y el resultado final de Terraform.

![Confirmación de Terraform apply](evidencias/fase-5-apply-confirmacion.png)

![Resultado de Terraform apply](evidencias/fase-5-apply-resultados.png)

### Fase seis. Recursos AWS

Terraform creó el clúster `vianexo-dev`, la instancia RDS privada, los tres repositorios ECR y los recursos de distribución del frontend.

![Clúster EKS](evidencias/fase-6-eks-cluster.png)

![Instancia RDS](evidencias/fase-6-rds.png)

![Repositorios ECR](evidencias/fase-6-ecr.png)

![Distribución CloudFront](evidencias/fase-6-cloudfront-list.png)

![Detalle de CloudFront](evidencias/fase-6-cloudfront-detail.png)

![Bucket S3](evidencias/fase-6-s3.png)

![Salida de Terraform](evidencias/fase-5-terraform-output.png)

### Fase siete. Kubernetes y acceso público

El clúster `vianexo-dev` quedó activo y los recursos fueron preparados para el acceso administrativo. Los servicios internos del diseño usan nombres Kubernetes: `routes-service`, `fleet-service` y `reservations-service`.

![Nodos de EKS](evidencias/fase-7-kubectl-nodes.png)

![Pods y servicios](evidencias/fase-7-kubectl-pods.png)

![Ingress y ALB](evidencias/fase-7-ingress-alb.png)

### Fase ocho. Prueba funcional local

La prueba local reemplaza la prueba AWS no realizada. Se verificó desde el frontend de Docker Compose la consulta de viajes, el registro de vehículo, la selección de asiento, la reserva y la consulta del registro creado.

![Registro de vehículo](evidencias/fase-8-aws-vehicle.png)

![Creación de viaje](evidencias/fase-8-aws-trip.png)

![Reserva confirmada](evidencias/fase-8-aws-reservation.png)

### Fase nueve. Automatización y monitoreo

GitHub Actions ejecutó correctamente el flujo `validate` al recibir el push al repositorio. Los pasos validaron JavaScript, Docker Compose, las imágenes y el arranque local. El job `deploy` requiere variables AWS y permisos OIDC; su ejecución debe comprobarse antes de afirmar que las imágenes y el manifiesto fueron publicados en AWS.

CloudWatch contiene las alarmas RDS de CPU y almacenamiento, ambas en estado `OK`. La evidencia de automatización corresponde al flujo `validate` del push realizado al repositorio.

![Alarmas RDS](evidencias/fase-9-rds-alarms.png)

![Alarmas RDS en la consola](evidencias/fase-9-rds-alarms-console.png)

![GitHub Actions](evidencias/fase-9-actions-exitoso.png)

![Imágenes en ECR](evidencias/fase-9-ecr-images.png)

## Lo que aprendí

- Las credenciales productivas no deben almacenarse en archivos ni logs.
- Los microservicios deben mantener límites claros de propiedad de datos.
- La retención de asiento debe ser atómica para evitar duplicados.
- Terraform permite repetir y revisar infraestructura antes de aplicarla.
- El endpoint público de EKS debe limitarse a la IP administrativa.
- EKS, RDS y NAT generan cargos continuos y requieren una estrategia de limpieza.
- Las evidencias deben guardar resultados reales, fechas y nombres exactos de los recursos.

## Problemas encontrados

- La región inicial `us-east-1` recibió denegaciones explícitas de la política SCP de la organización para EC2 y EKS.
- El clúster mostrado como contexto local en `us-east-2` ya no existía en AWS, por lo que no se reutilizó.
- El plan inicial indicó 82 recursos nuevos y fue aplicado en `us-east-2` con autorización expresa.
- El informe se mantendrá sin capturas artificiales; cada imagen debe provenir de la consola, terminal o prueba real.
