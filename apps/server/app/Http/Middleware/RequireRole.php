<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class RequireRole
{
    public function handle(Request $request, Closure $next, string ...$roles): mixed
    {
        $user = $request->user();
        abort_unless($user && $user->active && (!$roles || in_array($user->role, $roles, true)), 403, 'Akses tidak tersedia untuk akun ini.');

        return $next($request);
    }
}
