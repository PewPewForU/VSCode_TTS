const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {narrate}=require(path.resolve(process.argv[2],'out/markdown.js'));
const opts={skipCodeBlocks:true,readInlineCode:true,announceHeadings:false};
const texts=raw=>narrate(raw,opts).map(s=>s.text);
const sample=fs.readFileSync(path.join(__dirname,'fixtures/technical.md'),'utf8');
test('technical prose and Markdown exclusions',()=>{
    const all=texts(sample);
    assert.equal(all.length,9);
    assert.equal(all[1],'Dr. Lee measured 3.14 seconds.');
    assert.ok(all[3].includes('test notes.'));
    assert.doesNotMatch(all.join(' '),/silent|invalid|hidden|metadata/i);
    assert.deepEqual(texts('    skip this\n\n> **Hello** world.\n\n- [x] Item'),['Hello world.','Item']);
});
test('selection, CRLF, Unicode and source spans',()=>{
    const raw='🎧 Café.\r\n\r\n**First**. Second [link](https://example.invalid/).';
    const all=narrate(raw,opts);
    assert.equal(raw.slice(all[2].from,all[2].from+6),'Second');
    const start=raw.indexOf('irst'), end=raw.indexOf('ond');
    const clips=narrate(raw,opts,start,end);
    assert.deepEqual(clips.map(c=>c.text),['irst.','Sec']);
    assert.ok(clips.every(s=>s.from>=start&&s.to<=end));
    assert.deepEqual(narrate(raw,opts,raw.indexOf('https'),raw.length-2),[]);
});
test('options and inert content',()=>{
    const input='# Header\n\nHello `readFile` there.\n\n~~~\nrun\n~~~';
    const out=narrate(input,{skipCodeBlocks:false,readInlineCode:false,announceHeadings:true});
    assert.deepEqual(out.map(x=>x.text),['Heading 1. Header','Hello there.','Code block.']);
    assert.deepEqual(texts('Test ![image](file:///x) [label](command:fake) <!--secret--> ok.'),['Test label ok.']);
    assert.deepEqual(texts('A &amp; B on https://example.invalid/path now.'),['A & B on now.']);
});
test('pathological long token and large document preserve order',()=>{
    const input='a'.repeat(4000)+'😀'+'b'.repeat(2000);
    const chunks=texts(input);
    assert.equal(chunks.join(''),input);
    assert.ok(chunks.every(t=>t.length<=210));
    const docs=Array.from({length:900},(_,i)=>'Technical section '+i+' covers testing and review.');
    assert.deepEqual(texts(docs.join('\r\n\r\n')),docs);
});
