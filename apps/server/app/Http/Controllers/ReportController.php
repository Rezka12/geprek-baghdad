<?php

namespace App\Http\Controllers;

use Dompdf\Dompdf;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Writer\XLSX\Writer;

class ReportController
{
    public function index(Request $request): array
    {
        $period = $request->validate([
            'from' => 'required|date_format:Y-m-d', 'to' => 'required|date_format:Y-m-d|after_or_equal:from|before_or_equal:today',
        ]);
        abort_if(Carbon::parse($period['from'])->diffInDays(Carbon::parse($period['to'])) > 366, 422, 'Pilih periode maksimal satu tahun.');
        $days = DB::table('operational_days')->whereBetween('date', [$period['from'], $period['to']])->orderBy('date')->get();
        $transactions = DB::table('transactions as t')->leftJoin('menus as m', 'm.id', '=', 't.menu_id')
            ->leftJoin('ingredients as i', 'i.id', '=', 't.ingredient_id')
            ->whereBetween('t.date', [$period['from'], $period['to']])->orderBy('t.date')
            ->get(['t.*', 'm.name as menu', 'i.name as ingredient', 'i.unit']);
        $byDate = $transactions->groupBy('date');
        $summaries = $days->map(function ($day) use ($byDate) {
            $items = $byDate->get($day->date, collect());

            return (array) $day + [
                'portions' => (int) $items->where('type', 'sale')->sum('quantity'),
                'purchases' => round($items->where('type', 'receipt')->sum(fn ($row) => $row->quantity * $row->unit_price), 2),
                'sold_out' => $items->where('type', 'sold_out')->sortBy('sold_out_at')->values()
                    ->map(fn ($row) => ['menu' => $row->menu, 'time' => substr($row->sold_out_at, 0, 5)])->all(),
            ];
        });
        $usage = $transactions->where('type', 'usage')->groupBy('date')->map(fn ($rows) => $rows->groupBy('ingredient_id'));
        $theory = $transactions->where('type', 'sale')->groupBy('date')->map(function ($sales) {
            return $sales->flatMap(fn ($sale) => collect(json_decode($sale->recipe_snapshot ?? '[]', true))
                ->map(fn ($item) => ['id' => $item['ingredient_id'], 'quantity' => $item['quantity'] * $sale->quantity]))
                ->groupBy('id')->map(fn ($rows) => $rows->sum('quantity'));
        });
        $differences = DB::table('ingredients')->orderBy('name')->get()->flatMap(function ($ingredient) use ($usage, $theory) {
            $actual = 0.0;
            $estimated = 0.0;
            $comparableDays = 0;
            foreach ($usage as $date => $ingredients) {
                if ($ingredients->has($ingredient->id) && $theory->get($date, collect())->has($ingredient->id)) {
                    $actual += $ingredients[$ingredient->id]->sum('quantity');
                    $estimated += $theory[$date][$ingredient->id];
                    $comparableDays++;
                }
            }

            return $comparableDays ? [[
                'ingredient' => $ingredient->name, 'unit' => $ingredient->unit,
                'actual' => round($actual, 3), 'theoretical' => round($estimated, 3), 'difference' => round($actual - $estimated, 3),
            ]] : [];
        });

        return $period + [
            'portions' => $summaries->sum('portions'), 'purchases' => $summaries->sum('purchases'), 'days' => $summaries,
            'usage_differences' => $differences,
            'waste' => $transactions->where('type', 'waste')->groupBy('reason')->map(fn ($rows) => [
                'count' => $rows->count(), 'value' => round($rows->sum(fn ($row) => $row->quantity * ($row->unit_price ?? 0)), 2),
                'missing_price' => $rows->whereNull('unit_price')->count(),
                'amounts' => $rows->groupBy('unit')->map(fn ($group) => round($group->sum('quantity'), 3)),
            ]),
            'counts' => $transactions->where('type', 'count')->values()->map(fn ($row) => [
                'date' => $row->date, 'ingredient' => $row->ingredient, 'unit' => $row->unit, 'expected' => (float) $row->expected_quantity,
                'physical' => (float) $row->quantity, 'difference' => round($row->quantity - $row->expected_quantity, 3),
            ]),
        ];
    }

