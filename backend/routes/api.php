<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ReservationController;
use App\Http\Controllers\Api\SummaryController;
use Illuminate\Support\Facades\Route;

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:6,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', [AuthController::class, 'me']);

    Route::get('/summary', SummaryController::class);
    Route::get('/reservations', [ReservationController::class, 'index']);
    Route::get('/reservations/export', [ReservationController::class, 'export']);
    Route::get('/reservations/{reservation}', [ReservationController::class, 'show']);
});
