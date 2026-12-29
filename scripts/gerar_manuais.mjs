// Generate both manuals from their canonical Markdown sources. No dependencies.
// Usage: node scripts/gerar_manuais.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function renderPdf(markdown,{kind="operacional",version="7.4.0",revision="29/12/2026"}={}){
  const W=595.28,H=841.89,L=48,R=547.28,B=58,T=758;
  const brand="0.765 0.000 0.224",ink="0.118 0.180 0.255",muted="0.322 0.392 0.455",line="0.83 0.86 0.89";
  const pages=[],toc=[],stats={maxRight:0,minY:Infinity};
  const substitutions={"—":"-","–":"-","−":"-","→":" > ","×":"x","≤":"<=","≥":">=","…":"...","’":"'","‘":"'","“":'"',"”":'"',"•":"\u00b7","✓":"OK","\u00a0":" ","\u202f":" ","÷":"\u00f7"};
  const norm=s=>Array.from(s).map(c=>substitutions[c]??(c.charCodeAt(0)<=255?c:c.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^\x20-\xff]/g,"?"))).join("");
  const plain=s=>norm(s.replace(/\[([^\]]+)\]\([^)]+\)/g,"$1").replace(/\*\*|`/g,"").replace(/^\*([^*]+)\*$/,"$1"));
  const pdfstr=s=>Array.from(norm(s)).map(c=>{const n=c.charCodeAt(0);return n>126||n<32?"\\"+n.toString(8).padStart(3,"0"):/[\\()]/.test(c)?"\\"+c:c}).join("");
  // Conservative Helvetica metrics, in thousandths of an em.
  const widths={i:230,l:230,I:290,j:235,f:300,t:300,r:360,m:865,w:750,M:865,W:980," ":285,".":285,",":285,":":290,";":290,"!":300,"'":240,'"':420,"-":345,"/":300,"(":345,")":345,"[":300,"]":300,"|":285,"1":570};
  const measure=(s,size,bold=false)=>Array.from(norm(s)).reduce((n,c)=>{let k=c.normalize("NFD")[0];return n+(widths[k]??(/[A-Z]/.test(k)?735:/[0-9]/.test(k)?570:590))+(bold&&k!==" "?40:0)},0)*size/1000;
  const wrap=(s,size,max,bold=false)=>{
    const words=plain(s).trim().split(/\s+/);let out=[],cur="";
    for(let word of words){
      if(!word)continue;
      if(cur&&measure(cur+" "+word,size,bold)>max){out.push(cur);cur="";}
      while(measure(word,size,bold)>max){let n=1;while(n<word.length&&measure(word.slice(0,n+1),size,bold)<=max)n++;out.push(word.slice(0,n));word=word.slice(n);}
      cur=cur?cur+" "+word:word;
    }
    if(cur)out.push(cur);return out.length?out:[""];
  };
  let pg=null,y=T,chapter="";
  const start=()=>{pg={cmd:[],chapter};pages.push(pg);y=T;};
  const put=(s,x,yy,size=10.5,bold=false,color=ink)=>{
    if(!s)return;
    stats.maxRight=Math.max(stats.maxRight,x+measure(s,size,bold));stats.minY=Math.min(stats.minY,yy);
    if(x+measure(s,size,bold)>W-18||yy<18||yy>H-10)throw Error("Text outside page: "+s.slice(0,80));
    pg.cmd.push(`BT ${color} rg /F${bold?2:1} ${size.toFixed(2)} Tf 1 0 0 1 ${x.toFixed(2)} ${yy.toFixed(2)} Tm (${pdfstr(s)}) Tj ET`);
  };
  const rect=(x,yy,w,h,c)=>pg.cmd.push(`q ${c} rg ${x} ${yy} ${w} ${h} re f Q`);
  const rule=(yy)=>pg.cmd.push(`q ${line} RG 0.6 w ${L} ${yy} m ${R} ${yy} l S Q`);
  const ensure=n=>{if(y-n<B)start();};
  const para=(s,{size=10.5,bold=false,color=ink,indent=0,gap=7,prefix=""}={})=>{
    const leading=size*1.42, x=L+indent, max=R-x, lines=wrap(s,size,max-2,bold);
    if(lines.length>=2)ensure(leading*2+gap);
    lines.forEach((l,i)=>{ensure(leading);if(prefix&&i===0)put(prefix,L,y,size,true,brand);put(l,x,y,size,bold,color);y-=leading;});y-=gap;
  };
  const heading=(s,level)=>{
    let size=level===2?18:12.5, lines=wrap(s,size,R-L-10,true),height=lines.length*size*1.25+20;
    ensure(height+33);
    if(level===2){rect(L,y-7,4,22,brand);lines.forEach(l=>{put(l,L+12,y,size,true,brand);y-=size*1.25;});y-=6;rule(y);y-=15;}
    else{y-=5;lines.forEach(l=>{put(l,L,y,size,true,ink);y-=size*1.25;});y-=8;}
  };
  const table=(rows)=>{
    const widths3=[145,145,R-L-290],size=9.4,leading=13.2,pad=7;
    const drawRow=(cells,head)=>{
      const widthsN=cells.length===3?widths3:Array(cells.length).fill((R-L)/cells.length);
      const linesN=cells.map((c,i)=>wrap(c,size,widthsN[i]-2*pad,head));
      const h=Math.max(...linesN.map(a=>a.length))*leading+2*pad;
      if(y-h<B){start();if(!head)drawRow(rows[0],true);}
      rect(L,y-h,R-L,h,head?"0.93 0.94 0.96":"0.98 0.985 0.99");
      let x=L;linesN.forEach((ls,i)=>{ls.forEach((l,k)=>put(l,x+pad,y-pad-size-k*leading,size,head,ink));x+=widthsN[i];});
      y-=h+1;
    };
    ensure(50);rows.forEach((r,i)=>drawRow(r,i===0));y-=9;
  };
  const all=markdown.split(/\r?\n/);
  const mainTitle=all[0].replace(/^# /,"");
  const sections=all.map((s,i)=>({s,i})).filter(x=>/^## \d+\./.test(x.s));
  if(!sections.length)throw Error("No numbered sections");
  // Cover and table of contents are deliberately separate pages.
  start();
  y=692;rect(L,705,52,5,brand);
  para(kind==="operacional"?"GUIA DE UTILIZAÇÃO":"REFERÊNCIA DE CÁLCULOS",{size:11,bold:true,color:brand,gap:16});
  para(mainTitle,{size:30,bold:true,color:ink,gap:18});
  para("Versão de referência "+version+"  |  Revisão "+revision,{size:11,color:muted,gap:28});
  rule(y);y-=23;
  para(kind==="operacional"?"Procedimentos, permissões e cuidados para os colaboradores.":"Critérios de inclusão, bases de datas, fórmulas, denominadores, exemplos e cobertura dos dados.",{size:14,gap:22});
  if(kind==="operacional"){
    para("EXEMPLO VISUAL  |  Fluxo de utilização",{size:10,bold:true,color:brand,gap:12});
    for(const [n,t] of [["01","Abrir a área autorizada"],["02","Selecionar loja e filtros"],["03","Executar o procedimento"],["04","Conferir a confirmação"]]){
      rect(L,y-17,30,26,"0.94 0.95 0.96");put(n,L+7,y-1,10,true,brand);put(t,L+43,y-1,11,true);y-=37;
    }
  }else{
    para("COMO USAR ESTE MANUAL",{size:10,bold:true,color:brand,gap:10});
    para("Consulte a regra de cada indicador antes de comparar períodos ou lojas. Os exemplos são didáticos e não representam resultados da operação.",{size:12});
  }
  y-=14;para("Bigmais em Casa | Documento de referência para a operação",{size:10,color:muted});
  start();const tocPage=pg;pg.chapter="Índice";heading("Índice",2);
  const tocY=y;
  // Intro text from source is retained ahead of the first numbered section, excluding source index.
  start();
  const intro=all.slice(1,sections[0].i).filter(s=>s.trim()&&!/^## Índice/.test(s)&&!/^\d+\. \[/.test(s));
  for(const l of intro)para(l.replace(/^> /,""),{color:l.startsWith(">")?brand:ink,bold:l.startsWith(">")});
  for(let i=sections[0].i;i<all.length;i++){
    const s=all[i].trim();if(!s)continue;
    if(/^## \d+\./.test(s)){
      if(y<T-130)start();
      chapter=s.slice(3);pg.chapter=chapter;toc.push({title:chapter,page:pages.length});heading(chapter,2);continue;
    }
    if(/^### /.test(s)){heading(s.slice(4),3);continue;}
    if(s.startsWith("|")){
      let rows=[];while(i<all.length&&all[i].trim().startsWith("|")){
        const row=all[i].trim().slice(1,-1).split("|").map(c=>c.trim());
        if(!row.every(c=>/^:?-+:?$/.test(c)))rows.push(row);
        i++;
      }i--;table(rows);continue;
    }
    if(/^\d+\. /.test(s)){const [,n,t]=s.match(/^(\d+\.) (.*)$/);para(t,{indent:23,prefix:n,gap:5});continue;}
    if(/^[-*] /.test(s)){para(s.slice(2),{indent:16,prefix:"-",gap:5});continue;}
    if(/^> /.test(s)){para(s.slice(2),{color:brand,bold:true});continue;}
    para(s);
  }
  pg=tocPage;y=tocY-5;
  for(const t of toc){
    const ls=wrap(t.title,11,R-L-40,true);
    for(let k=0;k<ls.length;k++){if(y<B)throw Error("TOC exceeds one page");put(ls[k],L,y,11,true);if(k===0)put(String(t.page),R-25,y,11,true,brand);y-=15;}
    y-=7;
  }
  const objects=[null,"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>","<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",null];
  const kids=[];
  pages.forEach((p,i)=>{
    pg=p;
    rect(0,H-43,W,43,brand);put("BIGMAIS EM CASA",L,H-26,11,true,"1 1 1");
    put((kind==="operacional"?"MANUAL OPERACIONAL":"MANUAL DO DASHBOARD")+" | "+version,310,H-26,8,true,"1 1 1");
    rule(43);put("Revisão "+revision,L,28,8,false,muted);put(`${i+1} / ${pages.length}`,R-52,28,8,true,muted);
    const stream=p.cmd.join("\n")+"\n";const streamId=objects.length;objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);
    const pageId=objects.length;kids.push(pageId+" 0 R");objects.push(`<< /Type /Page /Parent 3 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 1 0 R /F2 2 0 R >> >> /Contents ${streamId} 0 R >>`);
  });
  objects[3]=`<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pages.length} >>`;
  const root=objects.length;objects.push("<< /Type /Catalog /Pages 3 0 R >>");
  const info=objects.length;objects.push(`<< /Title (${pdfstr(mainTitle)}) /Author (Bigmais em Casa) /Subject (${kind}) >>`);
  let pdf="%PDF-1.4\n%ASCII\n",offsets=[0];
  for(let i=1;i<objects.length;i++){offsets[i]=pdf.length;pdf+=`${i} 0 obj\n${objects[i]}\nendobj\n`;}
  const xref=pdf.length;pdf+=`xref\n0 ${objects.length}\n0000000000 65535 f \n`+offsets.slice(1).map(x=>String(x).padStart(10,"0")+" 00000 n \n").join("")+`trailer\n<< /Size ${objects.length} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  if(!/^[\x00-\x7f]*$/.test(pdf)||offsets.slice(1).some((x,i)=>!pdf.startsWith(`${i+1} 0 obj\n`,x))||pdf.slice(xref,xref+5)!=="xref\n"||toc.length!==sections.length)throw Error("PDF structural validation failed");
  return {pdf,pages:pages.length,toc,stats};
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
for (const [name, kind] of [['MANUAL-DO-USUARIO','operacional'],['MANUAL-DASHBOARD','tecnico']]) {
  const base = fileURLToPath(new URL('../docs/'+name, import.meta.url));
  const markdown=readFileSync(base+'.md','utf8');
  const version=JSON.parse(readFileSync(new URL('../versao.json',import.meta.url),'utf8')).versao.replace(/^v/,'').replace(/-rc\d+$/,'');
  const revision=markdown.match(/(?:Edição|Revisão):\*\*\s*(\d{2}\/\d{2}\/\d{4})/)?.[1];
  if(!revision) throw Error('Informe a data de revisão no Markdown: '+name);
  const result=renderPdf(markdown,{kind,version,revision});
  writeFileSync(base+'.pdf',result.pdf,'ascii');
  console.log(name+': '+result.pages+' páginas');
}
}
