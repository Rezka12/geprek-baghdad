<?php

namespace App\Http\Controllers;

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

class BackupController
{
    private const TABLES = ['users', 'ingredients', 'menus', 'recipes', 'operational_days', 'transactions', 'shopping_lists', 'shopping_items', 'corrections'];

    public function download()
    {
        $data = DB::transaction(function () {
            $tables = [];
            foreach (self::TABLES as $table) {
                $tables[$table] = DB::table($table)->get()->all();
            }

            return ['version' => 1, 'created_at' => now()->toIso8601String(), 'tables' => $tables];
        });
        $encrypted = Crypt::encryptString(json_encode($data, JSON_THROW_ON_ERROR));

        return response($encrypted, 200, [
            'Content-Type' => 'application/octet-stream', 'Cache-Control' => 'no-store',
            'Content-Disposition' => 'attachment; filename=ayam-baghdad-backup-'.now()->format('Ymd-His').'.baghdad',
        ]);
    }

    public function restore(Request $request)
    {
        $request->validate(['file' => 'required|file|max:20480', 'confirm' => 'accepted', 'password' => 'required|current_password']);
        try {
            $payload = json_decode(Crypt::decryptString($request->file('file')->get()), true, 512, JSON_THROW_ON_ERROR);
        } catch (DecryptException|\JsonException) {
            abort(422, 'Berkas cadangan tidak valid atau menggunakan kunci aplikasi lain.');
        }
        abort_unless(($payload['version'] ?? null) === 1 && array_keys($payload['tables'] ?? []) === self::TABLES, 422, 'Format cadangan tidak didukung.');
        $tables = $payload['tables'];
        abort_unless(collect($tables['users'])->contains(fn ($user) => $user['role'] === 'pemilik' && $user['active']), 422, 'Cadangan harus memuat akun pemilik aktif.');
        DB::transaction(function () use ($tables) {
            DB::table('users')->lockForUpdate()->get(['id']);
            foreach (array_reverse(self::TABLES) as $table) {
                DB::table($table)->delete();
            }
            foreach (self::TABLES as $table) {
                foreach (array_chunk($tables[$table], 100) as $rows) {
                    DB::table($table)->insert($rows);
                }
            }
            // Cadangan lama belum memiliki username: isi dari bagian depan email.
            foreach (DB::table('users')->whereNull('username')->get(['id', 'email']) as $user) {
                $base = strtolower(preg_replace('/[^a-zA-Z0-9_.]/', '', explode('@', (string) $user->email)[0])) ?: 'pengguna';
                $taken = DB::table('users')->where('username', $base)->exists();
                DB::table('users')->where('id', $user->id)->update(['username' => $taken ? $base.$user->id : $base]);
            }
            DB::table('sessions')->delete();
            DB::table('password_reset_tokens')->delete();
        }, 3);
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
