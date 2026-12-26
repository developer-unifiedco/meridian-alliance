<?php

namespace App\Http\Controllers;

use App\Models\Product;
use App\Models\ProductReview;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ProductReviewController extends Controller
{
    public function __invoke(Request $request, int $id): RedirectResponse
    {
        $product = Product::query()->where('is_active', true)->findOrFail($id);
        $userId = $request->user()->id;
        abort_unless(ProductReview::canReview($userId, $product->id), 403);

        $review = $request->validate([
            'rating' => ['required', 'integer', 'between:1,5'],
            'body' => ['nullable', 'string', 'max:1200'],
            'variant' => ['nullable', 'integer', 'min:1'],
        ]);

        ProductReview::query()->upsert([
            'product_id' => $id,
            'user_id' => $userId,
            'rating' => (int) $review['rating'],
            'body' => $review['body'] ?? null,
        ], ['product_id', 'user_id'], ['rating', 'body']);

        return redirect()->to(route('products.show', ['id' => $id, 'variant' => $review['variant'] ?? null]).'#product-reviews', 303);
    }
}
