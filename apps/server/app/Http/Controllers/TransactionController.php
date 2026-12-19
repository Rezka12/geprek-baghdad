<?php

namespace App\Http\Controllers;

use App\Services\Inventory;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;

class TransactionController
{
    public const TYPES = ['receipt', 'usage', 'waste', 'count', 'sale', 'sold_out'];

    private function can(Request $request, string $type): void
    {
        $roles = match ($type) {
            'receipt' => ['pemilik'],
            'usage', 'waste', 'count' => ['pemilik', 'dapur'],
            'sale', 'sold_out' => ['pemilik', 'kasir'],
            default => [],
        };
        abort_unless(in_array($request->user()->role, $roles, true), 403, 'Akses transaksi ditolak.');
    }

    public function index(Request $request)
    {
        $filters = $request->validate(['type' => ['required', Rule::in(self::TYPES)], 'date' => 'nullable|date_format:Y-m-d']);
        $this->can($request, $filters['type']);

        return DB::table('transactions as t')->leftJoin('ingredients as i', 'i.id', '=', 't.ingredient_id')
            ->leftJoin('menus as m', 'm.id', '=', 't.menu_id')->join('users as u', 'u.id', '=', 't.user_id')
            ->where('type', $filters['type'])->when($filters['date'] ?? null, fn ($query, $date) => $query->where('date', $date))
            ->orderByDesc('date')->orderByDesc('t.created_at')->limit(100)
            ->get(['t.id', 't.type', 't.date', 't.ingredient_id', 't.menu_id', 't.quantity', 't.unit_price', 't.reason', 't.note', 't.variant', 't.sold_out_at', 't.expected_quantity', 'i.name as ingredient', 'i.unit', 'm.name as menu', 'u.name as author']);
    }

    public function store(Request $request, Inventory $inventory)
    {
        $input = $request->validate(['actor_id' => 'required|integer', 'items' => 'required|array|min:1|max:100', 'items.*' => 'required|array']);
        abort_unless((int) $input['actor_id'] === $request->user()->id, 409, 'Sesi pengguna berubah. Masuk kembali sebagai pencatat transaksi.');
        $items = collect($input['items'])->map(function ($row) use ($request) {
            $identity = Validator::make($row, ['id' => 'required|uuid', 'type' => ['required', Rule::in(self::TYPES)]])->validate();
            $this->can($request, $identity['type']);

            return $row;
        });
        try {
            $saved = DB::transaction(function () use ($items, $request, $inventory) {
                return $items->map(fn ($row) => $this->save($row, $request->user()->id, $inventory))->all();
            }, 3);
        } catch (UniqueConstraintViolationException) {
            $saved = DB::transaction(fn () => $items->map(fn ($row) => $this->save($row, $request->user()->id, $inventory))->all(), 3);
        }

        return ['items' => $saved];
    }

    private function save(array $row, int $userId, Inventory $inventory): array
    {
        $existing = DB::table('transactions')->where('id', $row['id'])->first();
        if ($existing) {
            abort_unless((int) $existing->user_id === $userId && $existing->type === $row['type'], 409, 'ID transaksi sudah digunakan.');

            return ['id' => $existing->id, 'status' => 'duplicate'];
        }

        $type = $row['type'];
        $data = Validator::make($row, $this->rules($type))->validate();
        DB::table('operational_days')->upsert([['date' => $data['date']]], ['date'], ['date']);
        DB::table('operational_days')->where('date', $data['date'])->lockForUpdate()->first();

        if ($type === 'count') {
            $data['expected_quantity'] = $inventory->rows($data['date'], $data['ingredient_id'])->first()['expected'];
        }
        if ($type === 'sale') {
            $data['recipe_snapshot'] = json_encode($inventory->snapshot($data['menu_id']), JSON_THROW_ON_ERROR);
        }
        if ($type === 'waste') {
            $data['unit_price'] = DB::table('transactions')->where('type', 'receipt')->where('ingredient_id', $data['ingredient_id'])
                ->where('date', '<=', $data['date'])->orderByDesc('date')->orderByDesc('created_at')->orderByDesc('id')->value('unit_price');
        }
        DB::table('transactions')->insert($data + [
            'id' => $row['id'], 'type' => $type, 'user_id' => $userId, 'created_at' => now(), 'updated_at' => now(),
        ]);

        return ['id' => $row['id'], 'status' => 'saved'];
    }

    private function rules(string $type, bool $active = true): array
    {
        $ingredient = Rule::exists('ingredients', 'id');
        $menu = Rule::exists('menus', 'id');
        if ($active) {
            $ingredient->where('active', true);
            $menu->where('active', true);
        }
        $positive = 'required|numeric|decimal:0,3|min:0.001|max:999999999';

        return ['date' => 'required|date_format:Y-m-d|before_or_equal:today', 'note' => 'nullable|string|max:500'] + match ($type) {
            'receipt' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => $positive, 'unit_price' => 'required|numeric|decimal:0,2|min:0|max:999999999'],
            'usage' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => $positive],
            'waste' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => $positive, 'reason' => 'required|in:rusak,salah_olah,sisa,lainnya'],
            'count' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => 'required|numeric|decimal:0,3|min:0|max:999999999'],
            'sale' => ['menu_id' => ['required', 'integer', $menu], 'quantity' => 'required|integer|min:1|max:999999', 'variant' => 'nullable|string|max:100'],
            'sold_out' => ['menu_id' => ['required', 'integer', $menu], 'sold_out_at' => 'required|date_format:H:i'],
        };
    }

    public function correct(Request $request, string $id, Inventory $inventory)
    {
        $input = $request->validate(['changes' => 'required|array', 'reason' => 'required|string|max:500']);
        DB::transaction(function () use ($request, $id, $input, $inventory) {
            $before = (array) DB::table('transactions')->where('id', $id)->lockForUpdate()->first();
            abort_if(!$before, 404);
            $rules = $this->rules($before['type'], false);
            $allowed = ['quantity', 'unit_price', 'reason', 'note', 'variant', 'sold_out_at'];
            $changes = array_intersect_key($input['changes'], array_intersect_key($rules, array_flip($allowed)));
            abort_if(!$changes, 422, 'Pilih nilai transaksi yang ingin dikoreksi.');
            $updated = Validator::make($changes, array_intersect_key($rules, $changes))->validate();
            DB::table('operational_days')->where('date', $before['date'])->lockForUpdate()->first();
            DB::table('transactions')->where('id', $id)->update($updated + ['updated_at' => now()]);
            $after = (array) DB::table('transactions')->where('id', $id)->first();
            DB::table('corrections')->insert([
                'transaction_id' => $id, 'user_id' => $request->user()->id, 'reason' => $input['reason'],
                'before' => json_encode(array_intersect_key($before, $updated), JSON_THROW_ON_ERROR),
                'after' => json_encode(array_intersect_key($after, $updated), JSON_THROW_ON_ERROR), 'created_at' => now(),
            ]);
        }, 3);

        return response()->noContent();
    }

    public function corrections()
    {
        return DB::table('corrections as c')->join('transactions as t', 't.id', '=', 'c.transaction_id')
            ->join('users as u', 'u.id', '=', 'c.user_id')->orderByDesc('c.id')->limit(100)
            ->get(['c.*', 'u.name as author', 't.type'])->map(fn ($row) => array_replace((array) $row, [
                'before' => json_decode($row->before, true), 'after' => json_decode($row->after, true),
            ]));
    }
}
