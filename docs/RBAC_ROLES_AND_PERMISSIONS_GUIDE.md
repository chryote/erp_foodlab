# Roles & Permissions (RBAC) Developer Guide

This guide explains how **Spatie Laravel Permission** works in ERP FoodLab and provides step-by-step instructions (suitable for beginners) on how to add **new roles**, **new permissions**, **new menus**, or **new modules/endpoints** across both the **Laravel backend** and **React frontend** (focused on `DashboardFlowSimulator`).

---

## 1. How the System Works (Big Picture)

Think of access control as three connected layers:

```
User (e.g. Employee) ──has──▶ Role(s) (e.g. "staff", "cfo", "superadmin")
                                  │
                                  ▼ has
                            Permission(s) (e.g. "menu.cfo.item_operasional")
                                  │
          ┌───────────────────────┴───────────────────────┐
          ▼                                               ▼
   Backend API Routes                         Frontend UI (DashboardFlowSimulator)
   (403 Forbidden if missing)                 (Hides unpermitted cards, menus & modals)
```

### Key Rules in This Project
1. **Every Employee Gets a User Account Automatically:**
   - When an employee is created (`POST /api/v1/modules/cho/employees`), `SyncEmployeeUserAction` creates/links a `User` row (`employees.user_id`) with default password **`123456789`** and assigns the default **`staff`** role.
   - Updating an employee's `name` or `email` keeps the linked `User` in sync.
   - Soft-deleting an employee revokes its Sanctum tokens and blocks login.
2. **`superadmin` Role Privileges:**
   - The `superadmin` role bypasses all permission checks via `Gate::before` in `backend/app/Providers/AppServiceProvider.php`.
   - **Only `superadmin`** can change or reset user passwords (`PUT /api/v1/modules/cho/users/{user}/password` or `password` field on user updates) and assign/remove the `superadmin` role.
   - The `superadmin` role cannot be renamed or deleted.
3. **Permission Naming Convention:**
   - Every permission follows `menu.<module_lowercase>.<menu_lowercase>` (for example `menu.cfo.perusahaan`, `menu.cho.kelola_user`, `menu.cmo.paket_usaha`).
4. **Performance Caching (`UserAuthzCache`):**
   - `backend/app/Support/UserAuthzCache.php` caches each user's resolved roles and permissions in Laravel Cache so repeated requests run with **0 extra SQL queries**.
   - Updating roles or permissions through `ChoRoleService` or `ChoUserService` automatically invalidates the cache (`UserAuthzCache::bumpVersion()` / `forgetForUser()`).

---

## 2. File Map (Where Everything Lives)

### Backend (`backend/`)
| Purpose | File |
| :--- | :--- |
| Canonical list of all permissions | `app/Enums/MenuPermission.php` |
| `User` model (`HasRoles`, default password constant) | `app/Models/User.php` |
| `Employee` model (`user_id` relation) | `app/Models/Employee.php` |
| Zero-query authz cache helper | `app/Support/UserAuthzCache.php` |
| `Gate::before` superadmin & permission resolver | `app/Providers/AppServiceProvider.php` |
| Spatie middleware aliases (`role`, `permission`, `role_or_permission`) | `bootstrap/app.php` |
| Auth guard config (`sanctum` provider = `users`) | `config/auth.php` |
| Spatie permission config (`guard_name = 'web'`) | `config/permission.php` |
| CHO User CRUD & password change service | `app/Modules/CHO/Services/ChoUserService.php` |
| CHO Role & Permission CRUD service | `app/Modules/CHO/Services/ChoRoleService.php` |
| Employee ↔ User auto-provisioning action | `app/Modules/CHO/Actions/SyncEmployeeUserAction.php` |
| Controller permission/role enforcement | `app/Modules/<MOD>/Controllers/*Controller.php` (`HasMiddleware`) |
| Default roles & permissions seeder | `database/seeders/PermissionSeeder.php` |
| Full database seeder | `database/seeders/DatabaseSeeder.php` |
| Test helpers (`actingAsErpUser`, `actingAsErpUserWithRole`) | `tests/Pest.php` |
| RBAC feature tests | `tests/Feature/ChoManajemenUserRbacTest.php` |

