import {createBookSearchHandler} from './handler.mjs';

Deno.serve(createBookSearchHandler({
  apiKey: Deno.env.get('KAKAO_REST_API_KEY'),
  databaseUrl: Deno.env.get('SUPABASE_URL'),
  anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
  allowedOrigins: Deno.env.get('BOOK_SEARCH_ALLOWED_ORIGINS') || 'https://yenauna.github.io'
}));
