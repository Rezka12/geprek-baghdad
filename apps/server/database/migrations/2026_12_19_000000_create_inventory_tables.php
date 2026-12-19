<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ingredients', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120)->unique();
            $table->string('unit', 30);
            $table->decimal('purchase_step', 12, 3)->default(1);
            $table->boolean('active')->default(true);
            $table->timestamps();
        });
        Schema::create('menus', function (Blueprint $table) {
            $table->id();
            $table->string('name', 120)->unique();
            $table->string('description', 200)->nullable();
            $table->boolean('active')->default(true);
            $table->boolean('recipe_validated')->default(false);
            $table->timestamps();
        });
        Schema::create('recipes', function (Blueprint $table) {
            $table->foreignId('menu_id')->constrained()->cascadeOnDelete();
            $table->foreignId('ingredient_id')->constrained();
            $table->decimal('quantity', 12, 3);
            $table->primary(['menu_id', 'ingredient_id']);
        });
        Schema::create('operational_days', function (Blueprint $table) {
            $table->date('date')->primary();
            $table->string('condition', 12)->nullable();
        });
        Schema::create('transactions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->foreignId('user_id')->constrained();
            $table->date('date');
            $table->string('type', 16);
            $table->foreignId('ingredient_id')->nullable()->constrained();
            $table->foreignId('menu_id')->nullable()->constrained();
            $table->decimal('quantity', 12, 3)->nullable();
            $table->decimal('unit_price', 14, 2)->nullable();
            $table->decimal('expected_quantity', 16, 3)->nullable();
            $table->time('sold_out_at')->nullable();
            $table->string('variant', 100)->nullable();
            $table->string('reason', 100)->nullable();
            $table->string('note', 500)->nullable();
            $table->json('recipe_snapshot')->nullable();
            $table->timestamps();
            $table->index(['date', 'type']);
            $table->index(['ingredient_id', 'type', 'date']);
        });
        Schema::create('shopping_lists', function (Blueprint $table) {
            $table->id();
            $table->date('date')->unique();
            $table->string('condition', 12);
            $table->foreignId('user_id')->constrained();
            $table->timestamps();
        });
        Schema::create('shopping_items', function (Blueprint $table) {
            $table->foreignId('shopping_list_id')->constrained()->cascadeOnDelete();
            $table->foreignId('ingredient_id')->constrained();
            $table->decimal('quantity', 12, 3);
            $table->primary(['shopping_list_id', 'ingredient_id']);
        });
        Schema::create('corrections', function (Blueprint $table) {
            $table->id();
            $table->foreignUuid('transaction_id')->constrained();
            $table->foreignId('user_id')->constrained();
            $table->json('before');
            $table->json('after');
            $table->string('reason', 500);
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        foreach (['corrections', 'shopping_items', 'shopping_lists', 'transactions', 'operational_days', 'recipes', 'menus', 'ingredients'] as $table) {
            Schema::dropIfExists($table);
        }
    }
};
