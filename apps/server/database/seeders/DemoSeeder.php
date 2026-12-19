<?php

namespace Database\Seeders;

use App\Models\User;
use App\Services\Inventory;
use Illuminate\Database\Seeder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DemoSeeder extends Seeder
{
    private const ACCOUNTS = [
        'pemilik' => ['name' => 'Nadia Pratama', 'email' => 'pemilik@baghdad.test'],
        'dapur' => ['name' => 'Rafi Hidayat', 'email' => 'dapur@baghdad.test'],
        'kasir' => ['name' => 'Dina Lestari', 'email' => 'kasir@baghdad.test'],
    ];

    private const INGREDIENTS = [
        'ayam' => ['Ayam potong', 'kg', 0.5, 36000],
        'beras' => ['Beras premium', 'kg', 1, 15500],
        'cabai_merah' => ['Cabai rawit merah', 'kg', 0.1, 62000],
        'cabai_hijau' => ['Cabai hijau', 'kg', 0.1, 34000],
        'bawang_putih' => ['Bawang putih', 'kg', 0.1, 38500],
        'bawang_merah' => ['Bawang merah', 'kg', 0.1, 44000],
        'minyak' => ['Minyak goreng', 'liter', 1, 19500],
        'tepung' => ['Tepung bumbu', 'kg', 0.5, 14500],
        'mentimun' => ['Mentimun', 'kg', 0.5, 11000],
        'serai' => ['Serai', 'kg', 0.1, 16000],
    ];

    private const BASE_RECIPE = ['ayam' => 0.185, 'beras' => 0.085, 'minyak' => 0.035, 'tepung' => 0.042, 'mentimun' => 0.04];

    private const MENUS = [
        ['Geprek Baghdad Original', 'Nasi, ayam geprek, sambal bawang, dan lalapan.', 44, ['cabai_merah' => 0.018, 'bawang_putih' => 0.006]],
        ['Geprek Sambal Ijo', 'Ayam geprek dengan sambal cabai hijau.', 24, ['cabai_hijau' => 0.023, 'bawang_merah' => 0.007]],
        ['Geprek Sambal Matah', 'Ayam geprek dengan bawang merah dan serai.', 18, ['cabai_merah' => 0.009, 'bawang_merah' => 0.012, 'serai' => 0.004]],
        ['Geprek Double Ayam', 'Dua potong ayam dengan sambal bawang.', 12, ['ayam' => 0.37, 'tepung' => 0.08, 'cabai_merah' => 0.026, 'bawang_putih' => 0.009]],
    ];

    public function run(Inventory $inventory): void
    {
        if (!app()->environment('local') || DB::connection()->getDatabaseName() !== 'ayam_baghdad_demo') {
            throw new \RuntimeException('Seeder demo hanya berjalan di lingkungan lokal dengan database ayam_baghdad_demo.');
        }

        DB::transaction(function () use ($inventory) {
            if (User::whereIn('email', array_column(self::ACCOUNTS, 'email'))->count() === count(self::ACCOUNTS)) {
                $this->command?->info('Data demo sudah tersedia. Isi database dipertahankan.');

                return;
            }

            foreach (['users', 'ingredients', 'menus', 'operational_days', 'shopping_lists'] as $table) {
                if (DB::table($table)->exists()) {
                    throw new \RuntimeException('Database demo sudah berisi data. Gunakan database demo kosong untuk pemasangan awal.');
                }
            }

            $today = today();
            $firstDay = $today->copy()->subDays(34);
            $users = [];
            foreach (self::ACCOUNTS as $role => $account) {
                $users[$role] = User::create($account + [
                    'role' => $role,
                    'active' => true,
                    'password' => 'BaghdadDemo!2026',
                ])->id;
            }

            $ingredients = $this->ingredients($firstDay);
            $menus = $this->menus($firstDay, $ingredients, $inventory);
            for ($offset = 34; $offset >= 0; $offset--) {
                $this->seedDay($today->copy()->subDays($offset), $offset, $users, $ingredients, $menus, $inventory);
            }

            $tomorrow = $today->copy()->addDay()->toDateString();
            $listId = DB::table('shopping_lists')->insertGetId([
                'date' => $tomorrow, 'condition' => 'kuliah', 'user_id' => $users['pemilik'],
                'created_at' => now(), 'updated_at' => now(),
            ]);
            $approved = ['ayam' => 23.5, 'beras' => 11, 'cabai_merah' => 2.1, 'cabai_hijau' => 1.2, 'minyak' => 6, 'tepung' => 6.5];
            foreach ($approved as $ingredient => $quantity) {
                DB::table('shopping_items')->insert([
                    'shopping_list_id' => $listId, 'ingredient_id' => $ingredients[$ingredient], 'quantity' => $quantity,
                ]);
            }

            $this->command?->info('Data demo untuk tiga peran dan 35 hari operasional berhasil dibuat.');
        });
    }

    private function ingredients(Carbon $date): array
    {
        $ids = [];
        foreach (self::INGREDIENTS as $key => [$name, $unit, $step]) {
            $ids[$key] = DB::table('ingredients')->insertGetId([
                'name' => $name, 'unit' => $unit, 'purchase_step' => $step, 'active' => true,
                'created_at' => $date, 'updated_at' => $date,
            ]);
        }
        DB::table('ingredients')->insert([
            'name' => 'Kubis ungu', 'unit' => 'kg', 'purchase_step' => 0.5, 'active' => false,
            'created_at' => $date, 'updated_at' => $date,
        ]);

        return $ids;
    }

    private function menus(Carbon $date, array $ingredients, Inventory $inventory): array
    {
        $menus = [];
        foreach (self::MENUS as [$name, $description, $basePortions, $additions]) {
            $menuId = DB::table('menus')->insertGetId([
                'name' => $name, 'description' => $description, 'active' => true, 'recipe_validated' => true,
                'created_at' => $date, 'updated_at' => $date,
            ]);
            $recipe = $additions + self::BASE_RECIPE;
            foreach ($recipe as $ingredient => $quantity) {
                DB::table('recipes')->insert([
                    'menu_id' => $menuId, 'ingredient_id' => $ingredients[$ingredient], 'quantity' => $quantity,
                ]);
            }
            $menus[] = ['id' => $menuId, 'portions' => $basePortions, 'recipe' => $recipe, 'snapshot' => $inventory->snapshot($menuId)];
        }
        DB::table('menus')->insert([
            'name' => 'Geprek Sambal Kecombrang', 'description' => 'Varian musiman dalam pengembangan.',
            'active' => false, 'recipe_validated' => false, 'created_at' => $date, 'updated_at' => $date,
        ]);

        return $menus;
    }

    private function seedDay(Carbon $date, int $offset, array $users, array $ingredients, array $menus, Inventory $inventory): void
    {
        $day = $date->toDateString();
        $condition = $offset % 6 === 3 ? 'sepi' : ($date->isWeekend() ? 'libur' : 'kuliah');
        DB::table('operational_days')->insert(['date' => $day, 'condition' => $condition]);
        $factor = match ($condition) {
            'sepi' => 0.62,
            'libur' => 0.82,
            default => 1.16,
        };

        $theoretical = array_fill_keys(array_keys($ingredients), 0.0);
        $sales = [];
        foreach ($menus as $index => $menu) {
            $quantity = (int) round($menu['portions'] * $factor) + (($offset + $index * 2) % 7 - 3);
            foreach ($menu['recipe'] as $ingredient => $amount) {
                $theoretical[$ingredient] += $quantity * $amount;
            }
            $sales[] = [
                'menu_id' => $menu['id'], 'quantity' => $quantity,
                'variant' => ['Sedang', 'Pedas', 'Sedang', 'Ekstra pedas'][$index],
                'recipe_snapshot' => json_encode($menu['snapshot'], JSON_THROW_ON_ERROR),
            ];
        }

        $prices = [];
        foreach (self::INGREDIENTS as $ingredient => [, , $step, $price]) {
            $quantity = round(ceil(($theoretical[$ingredient] * 1.18 + $step) / $step) * $step, 3);
            $prices[$ingredient] = $price + ((int) floor($offset / 7) % 3) * 500;
            $this->insertTransaction('receipt', $date, '08:15', $users['pemilik'], [
                'ingredient_id' => $ingredients[$ingredient], 'quantity' => $quantity, 'unit_price' => $prices[$ingredient],
                'note' => $offset < 3 && $ingredient === 'ayam' ? 'Penerimaan dari pemasok pagi.' : null,
            ]);
            if (in_array($ingredient, ['ayam', 'beras', 'cabai_merah', 'minyak', 'tepung'], true)) {
                $usage = $offset === 0 && $ingredient === 'cabai_merah'
                    ? $quantity + 0.12
                    : $theoretical[$ingredient] * (1 + (($offset % 5) - 1) / 100);
                $this->insertTransaction('usage', $date, '16:05', $users['dapur'], [
                    'ingredient_id' => $ingredients[$ingredient], 'quantity' => round($usage, 3),
                ]);
            }
        }

        foreach ($sales as $index => $sale) {
            $saleId = $this->insertTransaction('sale', $date, '15:20', $users['kasir'], $sale);
            if ($offset === 0 && $index === 0) {
                DB::table('corrections')->insert([
                    'transaction_id' => $saleId, 'user_id' => $users['pemilik'],
                    'before' => json_encode(['quantity' => $sale['quantity'] + 2], JSON_THROW_ON_ERROR),
                    'after' => json_encode(['quantity' => $sale['quantity']], JSON_THROW_ON_ERROR),
                    'reason' => 'Rekap kasir mencatat dua pesanan batal.',
                    'created_at' => $date->copy()->setTime(15, 30),
                ]);
            }
        }

        if ($offset % 3 === 0) {
            $this->insertTransaction('sold_out', $date, '15:25', $users['kasir'], [
                'menu_id' => $menus[$offset % count($menus)]['id'],
                'sold_out_at' => ['14:35', '15:10', '15:25'][intdiv($offset, 3) % 3],
                'note' => 'Porsi terakhir sudah terjual.',
            ]);
        }

        $waste = [
            ['mentimun', 'rusak', 0.28, 'Bahan layu saat sortasi.'],
            ['ayam', 'salah_olah', 0.185, 'Satu potong terlalu matang.'],
            ['tepung', 'sisa', 0.16, 'Sisa tepung pelapis setelah tutup.'],
            ['cabai_merah', 'lainnya', 0.09, 'Terjatuh saat penimbangan.'],
        ];
        if ($offset % 2 === 0 || $offset < 7) {
            [$ingredient, $reason, $quantity, $note] = $waste[$offset % count($waste)];
            $this->insertTransaction('waste', $date, '16:35', $users['dapur'], [
                'ingredient_id' => $ingredients[$ingredient], 'quantity' => $quantity, 'unit_price' => $prices[$ingredient],
                'reason' => $reason, 'note' => $note,
            ]);
        }

        if ($offset % 3 === 0) {
            $stock = $inventory->rows($day)->keyBy('id');
            foreach (['ayam' => -0.185, 'beras' => 0.12, 'cabai_merah' => 0.0] as $ingredient => $difference) {
                $expected = $stock[$ingredients[$ingredient]]['expected'];
                $this->insertTransaction('count', $date, '17:00', $users['dapur'], [
                    'ingredient_id' => $ingredients[$ingredient], 'expected_quantity' => $expected,
                    'quantity' => round(max(0, $expected + $difference), 3), 'note' => 'Penghitungan fisik setelah layanan.',
                ]);
            }
        }
    }

    private function insertTransaction(string $type, Carbon $day, string $time, int $actor, array $details): string
    {
        $id = (string) Str::uuid();
        $date = $day->copy()->setTimeFromTimeString($time);
        DB::table('transactions')->insert($details + [
            'id' => $id, 'type' => $type, 'user_id' => $actor, 'date' => $date->toDateString(),
            'created_at' => $date, 'updated_at' => $date,
        ]);

        return $id;
    }
}
