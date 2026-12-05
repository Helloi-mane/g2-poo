// gera os PDFs do guia do projeto a partir dos HTML da pasta fonte/
// rodar (na pasta projeto): deno task guia
//
// como funciona:
// 1. lê cada fonte/*.html
// 2. troca cada <codigo arquivo="main.ts" de="..." ate="..."></codigo> pelo trecho REAL do arquivo,
//    com as linhas numeradas e colorido. assim o código do PDF é sempre o código de verdade
// 3. salva o HTML pronto numa pasta temporária e pede pro Chrome/Chromium "imprimir" em PDF
//
// se um trecho não for encontrado (porque alguém mudou o código), o script para e avisa qual foi

import { existsSync } from "node:fs";

const PASTA_GUIA = new URL(".", import.meta.url).pathname; //projeto/docs/guia/
const PASTA_PROJETO = new URL("../../", import.meta.url).pathname; //projeto/

const GUIAS = ["01-visao-geral-e-testes", "02-backend", "03-frontend"];

// ---------- achar o trecho no arquivo ----------

interface trecho {
    linhas: string[];
    primeira: number; //número da primeira linha no arquivo
}

//acha a linha que contém "de" e vai até a linha que contém "ate" (ou "max" linhas)
//"apos" serve pra pular até uma linha antes de começar a procurar (quando o "de" aparece mais de uma vez)
function achar_trecho(arquivo: string, de: string, ate: string | null, max: number, apos: string | null): trecho {

    const caminho = PASTA_PROJETO + arquivo;

    if(!existsSync(caminho))
        throw new Error(`arquivo não existe: ${arquivo}`);

    const linhas = Deno.readTextFileSync(caminho).replace(/\r\n/g, "\n").split("\n");

    let comeco_busca = 0;

    if(apos) {
        const i = linhas.findIndex((l) => l.includes(apos));
        if(i === -1)
            throw new Error(`${arquivo}: não achei a linha de "apos": ${apos}`);
        comeco_busca = i;
    }

    let inicio = -1;

    for(let i = comeco_busca; i < linhas.length; i++) {
        if(linhas[i].includes(de)) {
            inicio = i;
            break;
        }
    }

    if(inicio === -1)
        throw new Error(`${arquivo}: não achei o começo do trecho: ${de}`);

    let fim = Math.min(inicio + max - 1, linhas.length - 1);

    //o fim é procurado a partir da linha DEPOIS do começo (pra pegar uma linha só, use max="1")
    if(ate) {
        let achou = false;
        for(let i = inicio + 1; i < linhas.length && i < inicio + max; i++) {
            //ate="}" ou "})": é a chave que fecha o bloco, ou seja, com a mesma indentação da linha de começo
            const indentacao = linhas[inicio].length - linhas[inicio].trimStart().length;
            const linha_bate = ate.length <= 3
                ? linhas[i].trim() === ate && linhas[i].length - linhas[i].trimStart().length === indentacao
                : linhas[i].includes(ate);
            if(linha_bate) {
                fim = i;
                achou = true;
                break;
            }
        }
        if(!achou)
            throw new Error(`${arquivo}: não achei o fim do trecho "${ate}" depois de "${de}"`);
    }

    return { linhas: linhas.slice(inicio, fim + 1), primeira: inicio + 1 };
}

// ---------- cores do código ----------

