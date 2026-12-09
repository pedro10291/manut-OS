const fs = require('fs');
const path = require('path');

function checkFile(filePath) {
    const buf = fs.readFileSync(filePath);
    let validUtf8 = true;
    for (let i = 0; i < buf.length; i++) {
        const b = buf[i];
        if (b > 127) {
            // Check basic UTF-8 validity for Latin characters
            if ((b & 0xE0) === 0xC0) {
                if (i+1 < buf.length && (buf[i+1] & 0xC0) === 0x80) { i++; continue; }
            }
            if ((b & 0xF0) === 0xE0) {
                if (i+2 < buf.length && (buf[i+1] & 0xC0) === 0x80 && (buf[i+2] & 0xC0) === 0x80) { i+=2; continue; }
            }
            if ((b & 0xF8) === 0xF0) {
                if (i+3 < buf.length && (buf[i+1] & 0xC0) === 0x80 && (buf[i+2] & 0xC0) === 0x80 && (buf[i+3] & 0xC0) === 0x80) { i+=3; continue; }
            }
            validUtf8 = false;
            break;
        }
    }
    
    const content = buf.toString('utf8');
    const hasReplacement = content.includes('\uFFFD');
    const hasWeirdLatin = content.includes('Ã') || content.includes('Â');
    
    if (!validUtf8 || hasReplacement || hasWeirdLatin) {
        console.log(`❌ ${filePath}`);
        if (!validUtf8) console.log(`   Motivo: O arquivo está salvo em formato não-UTF-8 (provavelmente Windows-1252/ISO-8859-1). Bytes inválidos detectados.`);
        if (hasReplacement) console.log(`   Motivo: Lido como UTF-8, gera caracteres de substituição ().`);
        if (hasWeirdLatin && validUtf8) console.log(`   Motivo: O arquivo foi codificado como UTF-8 duas vezes (Mojibake), gerando Ã ou Â.`);
    }
}

function walk(dir) {
    const files = fs.readdirSync(dir);
    for (const f of files) {
        if (f.startsWith('.') || f === 'node_modules' || f.endsWith('.png') || f.endsWith('.ico') || f.endsWith('.svg')) continue;
        const p = path.join(dir, f);
        if (fs.statSync(p).isDirectory()) walk(p);
        else if (f.endsWith('.html') || f.endsWith('.js') || f.endsWith('.css') || f.endsWith('.md')) checkFile(p);
    }
}

walk('.');
