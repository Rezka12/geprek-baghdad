<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('username', 50)->nullable()->unique()->after('name');
        });
        Schema::table('users', function (Blueprint $table) {
            $table->string('email')->nullable()->change();
        });
        foreach (DB::table('users')->whereNull('username')->get(['id', 'email']) as $user) {
            DB::table('users')->where('id', $user->id)->update(['username' => self::username($user->email, $user->id)]);
        }

        Schema::table('transactions', function (Blueprint $table) {
            $table->time('time')->nullable();
            $table->string('session', 10)->nullable();
            $table->string('place', 100)->nullable();
            $table->uuid('corrects_id')->nullable()->index();
        });
        Schema::table('corrections', function (Blueprint $table) {
            $table->uuid('reversal_id')->nullable();
        });
    }

    public static function username(?string $email, int $id): string
    {
        $base = strtolower(preg_replace('/[^a-zA-Z0-9_.]/', '', explode('@', (string) $email)[0])) ?: 'pengguna';
        $name = $base;
        while (DB::table('users')->where('username', $name)->where('id', '<>', $id)->exists()) {
            $name = $base.$id;
        }

        return $name;
    }

    public function down(): void
    {
        Schema::table('corrections', fn (Blueprint $table) => $table->dropColumn('reversal_id'));
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropIndex(['corrects_id']);
            $table->dropColumn(['time', 'session', 'place', 'corrects_id']);
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['username']);
            $table->dropColumn('username');
        });
    }
};
