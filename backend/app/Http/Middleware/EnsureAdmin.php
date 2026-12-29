<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/** Solo el administrador puede crear, editar o borrar. El contador consulta y exporta. */
class EnsureAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! $request->user()?->isAdmin()) {
            return response()->json(['message' => 'Tu rol solo permite consultar esta información.'], 403);
        }

        return $next($request);
    }
}
