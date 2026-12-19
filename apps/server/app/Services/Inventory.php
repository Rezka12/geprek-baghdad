<?php

namespace App\Services;

use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class Inventory
{
    public function snapshot(int $menuId): array
    {
        return DB::table('recipes')->join('menus', 'menus.id', '=', 'recipes.menu_id')
            ->where('recipes.menu_id', $menuId)->where('menus.recipe_validated', true)
            ->orderBy('ingredient_id')->get(['ingredient_id', 'quantity'])
            ->map(fn ($row) => [
                'ingredient_id' => $row->ingredient_id,
                'quantity' => (float) $row->quantity,
            ])->all();
    }

    public function latestPrices(string $date): Collection
    {
        return DB::table('transactions')->where('type', 'receipt')->where('date', '<=', $date)
            ->orderByDesc('date')->orderByDesc('created_at')->orderByDesc('id')
            ->whereNull('corrects_id')->get(['ingredient_id', 'unit_price', 'date'])->unique('ingredient_id')->keyBy('ingredient_id');
    }

    public function rows(string $date, ?int $ingredientId = null): Collection
    {
        $transactions = DB::table('transactions')->where('date', $date)
            ->whereIn('type', ['receipt', 'usage', 'waste', 'sale'])->get();

        return DB::table('ingredients')->when($ingredientId, fn ($query) => $query->where('id', $ingredientId))
            ->orderBy('name')->get()->map(function ($ingredient) use ($transactions) {
                $rows = $transactions->where('ingredient_id', $ingredient->id);
                $receipts = (float) $rows->where('type', 'receipt')->sum('quantity');
                $actual = $rows->where('type', 'usage');
                $waste = (float) $rows->where('type', 'waste')->sum('quantity');
                $estimated = $transactions->where('type', 'sale')->sum(function ($sale) use ($ingredient) {
                    return collect(json_decode($sale->recipe_snapshot ?? '[]', true))
                        ->where('ingredient_id', $ingredient->id)->sum('quantity') * (float) $sale->quantity;
                });
                $used = $actual->isNotEmpty() ? (float) $actual->sum('quantity') : $estimated;

                return (array) $ingredient + [
                    'received' => $receipts, 'used' => round($used, 3), 'wasted' => $waste,
                    'expected' => round($receipts - $used - $waste, 3),
                    'source' => $actual->isNotEmpty() ? 'aktual' : 'resep',
                ];
            });
    }

    public function day(string $date): array
    {
        $rows = DB::table('transactions as t')->leftJoin('menus as m', 'm.id', '=', 't.menu_id')
            ->leftJoin('users as u', 'u.id', '=', 't.user_id')
            ->where('date', $date)->get(['t.*', 'm.name as menu', 'u.name as author']);
        $sales = $rows->where('type', 'sale');

        return [
            'date' => $date,
            'condition' => DB::table('operational_days')->where('date', $date)->value('condition'),
            'portions' => (int) $sales->sum('quantity'),
            'sessions' => $sales->groupBy(fn ($row) => $row->session ?? 'lainnya')->map(fn ($group) => (int) $group->sum('quantity'))->filter()->all(),
            'purchases' => round($rows->where('type', 'receipt')->sum(fn ($row) => $row->quantity * $row->unit_price), 2),
            'waste_count' => $rows->where('type', 'waste')->whereNull('corrects_id')->count(),
            'difference_count' => $rows->where('type', 'count')->filter(fn ($row) => (float) $row->quantity !== (float) $row->expected_quantity)->count(),
            'sold_out' => $rows->where('type', 'sold_out')->sortBy('sold_out_at')->values()
                ->map(fn ($row) => ['id' => $row->id, 'menu_id' => $row->menu_id, 'menu' => $row->menu ?? 'Ayam (semua varian)',
                    'time' => substr($row->sold_out_at, 0, 5), 'author' => $row->author])->all(),
        ];
    }
}
