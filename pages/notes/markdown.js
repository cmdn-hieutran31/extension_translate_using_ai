// Small Markdown → HTML renderer for Sổ tay. Escape-first: the whole source is HTML-escaped before any
// markup is added, so pasted HTML/scripts can never become live elements. Covers what notes need:
// headings, bold/italic/strike, inline code, fenced code, quotes, lists (nested by indent), task lists,
// links, images, horizontal rules, paragraphs (single newlines kept as line breaks).
// renderMarkdown(src, resolveImage) — resolveImage(url) maps `img:<id>` to a data URL.
// `node pages/notes/markdown.js` runs the self-check.
(() => {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    // Text is already escaped here, so only the scheme needs checking.
    const safeUrl = (u) => (/^(https?:|mailto:|#)/i.test(u) ? u : '#');

    // ---------- Code highlighting (```bash, ```python, …) ----------
    // A small regex tokenizer per language: comments, strings, numbers, keywords, function calls, plus a
    // few language specials (bash $VARS / commands / --flags, JSON keys, HTML tags, CSS properties…).
    // Raw code in, HTML out: every token and every gap between tokens is escaped.
    const words = (s) => new Set(s.split(' '));
    const C_COMMENT = /\/\/[^\n]*|\/\*[\s\S]*?\*\//;
    const STR_DQ = /"(?:\\.|[^"\\\n])*"/;
    const STR_SQ = /'(?:\\.|[^'\\\n])*'/;
    const NUM = /\b(?:0x[\da-fA-F]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)\b/;
    const C_FAMILY_KW = words('if else for while do switch case default break continue return goto try catch finally throw throws new delete class struct enum union interface extends implements public private protected static final abstract const volatile void int long short char float double bool boolean byte unsigned signed sizeof typedef namespace using template typename virtual override import package fn let mut impl trait pub use mod match where loop move ref self Self crate super async await func go chan defer select map range type var val fun object when is in as out null nil true false this none');
    const LANGS = {
        bash: {
            parts: [
                ['c', /(?<=^|\s)#[^\n]*/],
                ['s', /"(?:\\.|[^"\\])*"|'[^']*'/],
                ['v', /\$\{[^}\n]*\}|\$[A-Za-z_]\w*|\$[0-9@#?*!$-]/],
                ['f', /(?<=^[ \t]*|[|;&(][ \t]*|\b(?:sudo|then|do|else|time|exec)[ \t]+)[A-Za-z_./][\w./-]*/],
                ['a', /(?<=\s)--?[A-Za-z][\w-]*/],
                ['n', NUM],
            ],
            kw: words('if then else elif fi for while until do done case esac in function return local export source exit break continue select declare readonly unset shift trap eval'),
        },
        python: {
            parts: [
                ['c', /#[^\n]*/],
                ['s', /[rRbBfFuU]{0,2}(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/],
                ['a', /@[\w.]+/],
                ['n', NUM],
            ],
            kw: words('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self cls'),
        },
        js: {
            parts: [['c', C_COMMENT], ['s', /`(?:\\.|[^`\\])*`/], ['s', STR_DQ], ['s', STR_SQ], ['n', NUM]],
            kw: words('break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return super switch this throw try typeof var void while with yield async await static get set null undefined true false interface type enum implements declare readonly public private protected abstract namespace keyof as satisfies'),
        },
        json: {
            parts: [['p', /"(?:\\.|[^"\\\n])*"(?=\s*:)/], ['s', STR_DQ], ['n', /-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b/]],
            kw: words('true false null'),
        },
        html: {
            parts: [
                ['c', /<!--[\s\S]*?-->/],
                ['t', /<\/?[A-Za-z][\w:-]*|\/?>/],
                ['a', /(?<=\s)[A-Za-z_:][\w:.-]*(?==)/],
                ['s', STR_DQ],
                ['s', STR_SQ],
            ],
            kw: words(''),
            noIdent: true,
        },
        css: {
            parts: [
                ['c', /\/\*[\s\S]*?\*\//],
                ['s', STR_DQ],
                ['s', STR_SQ],
                ['k', /@[\w-]+/],
                ['p', /[\w-]+(?=\s*:[^:{]*[;}\n])/],
                ['n', /#[\da-fA-F]{3,8}\b|-?\b\d+(?:\.\d+)?(?:px|em|rem|%|vh|vw|s|ms|deg|fr)?\b/],
            ],
            kw: words('important inherit initial none auto'),
            noFn: true,
        },
        sql: {
            parts: [['c', /--[^\n]*|\/\*[\s\S]*?\*\//], ['s', STR_SQ], ['s', STR_DQ], ['n', NUM]],
            kw: words('SELECT FROM WHERE AND OR NOT INSERT INTO VALUES UPDATE SET DELETE CREATE TABLE ALTER DROP INDEX VIEW JOIN LEFT RIGHT INNER OUTER FULL ON AS GROUP BY ORDER HAVING LIMIT OFFSET DISTINCT UNION ALL NULL IS IN LIKE BETWEEN EXISTS CASE WHEN THEN ELSE END PRIMARY KEY FOREIGN REFERENCES DEFAULT ASC DESC COUNT SUM AVG MIN MAX WITH RETURNING TRUE FALSE'),
            upper: true, // keywords are case-insensitive
        },
        yaml: {
            parts: [
                ['c', /(?<=^|\s)#[^\n]*/],
                ['p', /(?<=^[ \t-]*)[\w.\-"']+(?=\s*:(?:\s|$))/],
                ['s', STR_DQ],
                ['s', STR_SQ],
                ['n', NUM],
            ],
            kw: words('true false null yes no on off'),
            noFn: true,
        },
        clike: {
            parts: [['c', C_COMMENT], ['s', STR_DQ], ['s', /'(?:\\.|[^'\\\n]){1,2}'/], ['v', /\$[A-Za-z_]\w*/], ['a', /@\w+|#\s*\w+/], ['n', NUM]],
            kw: C_FAMILY_KW,
        },
    };
    const LANG_ALIASES = {
        sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash', terminal: 'bash',
        py: 'python', python3: 'python',
        javascript: 'js', jsx: 'js', mjs: 'js', cjs: 'js', ts: 'js', typescript: 'js', tsx: 'js', node: 'js',
        xml: 'html', svg: 'html', vue: 'html', htm: 'html',
        scss: 'css', less: 'css',
        yml: 'yaml',
        c: 'clike', h: 'clike', cpp: 'clike', 'c++': 'clike', cc: 'clike', cs: 'clike', csharp: 'clike', 'c#': 'clike',
        java: 'clike', kotlin: 'clike', kt: 'clike', go: 'clike', golang: 'clike', rust: 'clike', rs: 'clike',
        swift: 'clike', php: 'clike', dart: 'clike', scala: 'clike',
    };
    const IDENT = /[A-Za-z_$][\w$]*/;
    const compiled = {};

    function highlightCode(code, lang) {
        const key = LANG_ALIASES[lang] || lang;
        const L = LANGS[key];
        if (!L) return esc(code);
        const parts = L.noIdent ? L.parts : [...L.parts, ['id', IDENT]];
        compiled[key] ??= new RegExp(parts.map(([, re]) => `(${re.source})`).join('|'), 'gm');
        const re = compiled[key];
        re.lastIndex = 0;
        let out = '';
        let last = 0;
        for (let m; (m = re.exec(code)); ) {
            if (!m[0]) {
                re.lastIndex++;
                continue;
            }
            const kind = parts[m.slice(1).findIndex((g) => g !== undefined)][0];
            let cls = kind;
            if (kind === 'id' || kind === 'f') {
                const w = m[0];
                if (L.kw.has(L.upper ? w.toUpperCase() : w)) cls = 'k'; // bash "if" at line start is a keyword, not a command
                else if (kind === 'f') cls = 'f';
                else if (!L.noFn && /^\s*\(/.test(code.slice(re.lastIndex))) cls = 'f';
                else cls = '';
            }
            out += esc(code.slice(last, m.index)) + (cls ? `<span class="tok-${cls}">${esc(m[0])}</span>` : esc(m[0]));
            last = re.lastIndex;
        }
        return out + esc(code.slice(last));
    }

    function inline(text, resolveImage) {
        const codes = [];
        let t = text.replace(/`([^`\n]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
        // Backslash escapes ("\*" = a literal *): the rich editor writes them for characters typed as text.
        const lits = [];
        t = t.replace(/\\([\\*_`~[\]#|!.+-]|&gt;)/g, (_, c) => `\u0001${lits.push(c) - 1}\u0001`);
        t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => {
            const src = url.startsWith('img:') ? resolveImage(url) : /^(https?:|data:image\/)/i.test(url) ? url : '';
            const id = url.startsWith('img:') ? ` data-img="${url.slice(4)}"` : '';
            return src ? `<img src="${src}" alt="${alt}"${id} loading="lazy">` : `<span class="md-missing">[ảnh: ${alt || url}]</span>`;
        });
        t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => `<a href="${safeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`);
        t = t.replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (_, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`);
        t = t.replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => `<strong>${a ?? b}</strong>`);
        t = t.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)|(^|[^_\w])_([^_\n]+)_(?![_\w])/g, (_, p1, a, p2, b) => `${p1 ?? p2}<em>${a ?? b}</em>`);
        t = t.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
        return t.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`).replace(/\u0001(\d+)\u0001/g, (_, i) => lits[i]);
    }

    const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

    // GFM tables: "| a | b |" header, then a delimiter row "|---|:--:|", then body rows.
    // Outer pipes are optional; "\|" is a literal pipe inside a cell.
    const splitRow = (line) =>
        line.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
    const DELIM_CELL = /^:?-+:?$/;
    function tableAt(lines, i) {
        if (!lines[i].includes('|') || i + 1 >= lines.length) return null;
        const head = splitRow(lines[i]);
        const delim = splitRow(lines[i + 1]);
        if (!delim.length || !delim.every((c) => DELIM_CELL.test(c)) || delim.length !== head.length) return null;
        const align = delim.map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : ''));
        return { head, align };
    }

    // opts.editable: output meant for the rich (contenteditable) editor — plain code blocks (no highlight
    // spans / copy button, which would break while typing) and non-editable checkboxes.
    function renderMarkdown(src, resolveImage = () => '', opts = {}) {
        const lines = esc(String(src || '').replace(/\r\n?/g, '\n')).split('\n');
        const out = [];
        let para = [];
        const flushPara = () => {
            if (para.length) out.push(`<p>${para.map((l) => inline(l, resolveImage)).join('<br>')}</p>`);
            para = [];
        };

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];

            const fence = line.match(/^\s*```\s*([\w+#.-]*)\s*$/);
            if (fence) {
                flushPara();
                const code = [];
                while (++i < lines.length && !/^\s*```\s*$/.test(lines[i])) code.push(lines[i]);
                const lang = fence[1].toLowerCase();
                // Lines were escaped up front; the highlighter wants raw text (it escapes every token itself).
                const raw = code.join('\n').replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
                if (opts.editable) {
                    out.push(`<pre data-lang="${esc(lang)}"><code>${esc(raw)}</code></pre>`);
                    continue;
                }
                const head = `<div class="md-code-head"><span class="md-code-lang">${esc(lang || 'code')}</span><button type="button" class="md-copy">Sao chép</button></div>`;
                out.push(`<div class="md-code">${head}<pre><code>${highlightCode(raw, lang)}</code></pre></div>`);
                continue;
            }
            if (!line.trim()) {
                flushPara();
                continue;
            }
            const h = line.match(/^(#{1,6})\s+(.*)$/);
            if (h) {
                flushPara();
                out.push(`<h${h[1].length}>${inline(h[2], resolveImage)}</h${h[1].length}>`);
                continue;
            }
            if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
                flushPara();
                out.push('<hr>');
                continue;
            }
            if (/^\s*&gt;/.test(line)) {
                flushPara();
                const quote = [];
                for (; i < lines.length && /^\s*&gt;/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*&gt;\s?/, ''));
                i--;
                out.push(`<blockquote>${renderMarkdown.inner(quote.join('\n'), resolveImage, opts)}</blockquote>`);
                continue;
            }
            const table = tableAt(lines, i);
            if (table) {
                flushPara();
                const cell = (tag, text, col) => {
                    const a = table.align[col];
                    return `<${tag}${a ? ` style="text-align:${a}"` : ''}>${inline(text, resolveImage)}</${tag}>`;
                };
                let html = `<div class="md-table"><table><thead><tr>${table.head.map((c, k) => cell('th', c, k)).join('')}</tr></thead><tbody>`;
                for (i += 2; i < lines.length && lines[i].trim() && lines[i].includes('|'); i++) {
                    const cells = splitRow(lines[i]);
                    // Same column count as the header: pad short rows, drop extra cells (GFM behaviour).
                    html += `<tr>${table.head.map((_, k) => cell('td', cells[k] ?? '', k)).join('')}</tr>`;
                }
                i--;
                out.push(`${html}</tbody></table></div>`);
                continue;
            }
            if (LIST_RE.test(line)) {
                flushPara();
                // Consecutive list lines; nesting from indentation (every 2+ spaces = one level).
                const stack = []; // [{tag, indent}]
                let html = '';
                for (; i < lines.length && LIST_RE.test(lines[i]); i++) {
                    const [, sp, marker, body] = lines[i].match(LIST_RE);
                    const indent = sp.replace(/\t/g, '    ').length;
                    const tag = /\d/.test(marker) ? 'ol' : 'ul';
                    while (stack.length && indent < stack[stack.length - 1].indent) html += `</li></${stack.pop().tag}>`;
                    const top = stack[stack.length - 1];
                    if (!top || indent > top.indent) {
                        html += `<${tag}>`;
                        stack.push({ tag, indent });
                    } else html += '</li>';
                    const task = body.match(/^\[( |x|X)\]\s+(.*)$/);
                    html += task
                        ? `<li class="md-task"><input type="checkbox" data-line="${i}"${task[1] === ' ' ? '' : ' checked'}${opts.editable ? ' contenteditable="false"' : ''}> ${inline(task[2], resolveImage)}`
                        : `<li>${inline(body, resolveImage)}`;
                }
                while (stack.length) html += `</li></${stack.pop().tag}>`;
                i--;
                out.push(html);
                continue;
            }
            para.push(line);
        }
        flushPara();
        return out.join('\n');
    }
    // Quote bodies are already escaped: render without escaping twice.
    renderMarkdown.inner = (escaped, resolveImage, opts) => {
        const unesc = escaped.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&');
        return renderMarkdown(unesc, resolveImage, opts);
    };

    // ---------- HTML → Markdown (rich editor back to storage) ----------
    // Walks the contenteditable DOM (our own rendered HTML plus what execCommand / paste adds: <b>, <i>,
    // <strike>, <div>, <br>…) and writes the Markdown subset renderMarkdown understands. Characters
    // typed as plain text that would read as Markdown are backslash-escaped. Browser-only (needs a DOM).
    function htmlToMarkdown(root) {
        const SKIP = new Set(['SCRIPT', 'STYLE', 'META', 'TITLE', 'NOSCRIPT', 'TEMPLATE', 'LINK', 'HEAD', 'SVG', 'IFRAME', 'OBJECT']);
        const BLOCK = new Set(['P', 'DIV', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'UL', 'OL', 'BLOCKQUOTE', 'PRE', 'TABLE', 'HR', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'FIGURE']);
        const escText = (t) =>
            t.replace(/ /g, ' ')
                .replace(/([\\*`~[\]|])/g, '\\$1')
                .replace(/(^|[^\w])_|_(?=[^\w]|$)/g, (m) => m.replace('_', '\\_'));
        // Line-start characters that would turn a paragraph into a heading / list / quote.
        const escLineStart = (line) => line.replace(/^(\s*)([#>+-]|\d+\.)(?=\s)/, (_, sp, mk) => sp + (/\d/.test(mk) ? mk.replace('.', '\\.') : '\\' + mk));
        const wrapInline = (mark, inner) => {
            const m = inner.match(/^(\s*)([\s\S]*?)(\s*)$/);
            return m[2] ? `${m[1]}${mark}${m[2]}${mark}${m[3]}` : inner;
        };

        function inline(node) {
            let s = '';
            node.childNodes.forEach((n) => {
                if (n.nodeType === Node.TEXT_NODE) return (s += escText(n.data.replace(/\s*\n\s*/g, ' ')));
                if (n.nodeType !== Node.ELEMENT_NODE || SKIP.has(n.tagName)) return;
                const tag = n.tagName;
                if (tag === 'BR') s += '\n';
                else if (tag === 'B' || tag === 'STRONG') s += wrapInline('**', inline(n));
                else if (tag === 'I' || tag === 'EM') s += wrapInline('*', inline(n));
                else if (tag === 'S' || tag === 'DEL' || tag === 'STRIKE') s += wrapInline('~~', inline(n));
                else if (tag === 'CODE') s += n.textContent ? '`' + n.textContent.replace(/`/g, "'") + '`' : '';
                else if (tag === 'A') {
                    const href = n.getAttribute('href') || '';
                    const label = inline(n).trim() || href;
                    s += /^(https?:|mailto:)/i.test(href) ? `[${label}](${href.replace(/[()\s]/g, encodeURIComponent)})` : label;
                } else if (tag === 'IMG') s += imageMd(n);
                else if (tag === 'INPUT' || tag === 'BUTTON') return;
                else if (BLOCK.has(tag)) s += (s && !s.endsWith('\n') ? '\n' : '') + inline(n) + '\n';
                else s += inline(n); // span, font, mark, u… : keep the text, drop the styling
            });
            return s;
        }
        function imageMd(img) {
            const alt = (img.getAttribute('alt') || 'ảnh').replace(/[[\]]/g, '');
            const id = img.dataset.img;
            const src = img.getAttribute('src') || '';
            if (id) return `![${alt}](img:${id})`;
            return /^https?:/i.test(src) ? `![${alt}](${src})` : '';
        }
        const paragraph = (node) =>
            inline(node).split('\n').map((l) => escLineStart(l.trim())).join('\n').replace(/^\n+|\n+$/g, '');

        function list(node, depth) {
            const lines = [];
            let n = 1;
            [...node.children].forEach((li) => {
                if (li.tagName !== 'LI') return;
                const box = li.querySelector(':scope > input[type="checkbox"]');
                const task = box || li.classList.contains('md-task') ? (box?.checked ? '[x] ' : '[ ] ') : '';
                const marker = node.tagName === 'OL' ? `${n++}. ` : '- ';
                const clone = li.cloneNode(true);
                clone.querySelectorAll(':scope > ul, :scope > ol').forEach((x) => x.remove());
                const text = inline(clone).replace(/\s*\n\s*/g, ' ').trim();
                lines.push(`${'  '.repeat(depth)}${marker}${task}${text}`);
                li.querySelectorAll(':scope > ul, :scope > ol').forEach((sub) => lines.push(list(sub, depth + 1)));
            });
            return lines.join('\n');
        }

        function table(node) {
            const rows = [...node.rows].map((r) => [...r.cells].map((c) => inline(c).replace(/\s*\n\s*/g, ' ').trim()));
            if (!rows.length) return '';
            const cols = Math.max(...rows.map((r) => r.length));
            const head = node.rows[0];
            const align = [...head.cells].map((c) => ({ center: ':---:', right: '---:', left: ':---' })[c.style.textAlign] || '---');
            while (align.length < cols) align.push('---');
            const line = (cells) => `| ${Array.from({ length: cols }, (_, k) => cells[k] || ' ').join(' | ')} |`;
            return [line(rows[0]), `| ${align.join(' | ')} |`, ...rows.slice(1).map(line)].join('\n');
        }

        function blocks(node) {
            const out = [];
            let loose = null; // inline content sitting directly in a block container (Chrome does this)
            const flush = () => {
                if (loose) {
                    const p = paragraph(loose);
                    if (p.trim()) out.push(p);
                }
                loose = null;
            };
            node.childNodes.forEach((n) => {
                const tag = n.nodeType === Node.ELEMENT_NODE ? n.tagName : '';
                if (SKIP.has(tag) || n.nodeType === Node.COMMENT_NODE) return;
                if (!tag || !BLOCK.has(tag)) {
                    if (tag === 'BR' && loose) loose.append(document.createElement('br'));
                    else if (tag !== 'BR' || loose) (loose ??= document.createElement('p')).append(n.cloneNode(true));
                    return;
                }
                flush();
                let md = '';
                if (/^H[1-6]$/.test(tag)) md = '#'.repeat(Number(tag[1])) + ' ' + inline(n).replace(/\s*\n\s*/g, ' ').trim();
                else if (tag === 'UL' || tag === 'OL') md = list(n, 0);
                else if (tag === 'BLOCKQUOTE') md = blocks(n).split('\n').map((l) => (l ? '> ' + l : '>')).join('\n');
                else if (tag === 'PRE') {
                    const code = (n.innerText || n.textContent).replace(/\n$/, '');
                    md = '```' + (n.dataset.lang || '') + '\n' + code + '\n```';
                } else if (tag === 'TABLE') md = table(n);
                else if (tag === 'HR') md = '---';
                else if ([...n.children].some((c) => BLOCK.has(c.tagName))) md = blocks(n); // div wrapping blocks
                else md = paragraph(n);
                if (md.trim()) out.push(md);
            });
            flush();
            return out.join('\n\n');
        }

        return blocks(root).replace(/\n{3,}/g, '\n\n').trim();
    }

    globalThis.renderMarkdown = renderMarkdown;
    globalThis.htmlToMarkdown = htmlToMarkdown;

    if (typeof module !== 'undefined' && require.main === module) {
        const assert = require('assert');
        const r = (s) => renderMarkdown(s, (u) => (u === 'img:1' ? 'data:image/png;base64,AA' : ''));
        assert.strictEqual(r('# Tiêu đề'), '<h1>Tiêu đề</h1>');
        assert.strictEqual(r('**đậm** và *nghiêng* ~~gạch~~ `a*b*`'), '<p><strong>đậm</strong> và <em>nghiêng</em> <del>gạch</del> <code>a*b*</code></p>');
        assert.strictEqual(r('<img src=x onerror=alert(1)>'), '<p>&lt;img src=x onerror=alert(1)&gt;</p>');
        assert.ok(r('[x](javascript:alert(1))').includes('href="#"')); // unsafe scheme neutralized
        assert.strictEqual(r('![mèo](img:1)'), '<p><img src="data:image/png;base64,AA" alt="mèo" data-img="1" loading="lazy"></p>');
        assert.strictEqual(r('![x](img:9)'), '<p><span class="md-missing">[ảnh: x]</span></p>');
        assert.strictEqual(r('- a\n  - b\n- c'), '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>');
        assert.strictEqual(r('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
        assert.strictEqual(r('- [ ] làm\n- [x] xong'), '<ul><li class="md-task"><input type="checkbox" data-line="0"> làm</li><li class="md-task"><input type="checkbox" data-line="1" checked> xong</li></ul>');
        assert.strictEqual(r('dòng 1\ndòng 2\n\nđoạn 2'), '<p>dòng 1<br>dòng 2</p>\n<p>đoạn 2</p>');
        // Code blocks: label + copy button, per-language tokens, always escaped
        const code = (s) => r(s).replace(/^[\s\S]*?<code>|<\/code>[\s\S]*$/g, '');
        assert.strictEqual(code('```\n<b>x</b>\n```'), '&lt;b&gt;x&lt;/b&gt;');
        assert.ok(r('```bash\nls\n```').includes('<span class="md-code-lang">bash</span><button type="button" class="md-copy">Sao chép</button>'));
        assert.strictEqual(code('```python\ndef hi(name):  # chào\n    return f"Hi {name}"\n```'),
            '<span class="tok-k">def</span> <span class="tok-f">hi</span>(name):  <span class="tok-c"># chào</span>\n    <span class="tok-k">return</span> <span class="tok-s">f&quot;Hi {name}&quot;</span>');
        assert.strictEqual(code('```bash\nif [ -f "$HOME/.zshrc" ]; then echo $# done; fi # cuối\nsudo apt install git --yes\n```'),
            '<span class="tok-k">if</span> [ <span class="tok-a">-f</span> <span class="tok-s">&quot;$HOME/.zshrc&quot;</span> ]; <span class="tok-k">then</span> <span class="tok-f">echo</span> <span class="tok-v">$#</span> <span class="tok-k">done</span>; <span class="tok-k">fi</span> <span class="tok-c"># cuối</span>\n<span class="tok-f">sudo</span> <span class="tok-f">apt</span> install git <span class="tok-a">--yes</span>');
        assert.strictEqual(code('```json\n{"a": "b", "n": 1, "ok": true}\n```'),
            '{<span class="tok-p">&quot;a&quot;</span>: <span class="tok-s">&quot;b&quot;</span>, <span class="tok-p">&quot;n&quot;</span>: <span class="tok-n">1</span>, <span class="tok-p">&quot;ok&quot;</span>: <span class="tok-k">true</span>}');
        assert.strictEqual(code('```js\nconst x = "</script><img onerror=1>"; // ok\n```'),
            '<span class="tok-k">const</span> x = <span class="tok-s">&quot;&lt;/script&gt;&lt;img onerror=1&gt;&quot;</span>; <span class="tok-c">// ok</span>');
        assert.strictEqual(code('```html\n<a href="x">hi</a>\n```'),
            '<span class="tok-t">&lt;a</span> <span class="tok-a">href</span>=<span class="tok-s">&quot;x&quot;</span><span class="tok-t">&gt;</span>hi<span class="tok-t">&lt;/a</span><span class="tok-t">&gt;</span>');
        assert.strictEqual(code('```sql\nselect * from users -- tất cả\n```'),
            '<span class="tok-k">select</span> * <span class="tok-k">from</span> users <span class="tok-c">-- tất cả</span>');
        assert.strictEqual(code('```c++\nint main() { return 0; }\n```'),
            '<span class="tok-k">int</span> <span class="tok-f">main</span>() { <span class="tok-k">return</span> <span class="tok-n">0</span>; }');
        assert.strictEqual(code('```brainfuck\n<+>\n```'), '&lt;+&gt;'); // unknown language: plain, escaped
        assert.strictEqual(r('> trích *dẫn*'), '<blockquote><p>trích <em>dẫn</em></p></blockquote>');
        assert.strictEqual(r('snake_case_word'), '<p>snake_case_word</p>');
        assert.strictEqual(r('xem https://example.com.'), '<p>xem <a href="https://example.com" target="_blank" rel="noopener noreferrer">https://example.com</a>.</p>');
        assert.strictEqual(r('---'), '<hr>');
        // Backslash escapes written by the visual editor for characters typed as plain text
        assert.strictEqual(r('giá 5\\*3 \\[x\\] a\\_b'), '<p>giá 5*3 [x] a_b</p>');
        assert.strictEqual(r('\\# không phải tiêu đề'), '<p># không phải tiêu đề</p>');
        assert.strictEqual(r('\\- không phải danh sách'), '<p>- không phải danh sách</p>');
        assert.strictEqual(r('`\\*` giữ nguyên trong mã'), '<p><code>\\*</code> giữ nguyên trong mã</p>');
        // Editable output (visual editor): plain code blocks, non-editable checkboxes
        assert.strictEqual(renderMarkdown('```bash\necho 1\n```', () => '', { editable: true }), '<pre data-lang="bash"><code>echo 1</code></pre>');
        assert.ok(renderMarkdown('- [ ] a', () => '', { editable: true }).includes('contenteditable="false"'));
        // Tables (the user's exact input, then alignment / escaped pipe / no outer pipes / not-a-table)
        assert.strictEqual(r('| name | std |\n|----|---|\n|Trần Hữu Hiếu|0123123123|'),
            '<div class="md-table"><table><thead><tr><th>name</th><th>std</th></tr></thead><tbody><tr><td>Trần Hữu Hiếu</td><td>0123123123</td></tr></tbody></table></div>');
        assert.strictEqual(r('a | b\n:-- | --:\n1 \\| 2 | **3**\n4'),
            '<div class="md-table"><table><thead><tr><th style="text-align:left">a</th><th style="text-align:right">b</th></tr></thead><tbody><tr><td style="text-align:left">1 | 2</td><td style="text-align:right"><strong>3</strong></td></tr></tbody></table></div>\n<p>4</p>'); // a line without "|" ends the table
        assert.ok(r('| a | b |\n|---|---|\n| x |').includes('<td>x</td><td></td>')); // short row padded
        assert.strictEqual(r('a | b\nkhông phải bảng'), '<p>a | b<br>không phải bảng</p>');
        assert.ok(!r('| a | b |\n|---|').includes('<table>')); // column count mismatch → not a table
        assert.ok(r('| <b>x</b> |\n|---|').includes('&lt;b&gt;x&lt;/b&gt;')); // cells stay escaped
        console.log('markdown.js self-checks passed');
    }
})();
