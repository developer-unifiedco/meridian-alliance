export type ChatbotProductCard = {
    product_id: number;
    variant_id: number;
    name: string;
    variant_name: string;
    price: string;
    price_label: string;
    currency: string;
    in_stock: true;
    image: string;
    href: string;
    available_options?: string[];
};

export type ChatbotMessageResponse = {
    reply: string;
    products: ChatbotProductCard[];
};

export type ChatbotTurn = ChatbotMessageResponse & { message: string };
export type StorefrontChatConfig = {
    enabled: boolean;
    greeting: string;
    scope?: string;
};