### Frontend (`frontend/src/`)
| Purpose | File |
| :--- | :--- |
| Permission helpers & direct route slug checks | `lib/permissions.ts` |
| Menu items + inline `permission` metadata | `modules/<MOD>/<Mod>ModuleCard.tsx`, `components/ui/HorizontalMenuCard.tsx`, `components/ui/DashboardHeader.tsx` |
| Auth API types & CHO Manajemen User API calls | `api/client.ts` |
| React Query hooks for users, roles, permissions, current user | `lib/choUserResources.ts` |
| LocalStorage auth token & cached user helper | `lib/authStorage.ts` |
| CHO module menu items (includes `MANAJEMEN_USER`) | `modules/CHO/ChoModuleCard.tsx` |
| Kelola User modal (`KELOLA_USER`) | `modules/CHO/ManajemenUserCrudModal.tsx` |
| Role & Permission modal (`KELOLA_ROLE`) | `modules/CHO/ManajemenRoleCrudModal.tsx` |
| Simulator dashboard (module cards, menus & modals) | `pages/DashboardFlowSimulator.tsx` |
| Main dashboard & header menu | `pages/Dashboard.tsx`, `components/ui/DashboardHeader.tsx` |
| Frontend RBAC & Manajemen User tests | `test/ChoManajemenUserRbac.test.tsx` |

---

## 3. Scenario A: Adding a New Role (No Code Changes Needed)

If all the permissions you need already exist, **you do not need to edit any code**.

### Option 1: Using the UI (Recommended for Production/Staging)
1. Log in as a `superadmin` user (default seeded admin: `admin@foodlab.test` / `password`) or a user with `menu.cho.kelola_role`.
2. In `DashboardFlowSimulator`:
   - Select a company tab at the top.
   - Click the **CHO (SDM)** module card.
   - Click **Manajemen User** → **Role & Permission**.
3. Fill in **Nama Role** using lowercase letters, numbers, dots, underscores, or hyphens (regex: `^[a-z0-9._-]+$`, e.g., `lab_analyst` or `finance_viewer`).
4. Check the desired menu/route permissions (you can click **Pilih Semua** per module).
5. Click **Tambah** and confirm in the dialog.
6. Go to **Manajemen User** → **Kelola User**, click **Edit** on any user/employee, check the new role, and click **Perbarui**.

### Option 2: Adding a Built-In Default Role in Code (For Fresh Installs / Seeds)
If a role should always exist after `php artisan db:seed`, edit `backend/database/seeders/PermissionSeeder.php`:

```php
$roleDefinitions = [
    // ...existing roles...
    'lab_analyst' => [
        MenuPermission::CHO_VIEW_KARYAWAN->value,
        MenuPermission::CHO_VIEW_PRESENSI->value,
        MenuPermission::CPO_VIEW_PAKET_AWAL->value,
    ],
];
```

Then run the seeder:
```bash
docker compose exec -T app php artisan db:seed --class=PermissionSeeder
```

> **Warning:** `PermissionSeeder::seedDefaults()` calls `syncPermissions()` on every role listed in `$roleDefinitions`. Running it will reset permissions on those built-in roles back to the arrays defined in `PermissionSeeder.php`. Custom roles created via the UI are not modified.

---

## 4. Scenario B: Adding a New Permission for an Existing Module Menu/Endpoint

Suppose you are adding a new menu **`LAB_QC`** (`Uji Sampel Lab`) under an existing module like **`CPO`**, backed by `/api/v1/modules/cpo/lab-qc`.

### Step 1: Add the Permission Case in `MenuPermission.php`
Open `backend/app/Enums/MenuPermission.php` and add your enum case plus its entry in the four `match ($this)` methods:

```php
// 1. Add the enum case
case CPO_LAB_QC = 'menu.cpo.lab_qc';

// 2. Inside nama():
self::CPO_LAB_QC => 'Uji Sampel Lab',

// 3. Inside moduleCode():
self::CPO_LAB_QC => 'CPO',

// 4. Inside menuCode():
self::CPO_LAB_QC => 'LAB_QC',

// 5. Inside routePattern():
self::CPO_LAB_QC => '/api/v1/modules/cpo/lab-qc',
```

