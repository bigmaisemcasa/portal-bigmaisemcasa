import {criarHandler} from './handler.mjs';
import {prepararImportacao} from './importador-csv.mjs';
Deno.serve(criarHandler({env:n=>Deno.env.get(n),fetcher:fetch,cryptoImpl:crypto,normalizar:prepararImportacao,gravacao:Deno.env.get('BIGMAIS_PRODUCAO_GRAVACAO_ATIVA')==='sim',permissoesV2:true,permissoesV2Escrita:true,permissoesV2Importacao:true,pilotoReal:true}));
