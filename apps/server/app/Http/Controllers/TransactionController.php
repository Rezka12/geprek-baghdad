<?php

namespace App\Http\Controllers;

use App\Services\Inventory;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class TransactionController
{
    public const TYPES = ['receipt', 'usage', 'waste', 'count', 'sale', 'sold_out'];

    public const SESSIONS = ['pagi', 'siang', 'sore', 'malam'];

    /** Jenis transaksi yang jumlahnya dapat dikoreksi dengan entri pembalik. */
    public const CORRECTABLE = ['receipt', 'usage', 'waste', 'sale'];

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

    private function query()
    {
        return DB::table('transactions as t')->leftJoin('ingredients as i', 'i.id', '=', 't.ingredient_id')
            ->leftJoin('menus as m', 'm.id', '=', 't.menu_id')->join('users as u', 'u.id', '=', 't.user_id');
    }

    private const COLUMNS = ['t.id', 't.type', 't.date', 't.time', 't.session', 't.place', 't.ingredient_id', 't.menu_id', 't.quantity', 't.unit_price',
        't.reason', 't.note', 't.sold_out_at', 't.expected_quantity', 't.corrects_id', 't.created_at', 'i.name as ingredient', 'i.unit', 'm.name as menu', 'u.name as author'];

    public function index(Request $request)
    {
        $filters = $request->validate(['type' => ['required', Rule::in(self::TYPES)], 'date' => 'nullable|date_format:Y-m-d']);
        $this->can($request, $filters['type']);

        return $this->query()->where('type', $filters['type'])->when($filters['date'] ?? null, fn ($query, $date) => $query->where('date', $date))
            ->orderByDesc('date')->orderByDesc('t.created_at')->limit(100)->get(self::COLUMNS);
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

    private function rules(string $type): array
    {
        $ingredient = Rule::exists('ingredients', 'id')->where('active', true);
        $menu = Rule::exists('menus', 'id')->where('active', true);
        $positive = 'required|numeric|decimal:0,3|min:0.001|max:999999999';
        $common = [
            'date' => 'required|date_format:Y-m-d|before_or_equal:today', 'note' => 'nullable|string|max:500',
            'time' => 'nullable|date_format:H:i',
        ];

        return $common + match ($type) {
            'receipt' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => $positive,
                'unit_price' => 'required|numeric|decimal:0,2|min:0|max:999999999', 'place' => 'nullable|string|max:100'],
            'usage' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => $positive, 'session' => ['nullable', Rule::in(self::SESSIONS)]],
            'waste' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => $positive, 'reason' => 'required|in:rusak,salah_olah,sisa,lainnya'],
            'count' => ['ingredient_id' => ['required', 'integer', $ingredient], 'quantity' => 'required|numeric|decimal:0,3|min:0|max:999999999'],
            'sale' => ['menu_id' => ['required', 'integer', $menu], 'quantity' => 'required|integer|min:1|max:999999', 'session' => ['nullable', Rule::in(self::SESSIONS)]],
            // menu_id kosong berarti seluruh varian ayam habis.
            'sold_out' => ['menu_id' => ['nullable', 'integer', $menu], 'sold_out_at' => 'required|date_format:H:i'],
        };
    }

    /** Transaksi asli 30 hari terakhir beserta jumlah efektif setelah koreksi. */
    public function correctable()
    {
        $originals = $this->query()->whereIn('t.type', self::CORRECTABLE)->whereNull('t.corrects_id')
            ->where('t.date', '>=', today()->subDays(30)->toDateString())
            ->orderByDesc('t.date')->orderByDesc('t.created_at')->limit(200)->get(self::COLUMNS);
        $adjustments = DB::table('transactions')->whereIn('corrects_id', $originals->pluck('id'))
            ->groupBy('corrects_id')->selectRaw('corrects_id, SUM(quantity) AS total')->pluck('total', 'corrects_id');

        return $originals->map(fn ($row) => (array) $row + ['effective' => round((float) $row->quantity + (float) ($adjustments[$row->id] ?? 0), 3)]);
    }

    public function correct(Request $request, string $id)
    {
        $input = $request->validate(['quantity' => 'required|numeric|decimal:0,3|min:0|max:999999999', 'reason' => 'required|string|max:500']);
        DB::transaction(function () use ($request, $id, $input) {
            $original = DB::table('transactions')->where('id', $id)->lockForUpdate()->first();
            abort_if(!$original, 404);
            abort_unless(in_array($original->type, self::CORRECTABLE, true) && $original->corrects_id === null, 422, 'Transaksi ini tidak dapat dikoreksi.');
            abort_if($original->type === 'sale' && floor((float) $input['quantity']) != (float) $input['quantity'], 422, 'Jumlah penjualan harus bilangan bulat.');
            $effective = (float) $original->quantity + (float) DB::table('transactions')->where('corrects_id', $id)->sum('quantity');
            $delta = round((float) $input['quantity'] - $effective, 3);
            abort_if(abs($delta) < 0.0005, 422, 'Jumlah seharusnya sama dengan jumlah tercatat.');

            $reversalId = (string) Str::uuid();
            DB::table('transactions')->insert([
                'id' => $reversalId, 'type' => $original->type, 'user_id' => $request->user()->id, 'date' => $original->date,
                'time' => $original->time, 'session' => $original->session, 'ingredient_id' => $original->ingredient_id,
                'menu_id' => $original->menu_id, 'quantity' => $delta, 'unit_price' => $original->unit_price,
                'reason' => $original->reason, 'recipe_snapshot' => $original->recipe_snapshot,
                'note' => 'Entri pembalik: '.$input['reason'], 'corrects_id' => $id,
                'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('corrections')->insert([
                'transaction_id' => $id, 'reversal_id' => $reversalId, 'user_id' => $request->user()->id, 'reason' => $input['reason'],
                'before' => json_encode(['quantity' => round($effective, 3)], JSON_THROW_ON_ERROR),
                'after' => json_encode(['quantity' => round((float) $input['quantity'], 3)], JSON_THROW_ON_ERROR), 'created_at' => now(),
            ]);
        }, 3);

        return response()->noContent();
    }

    public function corrections()
    {
        return DB::table('corrections as c')->join('transactions as t', 't.id', '=', 'c.transaction_id')
            ->join('users as u', 'u.id', '=', 'c.user_id')
            ->leftJoin('ingredients as i', 'i.id', '=', 't.ingredient_id')->leftJoin('menus as m', 'm.id', '=', 't.menu_id')
            ->orderByDesc('c.id')->limit(100)
            ->get(['c.*', 'u.name as author', 't.type', 't.date', 't.time', 'i.name as ingredient', 'i.unit', 'm.name as menu'])
            ->map(fn ($row) => array_replace((array) $row, [
                'before' => json_decode($row->before, true), 'after' => json_decode($row->after, true),
            ]));
    }
}
