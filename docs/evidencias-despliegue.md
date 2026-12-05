# Evidencias del despliegue AWS

## Configuración objetivo

- Cuenta AWS: `536069280436`
- Región: `us-east-2`
- Entorno: `dev`
- Nombre del clúster previsto: `vianexo-dev`
- IP administrativa registrada: `209.61.73.142/32`
- Estado actual: infraestructura validada y planificada; no aplicada
- Informe académico principal: [`informe.md`](../informe.md)
- Informe PDF anterior: [`informe-vianexo.pdf`](evidencias/informe-vianexo.pdf)

## Estimación inicial de costos

Precios públicos consultados para `us-east-2`; pueden variar y no incluyen impuestos ni descuentos.

| Componente | Base mensual aproximada | Observación |
|---|---:|---|
| EKS | $73 | $0.10 por hora del plano de control |
| EC2 `t3.small` | $15 | Un nodo deseado; $0.0208 por hora |
| RDS PostgreSQL `db.t4g.micro`, 20 GB gp3 | $23-35 | Instancia Single-AZ y almacenamiento; estimación conservadora |
| NAT Gateway | $33 | $0.045 por hora más $0.045 por GB procesado |
| ALB | $20-30 | $0.0225 por hora más LCUs y tráfico |
| CloudFront | Bajo | Depende casi totalmente del tráfico público |
| ECR, S3 y CloudWatch | $5-15 | Depende de imágenes, logs y métricas retenidas |

Estimación conservadora inicial: **$170-200 USD por mes** si todos los recursos permanecen activos las 24 horas. Una demostración breve puede costar considerablemente menos, pero el clúster, RDS y NAT siguen facturando mientras existan.

Esta estimación no sustituye AWS Pricing Calculator ni AWS Cost Explorer. Confirmar la cifra exacta antes de aplicar y destruir los recursos al terminar.

## Capturas pendientes

El informe PDF actual ya incluye todas las fases y marcadores de captura. Sustituir cada marcador por su PNG correspondiente sin cambiar el diseño general.

Guardar las imágenes obtenidas con `Cmd + Shift + 4` dentro de `docs/evidencias/` usando los nombres indicados. No renombrar en mayúsculas ni conservar datos sensibles visibles.

### Pre-requisitos locales

1. `01-terraform-version.png`: salida de `terraform version`.
2. `02-terraform-validate.png`: mensaje `Success! The configuration is valid.`
3. `03-aws-caller-identity.png`: identidad de AWS con la cuenta `536069280436`.
4. `04-aws-region-config.png`: configuración regional en `us-east-2`.
5. `05-public-ip.png`: salida de `curl -fsS https://checkip.amazonaws.com`.
6. `06-tfvars-safe.png`: archivo de variables con la IP real, sin contraseñas ni secretos.

### Plan de Terraform

7. `07-terraform-plan-summary.png`: resumen final del plan.
8. `08-terraform-plan-resources.png`: recursos principales, especialmente VPC, EKS, RDS, ECR, S3 y CloudFront.

El plan actual indica: `82 to add, 0 to change, 0 to destroy`.

### Aplicación de infraestructura

9. `09-terraform-apply-confirmation.png`: confirmación y comienzo de `terraform apply`.
10. `10-terraform-apply-output.png`: finalización y mensajes de salida de Terraform.
11. `11-eks-cluster-console.png`: clúster `vianexo-dev` activo en AWS EKS.
12. `12-rds-console.png`: instancia RDS privada creada y disponible.
13. `13-ecr-repositories.png`: tres repositorios ECR creados.
14. `14-s3-cloudfront.png`: bucket frontend y distribución CloudFront creados.

### Kubernetes

15. `15-kubectl-nodes.png`: nodos EKS visibles y en estado `Ready`.
16. `16-kubectl-pods.png`: despliegues y pods saludables en el namespace `vianexo`.
17. `17-kubectl-ingress.png`: Ingress y DNS del ALB.
18. `18-aws-load-balancer.png`: ALB creado en la consola EC2.

### CI/CD

19. `19-github-actions-variables.png`: variables AWS configuradas en GitHub Actions.
20. `20-github-actions-run.png`: ejecución de validación y despliegue aprobada.
21. `21-ecr-images.png`: imágenes con el commit SHA publicado en ECR.
22. `22-cloudfront-invalidation.png`: invalidación completada en CloudFront.

### Prueba funcional AWS

23. `23-cloudfront-url.png`: aplicación accesible mediante CloudFront.
24. `24-aws-vehicle.png`: registro de un vehículo desde la aplicación desplegada.
25. `25-aws-trip.png`: viaje creado y vehículo asignado.
26. `26-aws-reservation.png`: reserva confirmada.
27. `27-aws-cancel.png`: reserva cancelada y asiento liberado.

### Monitoreo y limpieza

28. `28-cloudwatch-logs.png`: logs del clúster o control plane visibles.
29. `29-rds-alarms.png`: alarmas de CPU y almacenamiento configuradas.
30. `30-cost-explorer.png`: estimación o uso de costos durante la demostración.
31. `31-destroy-plan.png`: plan de Terraform que elimina los recursos creados.
32. `32-destroy-output.png`: salida final de limpieza.

## Registro de ejecución

| Fecha | Acción | Resultado | Evidencia |
|---|---|---|---|
| 2026-12-04 | Identidad AWS | Cuenta `536069280436`, usuario `admin-cli` | Capturada; guardar como `03-aws-caller-identity.png` |
| 2026-12-04 | Región y variables Terraform | Región `us-east-2`, IP `209.61.73.142/32` | Capturada; guardar como `04-aws-region-config.png`, `05-public-ip.png`, `06-tfvars-safe.png` |
| 2026-12-04 | Terraform format y validate | Configuración válida | Capturada; guardar como `01-terraform-version.png` y `02-terraform-validate.png` |
| 2026-12-04 | Terraform plan en us-east-2 | `82 to add, 0 to change, 0 to destroy` | Capturada; guardar como `07-terraform-plan-summary.png` y `08-terraform-plan-resources.png` |
| 2026-12-04 | Aplicación local | Frontend disponible y flujo integrado probado | Guardar como `23-cloudfront-url.png` solo si se repite en AWS; localmente conservar `local-frontend.png` |
| 2026-12-04 | Informe PDF | Plantilla HTML convertida con Chrome a PDF | `evidencias/informe-vianexo.pdf` creado |
| Pendiente | Terraform apply | Pendiente aprobación | `09-terraform-apply-confirmation.png`, `10-terraform-apply-output.png` |
| Pendiente | Bootstrap RDS y secret Kubernetes | Pendiente | Pendiente |
| Pendiente | Publicación de frontend y servicios | Pendiente | `19-github-actions-variables.png`, `20-github-actions-run.png`, `21-ecr-images.png`, `22-cloudfront-invalidation.png` |
| Pendiente | Prueba punta a punta en AWS | Pendiente | `24-aws-vehicle.png`, `25-aws-trip.png`, `26-aws-reservation.png`, `27-aws-cancel.png` |
| Pendiente | Limpieza de recursos | Pendiente autorización | `31-destroy-plan.png`, `32-destroy-output.png` |
