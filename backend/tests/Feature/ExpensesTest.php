<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Payer;
use App\Models\Property;
use App\Models\RecurringExpense;
use App\Models\User;
use App\Models\Vendor;
use App\Services\Expenses\RecurringExpenseGenerator;
use Database\Seeders\ExpenseCatalogSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ExpensesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(ExpenseCatalogSeeder::class);
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin']);
    }

    private function accountant(): User
    {
        return User::factory()->create(['role' => 'accountant']);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @return array<string, mixed>
     */
    private function payload(array $overrides = []): array
    {
        return array_merge([
            'expense_date' => '2027-01-15',
            'category_id' => ExpenseCategory::where('name', 'Limpieza')->value('id'),
            'payer_id' => Payer::where('name', 'Empresa')->value('id'),
            'concept' => 'Limpieza profunda',
            'amount' => '1250.50',
        ], $overrides);
    }

    public function test_los_catalogos_iniciales_existen_y_no_se_duplican(): void
    {
        $count = ExpenseCategory::count();
        $this->assertGreaterThan(10, $count);

        $this->seed(ExpenseCatalogSeeder::class);

        $this->assertSame($count, ExpenseCategory::count());
    }

    public function test_el_admin_captura_un_gasto(): void
    {
        $property = Property::create(['guesty_id' => 'p1', 'name' => 'ORQ 1']);

        $this->actingAs($this->admin())
            ->postJson('/api/expenses', $this->payload(['property_id' => $property->id, 'invoice_folio' => 'A-123']))
            ->assertCreated()
            ->assertJsonPath('data.amount', '1250.50')
            ->assertJsonPath('data.property', 'ORQ 1')
            ->assertJsonPath('data.invoiced', true)
            ->assertJsonPath('data.category_type', 'variable');

        $this->assertDatabaseCount('expenses', 1);
    }

    public function test_el_contador_solo_consulta(): void
    {
        $accountant = $this->accountant();
        $expense = Expense::create($this->payload());

        $this->actingAs($accountant)->getJson('/api/expenses?month=2027-01')->assertOk()->assertJsonPath('totals.count', 1);
        $this->actingAs($accountant)->postJson('/api/expenses', $this->payload())->assertForbidden();
        $this->actingAs($accountant)->putJson("/api/expenses/{$expense->id}", $this->payload())->assertForbidden();
        $this->actingAs($accountant)->deleteJson("/api/expenses/{$expense->id}")->assertForbidden();
        $this->actingAs($accountant)->postJson('/api/catalogs/vendors', ['name' => 'X'])->assertForbidden();
    }

    public function test_sin_sesion_no_hay_acceso(): void
    {
        $this->getJson('/api/expenses')->assertUnauthorized();
        $this->getJson('/api/lookups')->assertUnauthorized();
    }

    public function test_valida_los_datos_del_gasto(): void
    {
        $this->actingAs($this->admin());

        $this->postJson('/api/expenses', [])->assertUnprocessable()
            ->assertJsonValidationErrors(['expense_date', 'category_id', 'payer_id', 'concept', 'amount']);

        $this->postJson('/api/expenses', $this->payload(['amount' => 0]))
            ->assertUnprocessable()->assertJsonValidationErrors('amount');

        $this->postJson('/api/expenses', $this->payload(['amount' => '10.555']))
            ->assertUnprocessable()->assertJsonValidationErrors('amount');

        $this->postJson('/api/expenses', $this->payload(['amount' => -5]))
            ->assertUnprocessable()->assertJsonValidationErrors('amount');

        $this->postJson('/api/expenses', $this->payload(['expense_date' => '15/01/2027']))
            ->assertUnprocessable()->assertJsonValidationErrors('expense_date');

        $this->postJson('/api/expenses', $this->payload(['category_id' => 9999]))
            ->assertUnprocessable()->assertJsonValidationErrors('category_id');

        $this->postJson('/api/expenses', $this->payload(['concept' => str_repeat('a', 300)]))
            ->assertUnprocessable()->assertJsonValidationErrors('concept');
    }

    public function test_no_deja_elegir_un_catalogo_desactivado_pero_respeta_gastos_viejos(): void
    {
        $category = ExpenseCategory::where('name', 'Limpieza')->first();
        $expense = Expense::create($this->payload());
        $category->update(['active' => false]);

        $this->actingAs($this->admin());

        // Nuevo gasto con categoría desactivada: rechazado.
        $this->postJson('/api/expenses', $this->payload())->assertUnprocessable()->assertJsonValidationErrors('category_id');

        // Editar un gasto que ya la tenía: permitido.
        $this->putJson("/api/expenses/{$expense->id}", $this->payload(['concept' => 'Limpieza editada']))
            ->assertOk()->assertJsonPath('data.concept', 'Limpieza editada');
    }

    public function test_avisa_de_posibles_duplicados_y_permite_confirmar(): void
    {
        $this->actingAs($this->admin());
        $this->postJson('/api/expenses', $this->payload())->assertCreated();

        $this->postJson('/api/expenses', $this->payload())
            ->assertStatus(409)->assertJsonPath('code', 'possible_duplicate');

        $this->postJson('/api/expenses', $this->payload(['confirm_duplicate' => true]))->assertCreated();
        $this->assertDatabaseCount('expenses', 2);
    }

    public function test_editar_y_borrar_gasto(): void
    {
        $this->actingAs($this->admin());
        $id = $this->postJson('/api/expenses', $this->payload())->json('data.id');

        $this->putJson("/api/expenses/{$id}", $this->payload(['amount' => '999.00']))
            ->assertOk()->assertJsonPath('data.amount', '999.00');

        $this->deleteJson("/api/expenses/{$id}")->assertOk();
        $this->getJson('/api/expenses?month=2027-01')->assertJsonPath('totals.count', 0);
        $this->assertSoftDeleted('expenses', ['id' => $id]);
    }

    public function test_filtros_de_la_lista(): void
    {
        $property = Property::create(['guesty_id' => 'p1', 'name' => 'ORQ 1']);
        $luz = ExpenseCategory::where('name', 'Luz (CFE)')->value('id');

        Expense::create($this->payload(['property_id' => $property->id]));
        Expense::create($this->payload(['category_id' => $luz, 'concept' => 'Recibo de luz', 'amount' => '800']));
        Expense::create($this->payload(['expense_date' => '2027-02-10', 'concept' => 'Febrero']));

        $this->actingAs($this->accountant());

        $this->getJson('/api/expenses?month=2027-01')->assertJsonPath('totals.count', 2);
        $this->getJson('/api/expenses?month=all')->assertJsonPath('totals.count', 3);
        $this->getJson('/api/expenses?month=2027-01&type=fixed')->assertJsonPath('totals.count', 1);
        $this->getJson("/api/expenses?month=2027-01&property_id={$property->id}")->assertJsonPath('totals.count', 1);
        $this->getJson('/api/expenses?month=2027-01&property_id=none')->assertJsonPath('totals.count', 1);
        $this->getJson('/api/expenses?month=2027-01&q=luz')->assertJsonPath('totals.count', 1);
    }

    public function test_catalogos_alta_unicidad_y_borrado(): void
    {
        $this->actingAs($this->admin());

        $this->postJson('/api/catalogs/vendors', ['name' => 'Ferretería Centro', 'tax_id' => 'abc010101xy1'])
            ->assertCreated()->assertJsonPath('data.tax_id', 'ABC010101XY1');

        $this->postJson('/api/catalogs/vendors', ['name' => 'Ferretería Centro'])
            ->assertUnprocessable()->assertJsonValidationErrors('name');

        $this->postJson('/api/catalogs/vendors', ['name' => 'Otro', 'tax_id' => '123'])
            ->assertUnprocessable()->assertJsonValidationErrors('tax_id');

        $this->postJson('/api/catalogs/categories', ['name' => 'Jardinería', 'type' => 'raro'])
            ->assertUnprocessable()->assertJsonValidationErrors('type');

        $this->postJson('/api/catalogs/categories', ['name' => 'Jardinería', 'type' => 'variable'])->assertCreated();
        $this->postJson('/api/catalogs/payers', ['name' => 'Socio 1', 'kind' => 'partner'])->assertCreated();
        $this->postJson('/api/catalogs/nada', ['name' => 'X'])->assertNotFound();

        // Sin uso: se puede borrar. Con uso: 409 y se debe desactivar.
        $unused = Vendor::where('name', 'Ferretería Centro')->first();
        $this->deleteJson("/api/catalogs/vendors/{$unused->id}")->assertOk();

        $used = Payer::where('name', 'Empresa')->first();
        Expense::create($this->payload());
        $this->deleteJson("/api/catalogs/payers/{$used->id}")->assertStatus(409)->assertJsonPath('code', 'in_use');
        $this->putJson("/api/catalogs/payers/{$used->id}", ['name' => 'Empresa', 'kind' => 'company', 'active' => false])
            ->assertOk()->assertJsonPath('data.active', false);
    }

    public function test_lookups_entrega_todos_los_catalogos(): void
    {
        Property::create(['guesty_id' => 'p1', 'name' => 'ORQ 1']);

        $this->actingAs($this->accountant())->getJson('/api/lookups')
            ->assertOk()
            ->assertJsonStructure(['categories', 'payers', 'payment_methods', 'vendors', 'properties'])
            ->assertJsonCount(1, 'properties');
    }

    public function test_adjuntos_validan_tipo_tamano_y_cantidad(): void
    {
        Storage::fake('local');
        $this->actingAs($this->admin());
        $expense = Expense::create($this->payload());

        $this->postJson("/api/expenses/{$expense->id}/attachments", ['file' => UploadedFile::fake()->create('factura.pdf', 100, 'application/pdf')])
            ->assertCreated()->assertJsonPath('data.name', 'factura.pdf');

        $this->postJson("/api/expenses/{$expense->id}/attachments", ['file' => UploadedFile::fake()->create('virus.exe', 10)])
            ->assertUnprocessable()->assertJsonValidationErrors('file');

        $this->postJson("/api/expenses/{$expense->id}/attachments", ['file' => UploadedFile::fake()->create('grande.pdf', 6000, 'application/pdf')])
            ->assertUnprocessable()->assertJsonValidationErrors('file');

        for ($i = 0; $i < 4; $i++) {
            $this->postJson("/api/expenses/{$expense->id}/attachments", ['file' => UploadedFile::fake()->create("f{$i}.pdf", 10, 'application/pdf')])->assertCreated();
        }
        $this->postJson("/api/expenses/{$expense->id}/attachments", ['file' => UploadedFile::fake()->create('sexto.pdf', 10, 'application/pdf')])
            ->assertUnprocessable();

        $attachment = $expense->attachments()->first();
        $this->get("/api/expense-attachments/{$attachment->id}")->assertOk();
        $this->deleteJson("/api/expense-attachments/{$attachment->id}")->assertOk();
        Storage::disk('local')->assertMissing($attachment->path);
    }

    public function test_el_contador_descarga_pero_no_sube_adjuntos(): void
    {
        Storage::fake('local');
        $expense = Expense::create($this->payload());
        $attachment = $expense->attachments()->create([
            'path' => 'expenses/1/x.pdf', 'original_name' => 'x.pdf', 'mime' => 'application/pdf', 'size' => 1,
        ]);
        Storage::disk('local')->put('expenses/1/x.pdf', 'contenido');

        $this->actingAs($this->accountant());
        $this->get("/api/expense-attachments/{$attachment->id}")->assertOk();
        $this->postJson("/api/expenses/{$expense->id}/attachments", ['file' => UploadedFile::fake()->create('a.pdf', 10, 'application/pdf')])
            ->assertForbidden();
    }

    public function test_gastos_recurrentes_se_generan_una_sola_vez_por_mes(): void
    {
        $template = RecurringExpense::create([
            'category_id' => ExpenseCategory::where('name', 'Renta o arrendamiento')->value('id'),
            'payer_id' => Payer::where('name', 'Empresa')->value('id'),
            'concept' => 'Renta oficina',
            'amount' => '15000.00',
            'day_of_month' => 31,
            'starts_on' => '2027-01-01',
        ]);
        $generator = app(RecurringExpenseGenerator::class);

        $this->assertSame(1, $generator->generate('2027-02'));
        $this->assertSame(0, $generator->generate('2027-02'), 'No debe duplicar');
        $this->assertSame('2027-02-28', Expense::first()->expense_date->toDateString(), 'Febrero usa el último día');

        // Si se borra el gasto generado, no se vuelve a crear.
        Expense::first()->delete();
        $this->assertSame(0, $generator->generate('2027-02'));

        // Respeta inicio, fin y activo.
        $this->assertSame(0, $generator->generate('2026-12'));
        $template->update(['ends_on' => '2027-03-31']);
        $this->assertSame(1, $generator->generate('2027-03'));
        $this->assertSame(0, $generator->generate('2027-04'));
        $template->update(['ends_on' => null, 'active' => false]);
        $this->assertSame(0, $generator->generate('2027-05'));
    }

    public function test_api_de_recurrentes_valida_y_genera(): void
    {
        $this->actingAs($this->admin());

        $this->postJson('/api/recurring-expenses', [])->assertUnprocessable()
            ->assertJsonValidationErrors(['category_id', 'payer_id', 'concept', 'amount', 'day_of_month', 'starts_on']);

        $this->postJson('/api/recurring-expenses', [
            'category_id' => ExpenseCategory::where('name', 'Internet y telefonía')->value('id'),
            'payer_id' => Payer::where('name', 'Empresa')->value('id'),
            'concept' => 'Internet',
            'amount' => '899',
            'day_of_month' => 32,
            'starts_on' => '2027-01-01',
        ])->assertUnprocessable()->assertJsonValidationErrors('day_of_month');

        $this->postJson('/api/recurring-expenses', [
            'category_id' => ExpenseCategory::where('name', 'Internet y telefonía')->value('id'),
            'payer_id' => Payer::where('name', 'Empresa')->value('id'),
            'concept' => 'Internet',
            'amount' => '899',
            'day_of_month' => 5,
            'starts_on' => '2027-01-01',
            'ends_on' => '2026-12-01',
        ])->assertUnprocessable()->assertJsonValidationErrors('ends_on');

        $this->postJson('/api/recurring-expenses', [
            'category_id' => ExpenseCategory::where('name', 'Internet y telefonía')->value('id'),
            'payer_id' => Payer::where('name', 'Empresa')->value('id'),
            'concept' => 'Internet',
            'amount' => '899',
            'day_of_month' => 5,
            'starts_on' => '2027-01-01',
        ])->assertCreated();

        $this->postJson('/api/recurring-expenses/generate', ['month' => '2027-01'])
            ->assertOk()->assertJsonPath('created', 1);
        $this->postJson('/api/recurring-expenses/generate', ['month' => '2027-01'])
            ->assertOk()->assertJsonPath('created', 0);
    }

    public function test_resumen_de_gastos(): void
    {
        $property = Property::create(['guesty_id' => 'p1', 'name' => 'ORQ 1']);
        $luz = ExpenseCategory::where('name', 'Luz (CFE)')->value('id');

        Expense::create($this->payload(['property_id' => $property->id, 'amount' => '1000', 'invoiced' => true]));
        Expense::create($this->payload(['category_id' => $luz, 'amount' => '500', 'concept' => 'Luz']));

        $this->actingAs($this->accountant())->getJson('/api/expenses/summary?month=2027-01')
            ->assertOk()
            ->assertJsonPath('totals.total', '1500.00')
            ->assertJsonPath('totals.fixed', '500.00')
            ->assertJsonPath('totals.variable', '1000.00')
            ->assertJsonPath('totals.invoiced', '1000.00')
            ->assertJsonPath('totals.not_invoiced', '500.00')
            ->assertJsonCount(2, 'by_category')
            ->assertJsonPath('by_month.0.total', '1500.00');
    }

    public function test_el_resumen_general_incluye_gastos_y_utilidad(): void
    {
        $property = Property::create(['guesty_id' => 'p1', 'name' => 'ORQ 1']);

        app(\App\Services\Guesty\ReservationSync::class)->store([
            '_id' => 'g1',
            'confirmationCode' => 'GY-1',
            'status' => 'confirmed',
            'source' => 'manual',
            'listingId' => 'p1',
            'checkInDateLocalized' => '2027-01-10',
            'nightsCount' => 2,
            'money' => ['currency' => 'MXN', 'hostPayout' => 5000],
        ]);
        Expense::create($this->payload(['property_id' => $property->id, 'amount' => '1200']));
        Expense::create($this->payload(['amount' => '300', 'concept' => 'Gasto general']));

        $this->actingAs($this->accountant())->getJson('/api/summary?month=2027-01')
            ->assertOk()
            ->assertJsonPath('totals.expenses', '1500.00')
            ->assertJsonPath('totals.profit', '3500.00')
            ->assertJsonPath('totals.unassigned_expenses', '300.00')
            ->assertJsonPath('by_property.0.expenses', '1200.00')
            ->assertJsonPath('by_property.0.profit', '3800.00')
            ->assertJsonPath('by_month.0.expenses', '1500.00');
    }

    public function test_exporta_gastos_a_csv(): void
    {
        Expense::create($this->payload(['concept' => 'Pintura de sala']));

        $response = $this->actingAs($this->accountant())->get('/api/expenses/export?month=2027-01');

        $response->assertOk();
        $csv = $response->streamedContent();
        $this->assertStringContainsString('Concepto', $csv);
        $this->assertStringContainsString('Pintura de sala', $csv);
        $this->assertStringContainsString('1250.50', $csv);
    }
}