> **Important Rule (`ArchitectureTest.php`):** `app/Enums/` may only contain `BackedEnum` classes and must only depend on `App\Enums\Concerns`. Do not import services, models, or facades into `MenuPermission.php`.

### Step 2: Protect the Backend Controller with Laravel 11 `HasMiddleware`
Instead of duplicating `Route::middleware(...)` groups inside `routes.php`, keep `routes.php` as a plain route table and declare permissions directly on the controller using Laravel 11's `Illuminate\Routing\Controllers\HasMiddleware`:

```php
<?php

namespace App\Modules\CPO\Controllers;

use App\Enums\MenuPermission;
use App\Http\Controllers\Controller;
use Illuminate\Routing\Controllers\HasMiddleware;
use Illuminate\Routing\Controllers\Middleware;

class LabQcController extends Controller implements HasMiddleware
{
    public static function middleware(): array
    {
        return [
            new Middleware('permission:'.MenuPermission::CPO_LAB_QC->value),
        ];
    }

    // index(), store(), show(), update(), destroy()...
}
```

#### Tip: Read vs. Write Split on the Controller
If another menu needs to **read** (`GET`) your data for a dropdown (for example, `CMO Paket Usaha` reads `CPO items`), return two `Middleware` entries scoped with `only:` / `except:` (using `|` for OR logic on reads):

```php
    public static function middleware(): array
    {
        return [
            new Middleware(
                'permission:'.MenuPermission::CPO_LAB_QC->value.'|'.MenuPermission::CMO_PAKET_USAHA->value,
                only: ['index', 'show']
            ),
            new Middleware(
                'permission:'.MenuPermission::CPO_LAB_QC->value,
                except: ['index', 'show']
            ),
        ];
    }
```

### Step 3: Attach `permission` Directly on `HorizontalMenuItem`
`HorizontalMenuItem` (`frontend/src/components/ui/HorizontalMenuCard.tsx`) stores an optional `permission?: string` right on each menu item, so there is no separate menu-to-permission table to maintain.

