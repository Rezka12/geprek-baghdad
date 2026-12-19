<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\Inventory;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class CatalogController
{
    public function ingredients()
    {
        return DB::table('ingredients')->orderBy('name')->get();
    }

    public function ingredient(Request $request, ?int $id = null)
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('ingredients')->ignore($id)],
            'unit' => 'required|string|max:30', 'purchase_step' => 'required|numeric|decimal:0,3|min:0.001|max:999999999',
            'active' => 'required|boolean',
        ]);
        if ($id) {
            DB::transaction(function () use ($id, $data) {
                $existing = DB::table('ingredients')->where('id', $id)->lockForUpdate()->first();
                abort_unless($existing, 404);
                if ($existing->unit !== $data['unit']) {
                    foreach (['transactions', 'recipes', 'shopping_items'] as $table) {
                        abort_if(DB::table($table)->where('ingredient_id', $id)->exists(), 422, 'Satuan bahan sudah digunakan dalam catatan. Buat data bahan baru untuk satuan lain.');
                    }
                }
                DB::table('ingredients')->where('id', $id)->update($data + ['updated_at' => now()]);
            }, 3);
        } else {
            $id = DB::table('ingredients')->insertGetId($data + ['created_at' => now(), 'updated_at' => now()]);
        }

        return DB::table('ingredients')->find($id);
    }

    public function salesMenus()
    {
        return DB::table('menus')->where('active', true)->orderBy('name')->get(['id', 'name', 'description']);
    }

    public function menus(Inventory $inventory)
    {
        $prices = $inventory->latestPrices(today()->toDateString());
        $recipes = DB::table('recipes as r')->join('ingredients as i', 'i.id', '=', 'r.ingredient_id')
            ->get(['r.*', 'i.name', 'i.unit'])->groupBy('menu_id');

        return DB::table('menus')->orderBy('name')->get()->map(function ($menu) use ($prices, $recipes) {
            $items = $recipes->get($menu->id, collect());
            $complete = $menu->recipe_validated && $items->isNotEmpty() && $items->every(fn ($item) => $prices->has($item->ingredient_id));

            $items = $items->map(fn ($item) => (array) $item + [
                'unit_price' => $prices->has($item->ingredient_id) ? (float) $prices[$item->ingredient_id]->unit_price : null,
                'price_date' => $prices->get($item->ingredient_id)?->date,
            ])->values();

            return (array) $menu + ['recipe' => $items, 'cost' => $complete
                ? round($items->sum(fn ($item) => $item['quantity'] * $item['unit_price']), 2) : null];
        });
    }

    public function menu(Request $request, ?int $id = null)
    {
        $input = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('menus')->ignore($id)],
            'description' => 'nullable|string|max:200', 'active' => 'required|boolean', 'recipe_validated' => 'required|boolean',
            'recipe' => 'present|array|max:100', 'recipe.*.ingredient_id' => 'required|integer|distinct|exists:ingredients,id',
            'recipe.*.quantity' => 'required|numeric|decimal:0,3|min:0.001|max:999999999',
        ]);
        abort_if($input['recipe_validated'] && !$input['recipe'], 422, 'Isi takaran bahan sebelum validasi resep.');
        $id = DB::transaction(function () use ($id, $input) {
            $recipe = $input['recipe'];
            unset($input['recipe']);
            if ($id) {
                abort_unless(DB::table('menus')->where('id', $id)->lockForUpdate()->first(), 404);
                DB::table('menus')->where('id', $id)->update($input + ['updated_at' => now()]);
            } else {
                $id = DB::table('menus')->insertGetId($input + ['created_at' => now(), 'updated_at' => now()]);
            }
            DB::table('recipes')->where('menu_id', $id)->delete();
            DB::table('recipes')->insert(array_map(fn ($row) => ['menu_id' => $id] + $row, $recipe));

            return $id;
        }, 3);

        return ['id' => $id];
    }

    public function users()
    {
        return User::orderBy('name')->get(['id', 'name', 'username', 'role', 'active']);
    }

    public function user(Request $request, ?int $id = null)
    {
        $username = $request->input('username');
        if (is_string($username)) {
            $request->merge(['username' => strtolower(trim($username))]);
        }
        $input = $request->validate([
            'name' => 'required|string|max:120', 'username' => ['required', 'alpha_dash', 'max:50', Rule::unique('users')->ignore($id)],
            'role' => 'required|in:pemilik,dapur,kasir', 'active' => 'required|boolean',
            'password' => [$id ? 'nullable' : 'required', 'string', 'min:10', 'max:72'],
        ]);
        abort_if($id === $request->user()->id && (!$input['active'] || $input['role'] !== 'pemilik'), 422, 'Akun pemilik yang sedang digunakan harus tetap aktif.');
        if (empty($input['password'])) {
            unset($input['password']);
        }
        $user = $id ? User::findOrFail($id) : new User;
        $user->fill($input)->save();
        if (!$user->active || isset($input['password'])) {
            DB::table('sessions')->where('user_id', $user->id)->where('id', '<>', $request->session()->getId())->delete();
        }

        return $user->only(['id', 'name', 'username', 'role', 'active']);
    }
}
