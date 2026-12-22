import { parser, GFM } from '@lezer/markdown';
import type { SyntaxNode } from '@lezer/common';

export interface Segment { text: string; from: number; to: number }
export interface Options { readInlineCode: boolean; skipCodeBlocks: boolean; announceHeadings: boolean }
const md = parser.configure(GFM);
const sentences = new Intl.Segmenter('en', {granularity:'sentence'});
const omit = /^(Image|URL|Autolink|HTMLTag|Comment|LinkLabel|LinkTitle|TaskMarker|\w+Mark)$/;
const entities: Record<string,string> = {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '};

function decode(entity:string) {
    const name = entity.slice(1,-1);
    if (!name.startsWith('#')) return entities[name] ?? entity;
    const code = Number(name.slice(1).replace(/^x/i,'0x'));
    return code > 0 && code <= 0x10ffff && !(code>=0xd800 && code<=0xdfff)
        ? String.fromCodePoint(code) : ' ';
}

export function narrate(raw:string, opts:Options, start=0, end=raw.length):Segment[] {
    const result:Segment[] = [];
    const front = /^(?:\uFEFF)?---[ \t]*\r?\n(?:[\s\S]*?\n)?(?:---|\.\.\.)[ \t]*(?=\r?\n|$)/.exec(raw);
    const base = front?.index===0 ? front[0].length : 0;
    const source = raw.slice(base);
    start -= base;
    end -= base;

    function paragraph(node:SyntaxNode) {
        let clean='';
        const offsets:number[]=[];
        function add(text:string, at:number) {
            for(let i=0; i<text.length; i++) {
                const space = /\s/.test(text[i]);
                if(space && (!clean || clean.endsWith(' '))) continue;
                offsets.push(at+i);
                clean += space ? ' ' : text[i];
            }
        }
        function gap(a:number,b:number) {
            a=Math.max(a,start); b=Math.min(b,end);
            if(b>a) add(source.slice(a,b),a);
        }
        function inline(n:SyntaxNode,depth:number) {
            if(n.to<=start || n.from>=end) return;
            if(depth>100) throw Error('depth');
            if(omit.test(n.name) || (n.name==='InlineCode' && !opts.readInlineCode)) return;
            if(n.name==='Escape') return gap(n.from+1,n.to);
            if(n.name==='Entity' && start<=n.from && end>=n.to) {
                const previous=offsets.length;
                add(decode(source.slice(n.from,n.to)),n.from);
                if(offsets.length>previous) offsets[offsets.length-1]=n.to-1;
                return;
            }
            if(n.name==='HardBreak') return add(' ',n.from);
            let pos=n.from;
            for(let child=n.firstChild;child;child=child.nextSibling) {
                gap(pos,child.from);
                inline(child,depth+1);
                pos=child.to;
            }
            gap(pos,n.to);
        }
        inline(node,0);
        let first=true;
        function push(a:number,b:number) {
            while(a<b && clean[a]===' ') a++;
            while(b>a && clean[b-1]===' ') b--;
            while(b>a) {
                let cut=Math.min(b,a+210);
                if(cut<b) {
                    const space=clean.lastIndexOf(' ',cut);
                    if(space>a+80) cut=space;
                    if(/[\uD800-\uDBFF]/.test(clean[cut-1])) cut--;
                }
                const words=clean.slice(a,cut).trim();
                if(/[\p{L}\p{N}]/u.test(words)) {
                    const lead=first && opts.announceHeadings && node.name.includes('Heading')
                        ? 'Heading '+node.name.slice(-1)+'. ' : '';
                    result.push({text:lead+words,from:offsets[a]+base,to:offsets[cut-1]+base+1});
                    first=false;
                }
                a=cut;
                while(a<b && clean[a]===' ') a++;
            }
        }
        let begin=0;
        for(const part of sentences.segment(clean)) {
            const at=part.index+part.segment.length;
            if(at<clean.length && /\b(?:Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|vs|e\.g|i\.e|[A-Z])\.\s*$/i.test(part.segment)) continue;
            push(begin,at);
            begin=at;
        }
    }
    md.parse(source).iterate({enter(ref) {
        if(ref.to<=start || ref.from>=end) return false;
        if(/^(Paragraph|Task|(?:ATX|Setext)Heading\d)$/.test(ref.name)) {
            paragraph(ref.node);
            return false;
        }
        if(ref.name==='CodeBlock' || ref.name==='FencedCode') {
            if(!opts.skipCodeBlocks) result.push({text:'Code block.',from:base+Math.max(ref.from,start),to:base+Math.min(ref.to,end)});
            return false;
        }
        if(/^(Table|HTMLBlock|CommentBlock|LinkReference|ProcessingInstructionBlock)$/.test(ref.name)) return false;
    }});
    return result;
}
