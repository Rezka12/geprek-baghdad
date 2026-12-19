<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BackupController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\PlanningController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\TransactionController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('health', fn () => ['status' => 'ok']);
Route::post('login', [AuthController::class, 'login'])->middleware('throttle:8,1');

Route::middleware('auth:sanctum')->group(function () {
    Route::post('logout', [AuthController::class, 'logout']);

    Route::middleware('role')->group(function () {
        Route::get('me', fn (Request $request) => $request->user()->only(['id', 'name', 'username', 'role', 'active']));
        Route::get('dashboard', [PlanningController::class, 'dashboard']);
        Route::get('transactions', [TransactionController::class, 'index']);
        Route::post('transactions', [TransactionController::class, 'store']);
    });
    Route::middleware('role:pemilik,dapur')->group(function () {
        Route::get('ingredients', [CatalogController::class, 'ingredients']);
        Route::post('ingredients', [CatalogController::class, 'ingredient']);
        Route::put('ingredients/{id}', [CatalogController::class, 'ingredient'])->whereNumber('id');
        Route::get('inventory', [PlanningController::class, 'inventory']);
        Route::get('summary', [PlanningController::class, 'summary']);
    });
    Route::get('sales-menus', [CatalogController::class, 'salesMenus'])->middleware('role:pemilik,kasir');
    Route::middleware('role:pemilik')->group(function () {
        Route::get('menus', [CatalogController::class, 'menus']);
        Route::post('menus', [CatalogController::class, 'menu']);
        Route::put('menus/{id}', [CatalogController::class, 'menu'])->whereNumber('id');
        Route::get('users', [CatalogController::class, 'users']);
        Route::post('users', [CatalogController::class, 'user']);
        Route::put('users/{id}', [CatalogController::class, 'user'])->whereNumber('id');
        Route::put('condition', [PlanningController::class, 'condition']);
        Route::get('shopping', [PlanningController::class, 'shopping']);
        Route::put('shopping', [PlanningController::class, 'approve']);
        Route::get('corrections', [TransactionController::class, 'corrections']);
        Route::get('correctable', [TransactionController::class, 'correctable']);
        Route::patch('transactions/{id}', [TransactionController::class, 'correct'])->whereUuid('id');
        Route::get('reports', [ReportController::class, 'index']);
        Route::get('reports/export/{format}', [ReportController::class, 'export'])->whereIn('format', ['pdf', 'xlsx']);
        Route::get('backup', [BackupController::class, 'download']);
        Route::post('backup/restore', [BackupController::class, 'restore']);
    });
});