    public function export(Request $request, string $format)
    {
        $report = $this->index($request);
        $filename = "laporan-{$report['from']}-{$report['to']}.$format";
        $sections = [
            'Ringkasan harian' => [['Tanggal', 'Kondisi', 'Porsi terjual', 'Pembelian (Rp)', 'Stok habis'],
                ...$report['days']->map(fn ($day) => [$day['date'], $day['condition'] ?? '', $day['portions'], $day['purchases'],
                    implode(' | ', array_map(fn ($row) => "{$row['menu']} {$row['time']}", $day['sold_out']))])->all()],
            'Selisih pemakaian' => [['Bahan', 'Satuan', 'Aktual', 'Teoretis', 'Selisih'], ...$report['usage_differences']->map(fn ($row) => array_values($row))->all()],
            'Bahan terbuang' => [['Alasan', 'Jumlah catatan', 'Nilai diketahui (Rp)', 'Catatan tanpa harga'],
                ...$report['waste']->map(fn ($row, $reason) => [$reason, $row['count'], $row['value'], $row['missing_price']])->values()->all()],
            'Pemeriksaan fisik' => [['Tanggal', 'Bahan', 'Satuan', 'Tercatat', 'Fisik', 'Selisih'], ...$report['counts']->map(fn ($row) => array_values($row))->all()],
        ];
        if ($format === 'pdf') {
            $html = '<meta charset="utf-8"><style>body{font:11px DejaVu Sans}table{width:100%;border-collapse:collapse}td{border:1px solid #ddd;padding:6px}h2{margin-top:24px}</style>';
            $html .= '<h1>Laporan operasional</h1><p>'.e($report['from']).' – '.e($report['to']).'</p>';
            foreach ($sections as $title => $rows) {
                $html .= '<h2>'.e($title).'</h2><table>';
                foreach ($rows as $row) {
                    $html .= '<tr><td>'.implode('</td><td>', array_map(fn ($value) => e($value), $row)).'</td></tr>';
                }
                $html .= '</table>';
            }
            $pdf = new Dompdf;
            $pdf->loadHtml($html, 'UTF-8');
            $pdf->render();

            return response($pdf->output(), 200, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename='.$filename]);
        }

        $path = tempnam(sys_get_temp_dir(), 'baghdad-report-');
        abort_unless($path, 500, 'Berkas laporan tidak dapat dibuat.');
        $writer = new Writer;
        try {
            $writer->openToFile($path);
            foreach ($sections as $index => $rows) {
                $sheet = $index === array_key_first($sections) ? $writer->getCurrentSheet() : $writer->addNewSheetAndMakeItCurrent();
                $sheet->setName($index);
                foreach ($rows as $row) {
                    $writer->addRow(Row::fromValues($row));
                }
            }
            $writer->close();
        } catch (\Throwable $exception) {
            $writer->close();
            @unlink($path);
            throw $exception;
        }

        return response()->download($path, $filename, ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])->deleteFileAfterSend(true);
    }

    public function forecast(Request $request)
    {
        $input = $request->validate(['days' => 'nullable|integer|min:1|max:14']);
        $today = today()->toDateString();
        $history = DB::table('operational_days as d')->leftJoin('transactions as t', function ($join) {
            $join->on('d.date', '=', 't.date')->where('t.type', 'sale');
        })->where('d.date', '<', $today)->where('d.date', '>=', today()->subDays(180)->toDateString())
            ->where(fn ($query) => $query->whereNotNull('d.condition')->orWhereNotNull('t.id'))
            ->groupBy('d.date')->orderBy('d.date')->selectRaw('d.date, COALESCE(SUM(t.quantity), 0) AS portions')->get()
            ->map(fn ($row) => ['date' => $row->date, 'portions' => (int) $row->portions]);
        $mix = DB::table('transactions as t')->join('menus as m', 'm.id', '=', 't.menu_id')
            ->where('t.type', 'sale')->where('m.active', true)->where('t.date', '<', $today)
            ->where('t.date', '>=', today()->subDays(28)->toDateString())
            ->groupBy('m.id', 'm.recipe_validated')->selectRaw('m.id, m.recipe_validated, SUM(t.quantity) AS portions')->get();
        $recipes = DB::table('recipes as r')->join('ingredients as i', 'i.id', '=', 'r.ingredient_id')
            ->whereIn('r.menu_id', $mix->pluck('id'))
            ->get(['r.menu_id', 'r.quantity', 'i.id', 'i.name', 'i.unit', 'i.purchase_step', 'i.active'])->groupBy('menu_id');
        $menuMix = $mix->map(function ($row) use ($recipes) {
            $items = $recipes->get($row->id, collect());
            $complete = $row->recipe_validated && $items->isNotEmpty() && $items->every(fn ($item) => $item->active);

            return ['portions' => (int) $row->portions, 'recipe' => $complete
                ? $items->map(fn ($item) => array_intersect_key((array) $item, array_flip(['id', 'name', 'unit', 'purchase_step', 'quantity'])))->all() : []];
        });
        try {
            $result = Http::acceptJson()->connectTimeout(2)->timeout(5)->post(rtrim(config('services.forecast.url'), '/').'/forecast', [
                'history' => $history->all(), 'start' => today()->addDay()->toDateString(), 'days' => $input['days'] ?? 7,
                'menu_mix' => $menuMix->all(),
            ]);
        } catch (ConnectionException) {
            abort(503, 'Layanan prediksi sedang tidak tersedia.');
        }
        abort_unless($result->successful(), 503, 'Layanan prediksi sedang tidak tersedia.');

        return $result->json();
    }
}
