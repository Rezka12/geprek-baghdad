<?php

use App\Models\User;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Validator;

Artisan::command('baghdad:user {username} {--name=} {--role=pemilik}', function () {
    $password = getenv('BAGHDAD_INITIAL_PASSWORD') ?: $this->secret('Password');
    $validator = Validator::make([
        'username' => strtolower($this->argument('username')),
        'name' => $this->option('name') ?: 'Pemilik',
        'role' => $this->option('role'),
        'password' => $password,
    ], [
        'username' => 'required|alpha_dash|max:50|unique:users,username', 'name' => 'required|string|max:120',
        'role' => 'required|in:pemilik,dapur,kasir', 'password' => 'required|string|min:10|max:72',
    ]);
    if ($validator->fails()) {
        $this->error($validator->errors()->first());

        return 1;
    }
    User::create($validator->validated());
    $this->info('Akun dibuat. Masuk dengan username '.$validator->validated()['username'].'.');

    return 0;
})->purpose('Membuat akun operasional lokal');
