# Control financiero – Guesty

Sistema de control financiero para reservas de renta corta (Airbnb, Booking, Vrbo y directas) con datos de Guesty. Todo en MXN.

- `backend/`: Laravel 12 + MySQL. Cliente de la API de Guesty, motor de neto por canal, API REST.
- `frontend/`: Next.js. Panel de resumen y reservas.
- `docker-compose.yml`: entorno local completo.

## Arranque

```bash
./setup.sh                      # primera vez: crea .env y se detiene
# edita .env con GUESTY_CLIENT_ID y GUESTY_CLIENT_SECRET
./setup.sh                      # levanta todo y corre migraciones
```

- API: http://localhost:8000
- Panel: http://localhost:3000

## Sincronizar reservas

```bash
docker compose exec app php artisan guesty:sync --from=2026-01-01
```

Sin `--from` usa `GUESTY_SYNC_FROM` (por defecto 2027-01-01). El scheduler repite la sincronización cada 15 minutos.

## Cómo se calcula el neto

Ver `backend/app/Services/Finance/NetCalculator.php`. Resumen:

| Canal | Neto esperado |
|---|---|
| Booking | `hostPayout` − comisión (`hostServiceFeeIncTax`) − comisión de cobro (`totalPaymentFees`) |
| Airbnb | `hostPayout` (ya viene neto); la comisión y su IVA se guardan para reportes |
| Vrbo y directas | `hostPayout` |

Si falta un dato la reserva se guarda con una advertencia y aparece como "Revisar".

## Pruebas

```bash
docker compose exec app php artisan test
```

Para probar con reservas reales:

```bash
docker compose exec app php artisan guesty:fetch BC-DrZ46p20A
docker compose exec app php artisan guesty:fetch HMJEQH8BH3
```

Los archivos quedan en `backend/tests/fixtures/guesty/` (sin datos del huésped) y las pruebas comparan contra el depósito real.

## Pendiente

- Autenticación y roles (admin y contador).
- Gastos, conciliación bancaria y facturación CFDI 4.0.
- Confirmar con el contador el tratamiento del IVA de Airbnb.
