<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ExpenseSummaryController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate([
            'month' => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
        ]);
        $month = $data['month'] ?? now()->format('Y-m');
        $year = substr($month, 0, 4);

        $base = fn () => Expense::query()->inMonth($month);
        $money = fn ($v) => number_format((float) $v, 2, '.', '');

        $totals = $base()
            ->join('expense_categories as c', 'c.id', '=', 'expenses.category_id')
            ->selectRaw("COUNT(*) as count, COALESCE(SUM(expenses.amount),0) as total,
                COALESCE(SUM(CASE WHEN c.type = 'fixed' THEN expenses.amount ELSE 0 END),0) as fixed,
                COALESCE(SUM(CASE WHEN c.type = 'variable' THEN expenses.amount ELSE 0 END),0) as variable,
                COALESCE(SUM(CASE WHEN expenses.invoiced = 1 THEN expenses.amount ELSE 0 END),0) as invoiced_total")
            ->first();

        $byCategory = $base()
            ->join('expense_categories as c', 'c.id', '=', 'expenses.category_id')
            ->selectRaw('c.id, c.name, c.type, COUNT(*) as count, SUM(expenses.amount) as total')
            ->groupBy('c.id', 'c.name', 'c.type')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($r) => ['id' => $r->id, 'name' => $r->name, 'type' => $r->type, 'count' => (int) $r->count, 'total' => $money($r->total)]);

        $byProperty = $base()
            ->leftJoin('properties as p', 'p.id', '=', 'expenses.property_id')
            ->selectRaw('expenses.property_id, p.name, COUNT(*) as count, SUM(expenses.amount) as total')
            ->groupBy('expenses.property_id', 'p.name')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($r) => [
                'property_id' => $r->property_id,
                'name' => $r->name ?? 'Generales (sin propiedad)',
                'count' => (int) $r->count,
                'total' => $money($r->total),
            ]);

        $byPayer = $base()
            ->join('payers as pa', 'pa.id', '=', 'expenses.payer_id')
            ->selectRaw('pa.id, pa.name, COUNT(*) as count, SUM(expenses.amount) as total')
            ->groupBy('pa.id', 'pa.name')
            ->orderByDesc('total')
            ->get()
            ->map(fn ($r) => ['id' => $r->id, 'name' => $r->name, 'count' => (int) $r->count, 'total' => $money($r->total)]);

        $monthly = array_fill(1, 12, 0.0);
        Expense::query()
            ->whereBetween('expense_date', ["{$year}-01-01", "{$year}-12-31"])
            ->selectRaw('SUBSTR(expense_date, 6, 2) as m, SUM(amount) as total')
            ->groupBy('m')
            ->get()
            ->each(function ($r) use (&$monthly) {
                $monthly[(int) $r->m] = (float) $r->total;
            });

        return response()->json([
            'month' => $month,
            'totals' => [
                'count' => (int) $totals->count,
                'total' => $money($totals->total),
                'fixed' => $money($totals->fixed),
                'variable' => $money($totals->variable),
                'invoiced' => $money($totals->invoiced_total),
                'not_invoiced' => $money($totals->total - $totals->invoiced_total),
            ],
            'by_category' => $byCategory,
            'by_property' => $byProperty,
            'by_payer' => $byPayer,
            'by_month' => collect($monthly)->map(fn ($v, $m) => [
                'month' => sprintf('%s-%02d', $year, $m),
                'total' => $money($v),
            ])->values(),
        ]);
    }
}
