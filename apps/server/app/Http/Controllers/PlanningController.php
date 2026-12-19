<?php

namespace App\Http\Controllers;

use App\Services\Inventory;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class PlanningController
{
    public function dashboard(Request $request, Inventory $inventory)
    {
        $input = $request->validate(['date' => 'nullable|date_format:Y-m-d|before_or_equal:today']);
        $date = $input['date'] ?? today()->toDateString();
        $day = $inventory->day($date);
        $role = $request->user()->role;

        return match ($role) {
            'pemilik' => $day + $this->ownerSummary($date),
            'kasir' => array_intersect_key($day, array_flip(['date', 'portions', 'sold_out'])),
            'dapur' => array_intersect_key($day, array_flip(['date', 'waste_count', 'difference_count'])) + [
                'attention' => $inventory->rows($date)->filter(fn ($row) => $row['active'] && $row['expected'] < 0)->values(),
            ],
        };
    }

    private function ownerSummary(string $date): array
    {
        $day = Carbon::parse($date);
        $tomorrow = $day->copy()->addDay()->toDateString();
        $sales = DB::table('transactions')->where('type', 'sale')
            ->whereBetween('date', [$day->copy()->subDays(6)->toDateString(), $date])
            ->groupBy('date')->orderBy('date')->selectRaw('date, SUM(quantity) AS portions')->get();

        return [
            'shopping_count' => DB::table('shopping_items')->join('shopping_lists', 'shopping_list_id', '=', 'shopping_lists.id')
                ->where('date', $tomorrow)->count(),
            'sales_trend' => $sales->map(fn ($row) => ['date' => $row->date, 'portions' => (int) $row->portions]),
        ];
    }

    public function inventory(Request $request, Inventory $inventory)
    {
        $input = $request->validate(['date' => 'nullable|date_format:Y-m-d|before_or_equal:today']);

        return $inventory->rows($input['date'] ?? today()->toDateString())->filter(fn ($row) => $row['active'] || $row['received'] || $row['used'] || $row['wasted'])->values();
    }

    public function condition(Request $request)
    {
        $input = $request->validate(['date' => 'required|date_format:Y-m-d|before_or_equal:today', 'condition' => 'required|in:kuliah,libur,sepi']);
        DB::table('operational_days')->upsert([$input], ['date'], ['condition']);

        return response()->noContent();
    }

    public function shopping(Request $request)
    {
        $data = $request->validate(['date' => 'required|date_format:Y-m-d', 'condition' => 'required|in:kuliah,libur,sepi']);
        $list = DB::table('shopping_lists')->where('date', $data['date'])->first();
        $dates = DB::table('operational_days as d')->where('d.condition', $data['condition'])->where('d.date', '<', $data['date'])
            ->whereExists(fn ($query) => $query->selectRaw('1')->from('transactions as t')->whereColumn('t.date', 'd.date')->where('t.type', 'receipt'))
            ->orderByDesc('d.date')->limit(14)->pluck('d.date');
        $ingredients = DB::table('ingredients')->where('active', true)->orderBy('name')->get();
        $shopping = $list ? DB::table('shopping_items')->where('shopping_list_id', $list->id)->pluck('quantity', 'ingredient_id') : collect();
        $totals = DB::table('transactions')->where('type', 'receipt')->whereIn('date', $dates)
            ->groupBy('ingredient_id')->selectRaw('ingredient_id, SUM(quantity) AS total')->pluck('total', 'ingredient_id');
        $minimum = config('services.planning.minimum_days');
        $suggestions = $dates->count() >= $minimum ? $ingredients->filter(fn ($ingredient) => $totals->has($ingredient->id))->mapWithKeys(function ($ingredient) use ($dates, $totals) {
            $average = (float) $totals[$ingredient->id] / $dates->count();
            $step = (float) $ingredient->purchase_step;

            return [$ingredient->id => round(ceil(round($average / $step, 9)) * $step, 3)];
        }) : collect();

        return [
            'approved' => $list !== null, 'approved_condition' => $list?->condition,
            'sample_days' => $dates->count(), 'minimum_days' => $minimum,
            'items' => (object) $shopping->all(), 'suggestions' => (object) $suggestions->all(),
            'sold_out' => DB::table('transactions as t')->join('menus as m', 'm.id', '=', 't.menu_id')->where('t.type', 'sold_out')
                ->whereIn('t.date', $dates)->orderByDesc('t.date')->orderBy('t.sold_out_at')->limit(20)
                ->get(['t.date', 't.sold_out_at as time', 'm.name as menu']),
        ];
    }

    public function approve(Request $request)
    {
        $data = $request->validate([
            'date' => 'required|date_format:Y-m-d|after_or_equal:today', 'condition' => 'required|in:kuliah,libur,sepi',
            'items' => 'required|array|min:1|max:250',
            'items.*.ingredient_id' => ['required', 'distinct', 'integer', \Illuminate\Validation\Rule::exists('ingredients', 'id')->where('active', true)],
            'items.*.quantity' => 'required|numeric|decimal:0,3|min:0.001|max:999999999',
        ]);
        DB::transaction(function () use ($data, $request) {
            DB::table('shopping_lists')->upsert([[
                'date' => $data['date'], 'condition' => $data['condition'], 'user_id' => $request->user()->id,
                'created_at' => now(), 'updated_at' => now(),
            ]], ['date'], ['condition', 'user_id', 'updated_at']);
            $list = DB::table('shopping_lists')->where('date', $data['date'])->lockForUpdate()->first();
            DB::table('shopping_items')->where('shopping_list_id', $list->id)->delete();
            DB::table('shopping_items')->insert(array_map(fn ($item) => $item + ['shopping_list_id' => $list->id], $data['items']));
        }, 3);

        return response()->noContent();
    }
}