1. Open `frontend/src/modules/CPO/CpoModuleCard.tsx` and add `permission` directly onto the item inside `CPO_MENU_ITEMS` (or its parent's `children` array):
   ```ts
   {
     code: 'LAB_QC',
     title: 'Uji Sampel Lab',
     permission: 'menu.cpo.lab_qc',
   }
   ```
2. If the menu also appears in the header dropdown (`frontend/src/components/ui/DashboardHeader.tsx`), add the same `permission: 'menu.cpo.lab_qc'` on its item in `CPO_DASHBOARD_MENU_ITEMS`.
3. If the menu also has a direct URL route in `frontend/src/pages/menuPages.tsx` (used by `Dashboard.tsx`), add it to `SLUG_TO_PERMISSION` in `frontend/src/lib/permissions.ts`:
   ```ts
   'CPO/LAB_QC/uji-sampel-lab': 'menu.cpo.lab_qc',
   ```

### Step 4: Guard the Modal in `DashboardFlowSimulator.tsx`
In `frontend/src/pages/DashboardFlowSimulator.tsx`, guard the modal's `isOpen` prop with `canAccessMenuItem(menuItems, itemCode, currentUser)`:

```tsx
<LabQcCrudModal
  isOpen={
    activeChildCode === 'LAB_QC' &&
    canAccessMenuItem(CPO_MENU_ITEMS, 'LAB_QC', currentUser)
  }
  company={selectedCompany}
  onClose={() => setSelectedChildSubMenu(null)}
/>
```
- Because `allowedCpoItems = filterMenuItemsByPermission(CPO_MENU_ITEMS, currentUser)` is already passed to `<CpoHorizontalMenu items={allowedCpoItems} ... />`, the menu button is automatically hidden for unauthorized users (reading `item.permission`), and the `isOpen` check prevents opening the modal even via stale state.
- If a parent menu item has `children` and **all** its children are denied for a user, `filterMenuItemsByPermission()` automatically hides the parent item too.

### Step 5: Update Seeders & Clear Caches
If the new permission belongs to a default role (like `cpo`), `PermissionSeeder.php` uses `MenuPermission::valuesForModule('CPO')`, so it is included automatically! Just re-run:

```bash
docker compose exec -T app php artisan db:seed --class=PermissionSeeder
```

---

## 5. Scenario C: Adding a Brand-New Top-Level ERP Module (e.g., `CQO`)

Suppose you create a brand-new module `CQO` (Quality Operations) alongside `CFO`, `CHO`, `CPO`, `CDO`, `CMO`.

### Backend Checklist
1. **Create the module folder** `backend/app/Modules/CQO/` following the Flat Entity Pattern (`Controllers/`, `Services/`, `Requests/`, `Actions/`, `routes.php`).
   - Do **not** import classes from sibling modules (`CFO`, `CHO`, `CPO`, `CDO`, `CMO`, `HR`) — `ArchitectureTest.php` enforces module isolation.
2. **Mount `CQO/routes.php`** inside the `auth:sanctum` + `ResolveActiveCompany` group in `backend/routes/api.php`:
   ```php
   Route::prefix('modules')->group(function () {
       // ...existing requires...
       require base_path('app/Modules/CQO/routes.php');
   });
   ```
3. **Add `CQO_*` cases to `backend/app/Enums/MenuPermission.php`** (with `moduleCode()` returning `'CQO'`).
4. **Implement `HasMiddleware`** on every controller in `backend/app/Modules/CQO/Controllers/` returning `new Middleware('permission:...')`.
5. **Add `'cqo' => MenuPermission::valuesForModule('CQO')`** in `backend/database/seeders/PermissionSeeder.php` if you want a default `cqo` role seeded.
6. **Check `ApiPatternGuardrailsTest.php`** if your service has `CACHE_KEY_LIST`:
   - Tenant-scoped services must call `IndexQuery::applyActiveCompanyFilter(...)`.
   - Write services must wrap writes in `DB::transaction()` with `lockForUpdate()` and forget `self::CACHE_KEY_LIST`.

### Frontend Checklist
1. **Extend `ErpModuleCode`** in `frontend/src/api/client.ts`:
   ```ts
   export type ErpModuleCode = 'CFO' | 'CHO' | 'CPO' | 'CDO' | 'CMO' | 'CQO';
   ```
2. **Create `frontend/src/modules/CQO/CqoModuleCard.tsx`** exporting `CQO_MENU_ITEMS` (each item carrying its `permission: 'menu.cqo.<item>'`), `CqoModuleCard`, and `CqoHorizontalMenu` (accepting an `items?: HorizontalMenuItem[]` prop).
3. **Register `CQO` items in `COMPANY_MENU_MODULES`** (`frontend/src/components/ui/DashboardHeader.tsx`) and any direct slugs in `SLUG_TO_PERMISSION` (`frontend/src/lib/permissions.ts`).
4. **Wire `CQO` into `frontend/src/pages/DashboardFlowSimulator.tsx`**:
   - Compute `allowedCqoItems = useMemo(() => filterMenuItemsByPermission(CQO_MENU_ITEMS, currentUser), [currentUser])`.
   - Compute `canCqo = useMemo(() => canAccessModule(CQO_MENU_ITEMS, currentUser), [currentUser])`.
   - Include `canCqo` in `hasAnyPermittedModule` and in the `selectedModule` guard `useEffect`.
   - Render `{canCqo && <CqoModuleCard ... />}` inside the executive module grid.
   - Render `{selectedModule?.code === 'CQO' && canCqo && <CqoHorizontalMenu items={allowedCqoItems} ... />}`.
   - Guard all CQO modals with `canAccessMenuItem(CQO_MENU_ITEMS, '...', currentUser)`.

---

## 6. How to Write Tests for New Roles & Permissions

### Backend (Pest PHP)
Use the helpers defined in `backend/tests/Pest.php`:
- `actingAsErpUser()` — creates a user with the `superadmin` role (has full access).
- `actingAsErpUserWithRole('custom_role', [MenuPermission::...->value])` — creates a user with a specific role and exact permission list.

Example test (add to `backend/tests/Feature/`):
```php
use App\Enums\MenuPermission;
use Database\Seeders\PermissionSeeder;
use Illuminate\Support\Facades\Cache;

beforeEach(function () {
    Cache::flush();
    PermissionSeeder::seedDefaults();
});

it('allows authorized role and blocks unauthorized role on lab-qc', function () {
    actingAsErpUserWithRole('qa_viewer', [MenuPermission::CPO_LAB_QC->value]);
    $this->getJson('/api/v1/modules/cpo/lab-qc')->assertOk();

    actingAsErpUserWithRole('cfo_only', [MenuPermission::CFO_VIEW_ASET->value]);
    $this->getJson('/api/v1/modules/cpo/lab-qc')->assertForbidden();
});
```

### Frontend (Vitest + React Testing Library)
Mock `apiClient.fetchCurrentUser` with `roles`, `permissions`, and `is_superadmin`:

```tsx
vi.mocked(apiClient.fetchCurrentUser).mockResolvedValue({
  data: {
    id: 20,
    name: 'QA Staff',
    email: 'qa@foodlab.test',
    roles: ['qa_viewer'],
    permissions: ['menu.cpo.lab_qc'],
    is_superadmin: false,
  },
});
```

Then assert that `module-card-CPO` and `horizontal-menu-card-LAB_QC` render while unpermitted cards (`module-card-CFO`, `module-card-CHO`, etc.) do **not** render.

> **Note for Legacy Frontend Tests:** `isRbacEnforced(user)` in `frontend/src/lib/permissions.ts` only activates menu filtering when `Array.isArray(user?.permissions)`. Always include `permissions: [...]` (even `permissions: []`) when testing RBAC behavior!

---

## 7. Verification Commands

Run these commands after any role/permission code change:

```bash
# 1. Run backend RBAC & guardrail tests
docker compose exec -T app php artisan test --filter="ChoManajemenUserRbacTest|ApiPatternGuardrailsTest|ModelJsonResourcesTest"

# 2. Re-seed default roles & permissions (when MenuPermission or PermissionSeeder changed)
docker compose exec -T app php artisan db:seed --class=PermissionSeeder

# 3. Clear Laravel caches if routes/config changed
docker compose exec -T app php artisan optimize:clear

# 4. Run frontend TypeScript check + production build + Vitest suite
docker compose exec -T frontend npm run build
docker compose exec -T frontend npm run test:run
```

---

## 8. Common Pitfalls & Troubleshooting

1. **403 Forbidden even though the role has the permission:**
   - Check that the permission string in `MenuPermission.php`, the controller's `HasMiddleware::middleware()`, and the `HorizontalMenuItem.permission` property match **exact spelling** (including `menu.<mod>.<item>`).
   - Check that the user is using the `'web'` guard (`guard_name = 'web'`), which is the default on `User`, `Role`, and `Permission`.
   - If you edited `roles`/`permissions` directly in SQL instead of through `ChoRoleService`/`ChoUserService`, clear caches with `php artisan optimize:clear` (or `php artisan permission:cache-reset`).
2. **New permission doesn't appear in "Role & Permission" modal:**
   - Verify it was added to `MenuPermission::cases()` and all four `match` blocks (`nama()`, `moduleCode()`, `menuCode()`, `routePattern()`).
3. **Menu button shows in `DashboardFlowSimulator` but modal doesn't open (or vice versa):**
   - Check both `permission` on the `HorizontalMenuItem` in `<Mod>ModuleCard.tsx` and `canAccessMenuItem(<MOD>_MENU_ITEMS, ..., currentUser)` on the modal's `isOpen` prop in `frontend/src/pages/DashboardFlowSimulator.tsx`.
4. **`ApiPatternGuardrailsTest` fails after adding a new CHO/CFO service:**
   - If the new table is company-agnostic (like `roles` or `users`), add its `*Service.php` filename to `$companyAgnosticMasterServices` in `backend/tests/Unit/ApiPatternGuardrailsTest.php`.
   - If the new table is soft-deletable and has a `UNIQUE` index, include `active_flag` in the composite `UNIQUE` key (never bare `deleted_at`) and run `make schema-dump`.
5. **Test fails with `Class name must be a valid object or a string` on `Role::users()`:**
   - Ensure `config/auth.php` keeps `'sanctum' => ['driver' => 'sanctum', 'provider' => 'users']` so `getModelForGuard('sanctum')` resolves `App\Models\User`.
