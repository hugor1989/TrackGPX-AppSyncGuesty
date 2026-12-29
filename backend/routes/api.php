<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CatalogController;
use App\Http\Controllers\Api\ExpenseAttachmentController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\ExpenseSummaryController;
use App\Http\Controllers\Api\RecurringExpenseController;
use App\Http\Controllers\Api\ReservationController;
use App\Http\Controllers\Api\SummaryController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:6,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'me']);

    // Ingresos (lectura para admin y contador)
    Route::get('/summary', SummaryController::class);
    Route::get('/reservations', [ReservationController::class, 'index']);
    Route::get('/reservations/export', [ReservationController::class, 'export']);
    Route::get('/reservations/{reservation}', [ReservationController::class, 'show']);

    // Gastos: lectura para admin y contador
    Route::get('/lookups', [CatalogController::class, 'lookups']);
    Route::get('/catalogs/{catalog}', [CatalogController::class, 'index']);
    Route::get('/expenses', [ExpenseController::class, 'index']);
    Route::get('/expenses/export', [ExpenseController::class, 'export']);
    Route::get('/expenses/summary', ExpenseSummaryController::class);
    Route::get('/expenses/{expense}', [ExpenseController::class, 'show']);
    Route::get('/expense-attachments/{attachment}', [ExpenseAttachmentController::class, 'download']);
    Route::get('/recurring-expenses', [RecurringExpenseController::class, 'index']);

    // Gastos: captura y administración solo para admin
    Route::middleware('admin')->group(function () {
        Route::post('/expenses', [ExpenseController::class, 'store']);
        Route::put('/expenses/{expense}', [ExpenseController::class, 'update']);
        Route::delete('/expenses/{expense}', [ExpenseController::class, 'destroy']);
        Route::post('/expenses/{expense}/attachments', [ExpenseAttachmentController::class, 'store']);
        Route::delete('/expense-attachments/{attachment}', [ExpenseAttachmentController::class, 'destroy']);

        Route::post('/recurring-expenses', [RecurringExpenseController::class, 'store']);
        Route::post('/recurring-expenses/generate', [RecurringExpenseController::class, 'generate']);
        Route::put('/recurring-expenses/{recurring}', [RecurringExpenseController::class, 'update']);
        Route::delete('/recurring-expenses/{recurring}', [RecurringExpenseController::class, 'destroy']);

        Route::post('/catalogs/{catalog}', [CatalogController::class, 'store']);
        Route::put('/catalogs/{catalog}/{id}', [CatalogController::class, 'update'])->whereNumber('id');
        Route::delete('/catalogs/{catalog}/{id}', [CatalogController::class, 'destroy'])->whereNumber('id');
    });
});
