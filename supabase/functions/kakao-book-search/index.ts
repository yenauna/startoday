import {createBookSearchHandler} from './handler.mjs';
import {createCoverDecoder} from './cover-palette.mjs';
import jpeg from 'npm:jpeg-js@0.4.4';
// @ts-types="npm:@types/pngjs@6.0.5"
import png from 'npm:pngjs@7.0.0';
import {Buffer} from 'node:buffer';

Deno.serve(createBookSearchHandler({
  apiKey: Deno.env.get('KAKAO_REST_API_KEY'),
  databaseUrl: Deno.env.get('SUPABASE_URL'),
  anonKey: Deno.env.get('SUPABASE_ANON_KEY'),
  allowedOrigins: Deno.env.get('BOOK_SEARCH_ALLOWED_ORIGINS') || 'https://yenauna.github.io',
  decodeImage: createCoverDecoder(jpeg.decode, (bytes:Uint8Array)=>png.PNG.sync.read(Buffer.from(bytes)))
}));
