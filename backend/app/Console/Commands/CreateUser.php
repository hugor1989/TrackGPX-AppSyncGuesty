<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;

class CreateUser extends Command
{
    protected $signature = 'user:create
        {email : Correo de acceso}
        {name : Nombre completo}
        {--role=admin : admin o accountant}
        {--password= : Contraseña (si se omite se pide por consola)}';

    protected $description = 'Crea un usuario del panel';

    public function handle(): int
    {
        $password = $this->option('password') ?: $this->secret('Contraseña (mínimo 10 caracteres)');

        $validator = Validator::make([
            'email' => $this->argument('email'),
            'name' => $this->argument('name'),
            'role' => $this->option('role'),
            'password' => $password,
        ], [
            'email' => ['required', 'email', 'unique:users,email'],
            'name' => ['required', 'string', 'max:255'],
            'role' => ['required', 'in:'.User::ROLE_ADMIN.','.User::ROLE_ACCOUNTANT],
            'password' => ['required', 'string', 'min:10'],
        ]);

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        User::create($validator->validated());

        $this->info("Usuario {$this->argument('email')} creado como {$this->option('role')}.");

        return self::SUCCESS;
    }
}
