<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\ValidationException;

class AuthController
{
    public function login(Request $request)
    {
        abort_unless($request->hasSession(), 419, 'Muat ulang halaman untuk memulai sesi masuk.');
        $credentials = $request->validate(['username' => 'required|string|max:50', 'password' => 'required|string|max:72']);
        $credentials['username'] = strtolower(trim($credentials['username']));
        if (!Auth::attempt($credentials + ['active' => true])) {
            throw ValidationException::withMessages(['username' => 'Username atau password tidak sesuai.']);
        }
        $request->session()->regenerate();

        return $request->user()->only(['id', 'name', 'username', 'role', 'active']);
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->noContent();
    }
}