function escapar(texto: string): string {
    return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const PALAVRAS = new Set([
    "abstract", "async", "await", "break", "case", "catch", "class", "const", "constructor", "continue", "default",
    "else", "export", "extends", "false", "for", "from", "function", "if", "implements", "import", "interface",
    "let", "new", "null", "of", "private", "readonly", "return", "static", "super", "switch", "this", "throw",
    "true", "try", "type", "typeof", "undefined", "while", "instanceof", "get", "as", "in",
]);

//pinta uma linha: comentários, textos entre aspas, números e palavras-chave
function colorir(linha: string): string {

    const partes = /(\/\/.*$|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_]\w*\b)/g;
    let saida = "";
    let ultimo = 0;

    for(const m of linha.matchAll(partes)) {

        const pedaco = m[0];
        saida += escapar(linha.slice(ultimo, m.index));

        if(pedaco.startsWith("//"))
            saida += `<span class="c-com">${escapar(pedaco)}</span>`;
        else if(/^["'`]/.test(pedaco))
            saida += `<span class="c-txt">${escapar(pedaco)}</span>`;
        else if(/^\d/.test(pedaco))
            saida += `<span class="c-num">${pedaco}</span>`;
        else if(PALAVRAS.has(pedaco))
            saida += `<span class="c-pal">${pedaco}</span>`;
        else
            saida += escapar(pedaco);

        ultimo = (m.index ?? 0) + pedaco.length;
    }

    return saida + escapar(linha.slice(ultimo));
}

// ---------- montar o HTML ----------

//lê um atributo de uma tag: <codigo arquivo="x"> -> "x"
function atributo(tag: string, nome: string): string | null {
    const m = new RegExp(`\\b${nome}="([^"]*)"`).exec(tag);
    if(!m) return null;
    return m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

function bloco_de_codigo(tag: string): string {

    const arquivo = atributo(tag, "arquivo")!;
    const de = atributo(tag, "de")!;
    const ate = atributo(tag, "ate");
    const apos = atributo(tag, "apos");
    const max = Number(atributo(tag, "max") ?? "400");
    const titulo = atributo(tag, "titulo");

    const t = achar_trecho(arquivo, de, ate, max, apos);

    //tira a indentação que todas as linhas têm em comum (fica mais fácil de ler)
    let menor = Infinity;
    for(const l of t.linhas) {
        if(l.trim() === "") continue;
        menor = Math.min(menor, l.length - l.trimStart().length);
    }
    if(menor === Infinity) menor = 0;

    let corpo = "";
    for(let i = 0; i < t.linhas.length; i++) {
        corpo += `<span class="ln">${t.primeira + i}</span>${colorir(t.linhas[i].slice(menor))}\n`;
    }

    const fim = t.primeira + t.linhas.length - 1;
    const legenda = `${arquivo} · ${t.linhas.length === 1 ? "linha " + t.primeira : "linhas " + t.primeira + "–" + fim}`;

    return `<figure class="codigo"><figcaption>${titulo ? `<b>${titulo}</b> — ` : ""}${legenda}</figcaption><pre>${corpo}</pre></figure>`;
}

function montar(html: string): string {
    //<codigo ...></codigo> ou <codigo ... />
    return html.replace(/<codigo\b[^>]*?(?:\/>|><\/codigo>)/g, (tag) => bloco_de_codigo(tag));
}

// ---------- achar o navegador ----------

function achar_chrome(): string {

    const candidatos = [
        Deno.env.get("CHROME") ?? "",
        `${Deno.env.get("HOME")}/.cache/ms-playwright/chromium-1254/chrome-linux64/chrome`,
        "/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable",
        "/usr/bin/brave", "/usr/bin/brave-browser",
        "C:/Program Files/Google/Chrome/Application/chrome.exe",
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ];

    for(const c of candidatos) {
        if(c && existsSync(c)) return c;
    }

    //qualquer chromium do playwright
    const pasta = `${Deno.env.get("HOME")}/.cache/ms-playwright`;
    if(existsSync(pasta)) {
        for(const d of Deno.readDirSync(pasta)) {
            const c = `${pasta}/${d.name}/chrome-linux64/chrome`;
            if(d.name.startsWith("chromium-") && existsSync(c)) return c;
        }
    }

    throw new Error("Não achei o Chrome/Chromium. Rode com CHROME=/caminho/do/chrome deno task guia");
}

// ---------- gerar ----------

const chrome = achar_chrome();
const temporaria = await Deno.makeTempDir({ prefix: "unifood-guia-" });

//o HTML pronto fica na pasta temporária, mas o CSS e as fontes continuam na pasta fonte/
const base = `<base href="file://${PASTA_GUIA}fonte/">`;

for(const nome of GUIAS) {

    const fonte = Deno.readTextFileSync(`${PASTA_GUIA}fonte/${nome}.html`);
    const pronto = montar(fonte).replace("<head>", "<head>\n" + base);
    const html_pronto = `${temporaria}/${nome}.html`;

    Deno.writeTextFileSync(html_pronto, pronto);

    const saida = `${PASTA_GUIA}${nome}.pdf`;
    const r = await new Deno.Command(chrome, {
        args: [
            "--headless", "--disable-gpu", "--no-sandbox",
            "--no-pdf-header-footer", "--generate-pdf-document-outline",
            "--allow-file-access-from-files",
            "--virtual-time-budget=5000", //espera as fontes carregarem
            `--print-to-pdf=${saida}`,
            `file://${html_pronto}`,
        ],
        stdout: "null",
        stderr: "piped",
    }).output();

    if(!r.success || !existsSync(saida))
        throw new Error(`o Chrome não gerou ${nome}.pdf:\n${new TextDecoder().decode(r.stderr)}`);

    console.log(`ok  ${nome}.pdf`);
}

Deno.removeSync(temporaria, { recursive: true });
