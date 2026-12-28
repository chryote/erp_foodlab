<?php

namespace Tests;

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Pest\Arch\Repositories\ObjectsRepository;
use Pest\Arch\Support\UserDefinedFunctions;
use PHPUnit\Architecture\Builders\BuildFromTest;
use ReflectionProperty;

abstract class TestCase extends BaseTestCase
{
    public static function tearDownAfterClass(): void
    {
        self::clearPestArchCache();

        parent::tearDownAfterClass();
    }

    /**
     * Releases Pest Arch's static AST/object caches after each test file finishes
     * so subsequent DB-heavy tests (e.g., WilayahSeeder) retain full memory headroom.
     */
    private static function clearPestArchCache(): void
    {
        $cleared = false;

        foreach ([
            [ObjectsRepository::class, 'instance'],
            [UserDefinedFunctions::class, 'functions'],
            [BuildFromTest::class, 'layer'],
        ] as [$class, $property]) {
            if (! class_exists($class, false)) {
                continue;
            }

            $ref = new ReflectionProperty($class, $property);
            if ($ref->getValue() !== null) {
                $ref->setValue(null, null);
                $cleared = true;
            }
        }

        if ($cleared) {
            gc_collect_cycles();
            gc_mem_caches();
        }
    }

    public function createApplication(): Application
    {
        $overrides = [
            'APP_ENV' => 'testing',
            'DB_CONNECTION' => 'sqlite',
            'DB_DATABASE' => ':memory:',
            'CACHE_STORE' => 'array',
            'SESSION_DRIVER' => 'array',
            'QUEUE_CONNECTION' => 'sync',
            'SCOUT_DRIVER' => 'null',
            'SCOUT_QUEUE' => 'false',
            'POS_SYNC_ENABLED' => 'false',
        ];

        foreach ($overrides as $key => $value) {
            putenv("{$key}={$value}");
            $_ENV[$key] = $value;
            $_SERVER[$key] = $value;
        }

        return parent::createApplication();
    }
}
