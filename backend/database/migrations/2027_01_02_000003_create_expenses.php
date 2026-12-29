<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->date('expense_date')->index();
            $table->foreignId('category_id')->constrained('expense_categories')->restrictOnDelete();
            // Sin propiedad = gasto general de la operación.
            $table->foreignId('property_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('vendor_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('payer_id')->constrained('payers')->restrictOnDelete();
            $table->foreignId('payment_method_id')->nullable()->constrained()->nullOnDelete();
            $table->string('concept');
            $table->decimal('amount', 12, 2);
            $table->boolean('invoiced')->default(false);
            $table->string('invoice_folio', 64)->nullable();
            $table->text('notes')->nullable();

            // Gastos generados desde una plantilla recurrente (uno por periodo).
            $table->foreignId('recurring_expense_id')->nullable()->constrained()->nullOnDelete();
            $table->char('recurring_period', 7)->nullable(); // YYYY-MM
            $table->unique(['recurring_expense_id', 'recurring_period']);

            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->softDeletes();
            $table->timestamps();

            $table->index(['category_id', 'expense_date']);
            $table->index(['property_id', 'expense_date']);
        });

        Schema::create('expense_attachments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_id')->constrained()->cascadeOnDelete();
            $table->string('path');
            $table->string('original_name');
            $table->string('mime', 100);
            $table->unsignedInteger('size');
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('expense_attachments');
        Schema::dropIfExists('expenses');
    }
};
