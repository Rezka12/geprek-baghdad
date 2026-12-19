<?php

use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Validator;

Artisan::command('baghdad:user {email} {--name=} {--role=pemilik}', function () {
    $password = getenv('BAGHDAD_INITIAL_PASSWORD') ?: $this->secret('Kata sandi');
    $validator = Validator::make([
        'email' => strtolower($this->argument('email')),
        'name' => $this->option('name') ?: 'Pemilik',
        'role' => $this->option('role'),
        'password' => $password,
    ], [
        'email' => 'required|email|max:255|unique:users,email', 'name' => 'required|string|max:120',
        'role' => 'required|in:pemilik,dapur,kasir', 'password' => 'required|string|min:10|max:72',
    ]);
    if ($validator->fails()) {
        $this->error($validator->errors()->first());

        return 1;
    }
    User::create($validator->validated());
    $this->info('Akun dibuat.');

    return 0;
})->purpose('Membuat akun operasional lokal');
