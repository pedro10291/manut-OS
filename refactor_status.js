const fs = require('fs');
const path = require('path');

const jsDir = path.join(__dirname, 'js');
const files = fs.readdirSync(jsDir).filter(f => f.endsWith('.js') && f !== 'status.js');

const replacements = {
  "'aberta'": 'STATUS.ABERTA',
  "'atribuida'": 'STATUS.ATRIBUIDA',
  "'andamento'": 'STATUS.ANDAMENTO',
  "'em_andamento'": 'STATUS.ANDAMENTO',
  "'aguardando_assinatura'": 'STATUS.AGUARDANDO_ASSINATURA',
  "'finalizada'": 'STATUS.FINALIZADA',
  "'concluida'": 'STATUS.FINALIZADA',
  "'fechada'": 'STATUS.FECHADA',
  "'cancelada'": 'STATUS.CANCELADA',
  "'aguardando'": 'STATUS.AGUARDANDO'
};

const regex = new RegExp(Object.keys(replacements).join('|'), 'g');

files.forEach(file => {
  const filePath = path.join(jsDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  
  if (regex.test(content)) {
    // Reset regex index if used test
    regex.lastIndex = 0;
    let newContent = content.replace(regex, match => replacements[match]);
    
    // Check if STATUS is imported
    if (!newContent.includes('import { STATUS')) {
      // Find the first import, or if none, put it at the top
      if (newContent.includes('import ')) {
        // Just append to the first import block or add it after
        newContent = newContent.replace(/^(import .*)$/m, `import { STATUS } from './status.js';\n$1`);
      } else {
        newContent = `import { STATUS } from './status.js';\n${newContent}`;
      }
    }
    
    fs.writeFileSync(filePath, newContent, 'utf8');
    console.log(`Refactored ${file}`);
  }
});
console.log('Done');
