<?php

namespace App\Chatbot;

use App\Constants\OrderStatus;
use App\Constants\PaymentStatus;
use App\Models\Product;
use Illuminate\Support\Facades\DB;

/**
 * @phpstan-import-type SearchResponse from SearchProducts
 * @phpstan-import-type Reference from ChatProductReferences
 * @phpstan-import-type ProductCard from ChatProductReferences
 *
 * @phpstan-type Fallback array{reply: string, references: list<Reference>, products: list<ProductCard>}
 */
final readonly class ChatFallback
{
    private const int PRODUCT_LIMIT = 3;

    public function __construct(private GetProductDetails $details) {}

    /**
     * @param  SearchResponse  $search
     * @return Fallback
     */
    public function fromSearch(array $search, string $message): array
    {
        $references = new ChatProductReferences([]);
        $references->addSearch($search);
        $result = $this->cards($references, array_column($search['products'], 'product_id'));
        $malayalam = $this->isMalayalam($message);

        if ($result['products'] === []) {
            $result['reply'] = $malayalam
                ? 'ഈ ആവശ്യത്തിന് ഇപ്പോൾ സ്റ്റോക്കിലുള്ള ഉൽപ്പന്നങ്ങൾ കണ്ടെത്താനായില്ല.'
                : 'I couldn’t find an in-stock option for that request.';

            return $result;
        }

        $result['reply'] = $search['match_quality'] === 'closest'
            ? ($malayalam ? 'കൃത്യമായ പൊരുത്തം കിട്ടിയില്ല. ലഭ്യമായ ഏറ്റവും അടുത്ത ഓപ്ഷനുകൾ ഇവയാണ്.' : 'I couldn’t find an exact match. These are the closest available options.')
            : ($malayalam ? 'നിങ്ങളുടെ ആവശ്യത്തിന് സ്റ്റോക്കിലുള്ള ചില ഓപ്ഷനുകൾ ഇവയാണ്.' : 'Here are some in-stock options that match your request.');

        $budget = $search['requested_filters']['max_price'];
        if ($budget !== null && array_intersect(['budget_increased', 'budget_removed'], $search['relaxed_filters']) !== []) {
            $amount = number_format($budget, 3, '.', '').' '.SearchProductVariants::currency();
            $result['reply'] .= $malayalam ? " {$amount} ബജറ്റിനുള്ളിൽ പൊരുത്തമുള്ളത് ലഭിച്ചില്ല." : " No matching option fit your {$amount} budget.";

            if (max(array_column($result['products'], 'price')) > $budget) {
                $result['reply'] .= $malayalam ? ' ചില ഓപ്ഷനുകൾ ബജറ്റിന് മുകളിലാണ്.' : ' Some options are above that budget.';
            }
        }

        if (in_array('category_removed', $search['relaxed_filters'], true)) {
            $result['reply'] .= $malayalam ? ' നിങ്ങൾ ആവശ്യപ്പെട്ട വിഭാഗത്തിന് പുറത്തും നോക്കി.' : ' I also searched outside your requested category.';
        }

        return $result;
    }

    /**
     * @param  SearchResponse|null  $search
     * @return Fallback
     */
    public function duringOutage(?array $search, string $message): array
    {
        $malayalam = $this->isMalayalam($message);
        $notice = $malayalam ? 'ഇപ്പോൾ കാറ്റലോഗ് പരിശോധിക്കാൻ ബുദ്ധിമുട്ടുണ്ട്.' : 'I’m having trouble checking the catalogue right now.';

        if ($search !== null) {
            $result = $this->fromSearch($search, $message);
            if ($result['products'] !== []) {
                $result['reply'] = $notice.' '.$result['reply'];

                return $result;
            }
        }

        $ids = $this->popularProductIds();
        $references = new ChatProductReferences([]);
        foreach ($ids as $id) {
            $references->addDetails($id, ($this->details)($id));
        }

        $result = $this->cards($references, $ids);
        $result['reply'] = $notice;
        if ($result['products'] !== []) {
            $result['reply'] .= $malayalam ? ' സ്റ്റോക്കിലുള്ള ചില ഉൽപ്പന്നങ്ങൾ ഇവയാണ്.' : ' Here are a few in-stock items you can browse.';
        }

        return $result;
    }

    /** @return list<int> */
    private function popularProductIds(): array
    {
        $sales = DB::table('order_products')
            ->join('orders', 'orders.id', '=', 'order_products.order_id')
            ->join('product_variants', 'product_variants.id', '=', 'order_products.product_variant_id')
            ->where('orders.payment_status', PaymentStatus::PAID)
            ->whereNotIn('orders.status', [OrderStatus::CANCELLED, OrderStatus::REJECTED])
            ->select('product_variants.product_id')
            ->selectRaw('SUM(order_products.quantity) AS units')
            ->groupBy('product_variants.product_id');

        return array_values(Product::query()->useWritePdo()
            ->whereIn('products.id', SearchProductVariants::available()->select('product_variants.product_id')->toBase())
            ->leftJoinSub($sales, 'sales', 'sales.product_id', '=', 'products.id')
            ->orderByRaw('COALESCE(sales.units, 0) DESC')
            ->orderByDesc('products.is_featured')
            ->orderBy('products.id')
            ->limit(self::PRODUCT_LIMIT)
            ->pluck('products.id')
            ->map(static fn ($id): int => (int) $id)
            ->all());
    }

    /**
     * @param  list<int>  $ids
     * @return Fallback
     */
    private function cards(ChatProductReferences $references, array $ids): array
    {
        $resolved = $references->verify(implode(' ', array_map(static fn (int $id): string => "[[product:{$id}]]", $ids)));
        $resolved['references'] = array_slice($resolved['references'], 0, self::PRODUCT_LIMIT);
        $resolved['products'] = array_slice($resolved['products'], 0, self::PRODUCT_LIMIT);

        return $resolved;
    }

    private function isMalayalam(string $message): bool
    {
        return preg_match('/\p{Malayalam}/u', $message) === 1;
    }
}
