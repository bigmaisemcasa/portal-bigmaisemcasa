import {criarConsultaCliente} from './handler.mjs';
Deno.serve(criarConsultaCliente({env:n=>Deno.env.get(n),fetcher:fetch,cryptoImpl:crypto}));
