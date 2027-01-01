import {criarHandler} from './handler.mjs';
Deno.serve(criarHandler({env:n=>Deno.env.get(n),fetcher:fetch,cryptoImpl:crypto}));
