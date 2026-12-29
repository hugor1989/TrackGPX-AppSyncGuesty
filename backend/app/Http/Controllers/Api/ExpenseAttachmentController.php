<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Expense;
use App\Models\ExpenseAttachment;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExpenseAttachmentController extends Controller
{
    private const MAX_FILES = 5;

    public function store(Request $request, Expense $expense): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png,xml', 'max:5120'],
        ], [
            'file.required' => 'Elige un archivo.',
            'file.file' => 'El archivo no es válido.',
            'file.mimes' => 'Solo se aceptan PDF, JPG, PNG o XML.',
            'file.max' => 'El archivo pesa más de 5 MB.',
            'file.uploaded' => 'No se pudo subir el archivo (¿pesa más de 5 MB?).',
        ]);

        if ($expense->attachments()->count() >= self::MAX_FILES) {
            return response()->json([
                'message' => 'Cada gasto admite hasta '.self::MAX_FILES.' archivos.',
            ], 422);
        }

        $file = $request->file('file');
        $path = $file->store("expenses/{$expense->id}", 'local');

        $attachment = $expense->attachments()->create([
            'path' => $path,
            'original_name' => mb_substr($file->getClientOriginalName(), 0, 255),
            'mime' => $file->getMimeType() ?? 'application/octet-stream',
            'size' => $file->getSize(),
            'uploaded_by' => $request->user()->id,
        ]);

        return response()->json(['data' => [
            'id' => $attachment->id,
            'name' => $attachment->original_name,
            'mime' => $attachment->mime,
            'size' => $attachment->size,
        ]], 201);
    }

    public function download(ExpenseAttachment $attachment): StreamedResponse
    {
        abort_unless(Storage::disk('local')->exists($attachment->path), 404, 'El archivo ya no existe.');

        return Storage::disk('local')->download($attachment->path, $attachment->original_name);
    }

    public function destroy(ExpenseAttachment $attachment): JsonResponse
    {
        Storage::disk('local')->delete($attachment->path);
        $attachment->delete();

        return response()->json(['message' => 'Archivo eliminado.']);
    }
}
