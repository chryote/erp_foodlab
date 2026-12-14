<?php

namespace App\Models;

use App\Support\UsernameGenerator;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, HasRoles, Notifiable;

    public const DEFAULT_EMPLOYEE_PASSWORD = '123456789';

    public const SUPERADMIN_ROLE = 'superadmin';

    protected $guard_name = 'web';

    protected $fillable = [
        'name',
        'username',
        'email',
        'password',
        'email_verified_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected static function booted(): void
    {
        static::creating(function (User $user): void {
            if (is_string($user->username) && trim($user->username) !== '') {
                $user->username = UsernameGenerator::normalize($user->username);

                return;
            }

            $source = trim((string) ($user->name ?? ''));
            if ($source === '') {
                $source = trim((string) ($user->email ?? ''));
            }

            $user->username = UsernameGenerator::generateUnique($source);
        });
    }

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function employee(): HasOne
    {
        return $this->hasOne(Employee::class, 'user_id');
    }

    public function capitalCompanies(): HasMany
    {
        return $this->hasMany(CapitalCompany::class, 'user_id');
    }

    public function approvedPayrollRuns(): HasMany
    {
        return $this->hasMany(PayrollRun::class, 'approved_by');
    }
}
