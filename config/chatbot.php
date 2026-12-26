<?php

return [
    'greeting' => 'Hi, I can help you find sweets and snacks, choose a gift, or get answers about shopping with Meridian Alliance.',
    'daily_message_cap' => 100,
    'search_match_threshold' => 0.65,
    'search_trigram_weight' => 0.05,
    'max_output_tokens' => 512,
    'max_reply_characters' => 1200,
    'retention' => [
        'message_days' => (int) env('CHATBOT_MESSAGE_RETENTION_DAYS', 90),
        'unmatched_query_days' => (int) env('CHATBOT_UNMATCHED_QUERY_RETENTION_DAYS', 90),
    ],
    'knowledge' => [
        'min_similarity' => 0.55,
        'max_entries' => 50,
        'max_title_characters' => 160,
        'max_content_characters' => 2000,
    ],
    'models' => [
        'chat' => 'gemini-3.5-flash-lite',
        'embedding' => 'gemini-embedding-001',
    ],
];
