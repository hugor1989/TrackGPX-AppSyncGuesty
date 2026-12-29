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

## Gastos

Módulo de gastos fijos y variables con catálogos (categorías, quién pagó, formas de pago, proveedores), gastos recurrentes, comprobantes adjuntos y utilidad por propiedad.

```bash
docker compose exec app php artisan migrate
docker compose exec app php artisan db:seed --class=ExpenseCatalogSeeder
docker compose restart app queue scheduler
```

- El seeder carga las categorías y formas de pago iniciales; se puede repetir sin duplicar.
- Los gastos recurrentes se generan solos cada día a las 6:00. Para forzarlo: `php artisan expenses:generate-recurring --month=2027-01`.
- El rol `admin` captura y administra; el rol `accountant` solo consulta y exporta.
- Los comprobantes se guardan en `backend/storage/app/private/expenses/` (PDF, JPG, PNG o XML, hasta 5 MB, 5 por gasto). Incluir esa carpeta en los respaldos.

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

- Conciliación bancaria, facturación CFDI 4.0 y reportes.
- Confirmar con el contador el tratamiento del IVA de Airbnb.
