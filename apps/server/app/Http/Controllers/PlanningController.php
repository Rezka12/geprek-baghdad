<?php

namespace App\Http\Controllers;

use App\Services\Inventory;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class PlanningController
{
    /** Batas selisih terhadap rata-rata yang masih dianggap "Sesuai" (5%). */
    private const TOLERANCE = 0.05;

    public function dashboard(Request $request, Inventory $inventory)
    {
        $input = $request->validate(['date' => 'nullable|date_format:Y-m-d|before_or_equal:today']);
        $date = $input['date'] ?? today()->toDateString();
        $day = $inventory->day($date);

        return match ($request->user()->role) {
            'pemilik' => $day + $this->ownerSummary($date),
            'kasir' => array_intersect_key($day, array_flip(['date', 'condition', 'portions', 'sessions', 'sold_out'])),
            'dapur' => array_intersect_key($day, array_flip(['date', 'condition'])) + [
                'last_count' => $this->lastCount($date),
                'below_average' => collect($this->summaryItems($date))->where('status', 'di_bawah')->values(),
            ],
        };
    }

    private function ownerSummary(string $date): array
    {
        $day = Carbon::parse($date);
        $tomorrow = $day->copy()->addDay()->toDateString();
        $list = DB::table('shopping_lists')->where('date', $tomorrow)->first();
        $from = $day->copy()->subDays(6)->toDateString();
        $waste = DB::table('transactions as t')->join('ingredients as i', 'i.id', '=', 't.ingredient_id')->where('t.type', 'waste')
            ->whereBetween('t.date', [$from, $date])->get(['t.quantity', 't.corrects_id', 'i.name', 'i.unit']);
        $chicken = DB::table('ingredients')->where('active', true)->where('name', 'like', 'ayam%')->orderBy('id')->first();
        $trend = $chicken ? DB::table('transactions')->where('type', 'receipt')->where('ingredient_id', $chicken->id)
            ->whereBetween('date', [$from, $date])->groupBy('date')->orderBy('date')
            ->selectRaw('date, SUM(quantity) AS quantity')->get()->map(fn ($row) => ['date' => $row->date, 'quantity' => round((float) $row->quantity, 3)]) : collect();

        return [
            'shopping' => [
                'approved' => $list !== null,
                'count' => $list ? DB::table('shopping_items')->where('shopping_list_id', $list->id)->count() : 0,
                'condition' => $list?->condition,
            ],
            'waste_week' => [
                'count' => $waste->whereNull('corrects_id')->count(),
                'top' => $waste->groupBy('name')->map(fn ($rows) => $rows->sum('quantity'))->sortDesc()->keys()->first(),
            ],
            'last_count' => $this->lastCount($date),
            'purchase_trend' => $chicken ? ['ingredient' => $chicken->name, 'unit' => $chicken->unit, 'days' => $trend] : null,
        ];
    }

    /** Pemeriksaan fisik terakhir hingga tanggal tertentu beserta jumlah bahan yang berselisih. */
    private function lastCount(string $date): ?array
    {
        $last = DB::table('transactions as t')->join('users as u', 'u.id', '=', 't.user_id')->where('t.type', 'count')
            ->where('t.date', '<=', $date)->orderByDesc('t.date')->orderByDesc('t.created_at')->first(['t.date', 't.time', 't.created_at', 'u.name as author']);
        if (!$last) {
            return null;
        }
        $rows = DB::table('transactions')->where('type', 'count')->where('date', $last->date)->get(['quantity', 'expected_quantity']);

        return [
            'date' => $last->date, 'time' => $last->time ? substr($last->time, 0, 5) : null, 'author' => $last->author,
            'differences' => $rows->filter(fn ($row) => (float) $row->quantity !== (float) $row->expected_quantity)->count(),
        ];
    }

    /** Hari sebelumnya dengan kondisi yang sama dan memiliki catatan pembelian (maksimal 14 hari). */
    private function comparableDates(string $condition, string $before): Collection
    {
        return DB::table('operational_days as d')->where('d.condition', $condition)->where('d.date', '<', $before)
            ->whereExists(fn ($query) => $query->selectRaw('1')->from('transactions as t')->whereColumn('t.date', 'd.date')->where('t.type', 'receipt'))
            ->orderByDesc('d.date')->limit(14)->pluck('d.date');
    }

    private function averages(Collection $dates): Collection
    {
        if ($dates->isEmpty()) {
            return collect();
        }

        return DB::table('transactions')->where('type', 'receipt')->whereIn('date', $dates)
            ->groupBy('ingredient_id')->selectRaw('ingredient_id, SUM(quantity) AS total')->pluck('total', 'ingredient_id')
            ->map(fn ($total) => round((float) $total / $dates->count(), 3));
    }

    private function summaryItems(string $date): array
    {
        $condition = DB::table('operational_days')->where('date', $date)->value('condition');
        $averages = $condition ? $this->averages($this->comparableDates($condition, $date)) : collect();
        $bought = DB::table('transactions')->where('type', 'receipt')->where('date', $date)
            ->groupBy('ingredient_id')->selectRaw('ingredient_id, SUM(quantity) AS total')->pluck('total', 'ingredient_id');

        return DB::table('ingredients')->where('active', true)->orderBy('id')->get()
            ->filter(fn ($item) => $bought->has($item->id) || $averages->has($item->id))
            ->map(function ($item) use ($averages, $bought) {
                $average = $averages[$item->id] ?? null;
                $today = round((float) ($bought[$item->id] ?? 0), 3);
                $status = match (true) {
                    $average === null || $average <= 0 => 'tanpa_pembanding',
                    $today < $average * (1 - self::TOLERANCE) => 'di_bawah',
                    $today > $average * (1 + self::TOLERANCE) => 'di_atas',
                    default => 'sesuai',
                };

                return ['id' => $item->id, 'name' => $item->name, 'unit' => $item->unit, 'bought' => $today, 'average' => $average, 'status' => $status];
            })->values()->all();
    }

    public function summary(Request $request, Inventory $inventory)
    {
        $input = $request->validate(['date' => 'nullable|date_format:Y-m-d|before_or_equal:today']);
        $date = $input['date'] ?? today()->toDateString();
        $condition = DB::table('operational_days')->where('date', $date)->value('condition');

        return [
            'date' => $date, 'condition' => $condition,
            'portions' => $inventory->day($date)['portions'],
            'sample_days' => $condition ? $this->comparableDates($condition, $date)->count() : 0,
            'items' => $this->summaryItems($date),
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
        $dates = $this->comparableDates($data['condition'], $data['date']);
        $averages = $this->averages($dates);
        $ingredients = DB::table('ingredients')->where('active', true)->orderBy('id')->get();
        $shopping = $list ? DB::table('shopping_items')->where('shopping_list_id', $list->id)->pluck('quantity', 'ingredient_id') : collect();
        $minimum = config('services.planning.minimum_days');
        $suggestions = $dates->count() >= $minimum ? $ingredients->filter(fn ($ingredient) => $averages->has($ingredient->id))->mapWithKeys(function ($ingredient) use ($averages) {
            $step = (float) $ingredient->purchase_step;

            return [$ingredient->id => round(ceil(round($averages[$ingredient->id] / $step, 9)) * $step, 3)];
        }) : collect();

        return [
            'approved' => $list !== null, 'approved_condition' => $list?->condition,
            'sample_days' => $dates->count(), 'minimum_days' => $minimum,
            'items' => (object) $shopping->all(), 'suggestions' => (object) $suggestions->all(),
            'averages' => (object) ($dates->count() >= $minimum ? $averages->all() : []),
            'sold_out' => DB::table('transactions as t')->leftJoin('menus as m', 'm.id', '=', 't.menu_id')->where('t.type', 'sold_out')
                ->whereIn('t.date', $dates)->orderByDesc('t.date')->orderBy('t.sold_out_at')->limit(20)
                ->get(['t.date', 't.sold_out_at as time', 'm.name as menu'])
                ->map(fn ($row) => ['date' => $row->date, 'time' => $row->time, 'menu' => $row->menu ?? 'Ayam (semua varian)']),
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
