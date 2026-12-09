import { KnowledgeService } from './knowledge.js';

/**
 * KnowledgeImporter
 * Lê arquivos Excel localmente ou via upload, detecta o formato e extrai as entidades.
 * Utiliza a biblioteca SheetJS (XLSX), que deve estar disponível no escopo global (window.XLSX).
 */
export const KnowledgeImporter = {
  parsers: [],

  /**
   * Registra um novo parser plugável.
   */
  registerParser(parser) {
    this.parsers.push(parser);
  },

  /**
   * Lê um arquivo (File object ou ArrayBuffer), detecta o parser e extrai.
   * @param {ArrayBuffer} buffer - Buffer do arquivo
   * @param {string} fileName - Nome do arquivo
   */
  async importBuffer(buffer, fileName) {
    if (!window.XLSX) {
      throw new Error("SheetJS (XLSX) não está carregado na página.");
    }

    const workbook = window.XLSX.read(buffer, { type: 'array' });
    
    for (const parser of this.parsers) {
      if (parser.detect(workbook)) {
        const extracted = parser.extract(workbook);
        return {
          parser: parser.name,
          entities: extracted.entities,
          schedule: extracted.schedule
        };
      }
    }

    throw new Error(`Nenhum parser compatível encontrado para o arquivo: ${fileName}`);
  },
  
  /**
   * Baixa e importa um arquivo da pasta local do projeto.
   * (Útil para a carga inicial via botões na UI)
   */
  async importFromPath(path) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Falha ao carregar arquivo de ${path}`);
    const buffer = await response.arrayBuffer();
    // Extrai o nome do arquivo a partir do path
    const fileName = path.split('/').pop();
    return this.importBuffer(buffer, fileName);
  }
};

// ==========================================
// PARSERS BUILT-IN
// ==========================================

/**
 * Parser: GERENCIAL
 * Lê a aba "DADOS MANUT" do relatório gerencial.
 */
const gerencialParser = {
  name: 'Gerencial',
  detect(wb) {
    const sheets = wb.SheetNames.map(s => s.trim().toUpperCase());
    return sheets.includes('DADOS MANUT');
  },
  extract(wb) {
    const entities = [];
    const sheetName = wb.SheetNames.find(s => s.trim().toUpperCase() === 'DADOS MANUT');
    const sheet = wb.Sheets[sheetName];
    // header: 1 traz como array de arrays
    const rows = window.XLSX.utils.sheet_to_json(sheet, { header: 1 });
    
    if (rows.length < 2) return { entities: [], schedule: [] };
    
    // Mapear índices das colunas a partir da linha 0
    const headers = rows[0].map(h => String(h).trim().toUpperCase());
    const idxEspecialidade = headers.indexOf('ESPECIALIDADE');
    const idxArea = headers.indexOf('ÁREA');
    const idxCliente = headers.indexOf('CLIENTE');
    
    rows.slice(1).forEach(row => {
      const especialidade = idxEspecialidade >= 0 ? row[idxEspecialidade] : null;
      const area = idxArea >= 0 ? row[idxArea] : null;
      const cliente = idxCliente >= 0 ? row[idxCliente] : null;
      
      // Criar Entidade Categoria
      if (especialidade && String(especialidade).trim() !== '') {
        const catName = String(especialidade).trim();
        entities.push({
          type: 'Categoria',
          name: catName,
          synonyms: [catName.toLowerCase()],
          keywords: []
        });
      }
      
      // Criar Entidade Local (Área)
      if (area && String(area).trim() !== '') {
        entities.push({
          type: 'Local',
          name: String(area).trim(),
          synonyms: [],
          keywords: []
        });
      }
      
      // Baseado na amostra, "Cliente" muitas vezes tem nome de equipamentos (ex: UPS)
      // Vamos assumir como um Local alternativo ou Equipamento. Na dúvida, trataremos como Equipamento genérico para o grafo,
      // amarrando com a Categoria da linha
      if (cliente && String(cliente).trim() !== '') {
        const eqName = String(cliente).trim();
        const eqEntity = {
          type: 'Equipamento',
          name: eqName,
          synonyms: [],
          keywords: [],
          relationships: {
            locations: area ? [String(area).trim()] : []
          }
        };
        if (especialidade) {
          eqEntity.relationships.category = String(especialidade).trim();
        }
        entities.push(eqEntity);
      }
    });

    return { entities, schedule: [] };
  }
};

/**
 * Parser: Cronograma de Manutenção
 * Lê planilhas com formato de meses (Janeiro, Fevereiro, etc.)
 */
const cronogramaParser = {
  name: 'Cronograma',
  detect(wb) {
    const sheets = wb.SheetNames.map(s => s.trim().toUpperCase());
    // Se tiver pelo menos 3 meses, assumimos que é o cronograma
    const meses = ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO'];
    const matches = sheets.filter(s => meses.includes(s));
    return matches.length >= 3;
  },
  extract(wb) {
    const entities = [];
    const schedule = [];
    
    wb.SheetNames.forEach(sheetName => {
      // Ignorar abas que não parecem de cronograma
      if (sheetName.trim().toUpperCase() === 'TABELAS' || sheetName.trim().toUpperCase() === 'GRAFICOS') return;
      
      const sheet = wb.Sheets[sheetName];
      // Para o cronograma, sabemos que o cabeçalho real costuma estar na linha 1 (índice 1 no XLSX),
      // mas sheet_to_json tentará pegar a primeira com dados. Vamos ler em formato de matriz pura.
      const rows = window.XLSX.utils.sheet_to_json(sheet, { header: 1 });
      if (rows.length < 3) return;
      
      // Encontrar a linha de cabeçalho
      let headerIdx = -1;
      for (let i = 0; i < Math.min(rows.length, 5); i++) {
        const rowStrings = rows[i].map(c => String(c || '').trim().toUpperCase());
        if (rowStrings.includes('SISTEMA') || rowStrings.includes('TAG')) {
          headerIdx = i;
          break;
        }
      }
      
      if (headerIdx === -1) return;
      
      const headers = rows[headerIdx].map(c => String(c || '').trim().toUpperCase());
      const idxSistema = headers.indexOf('SISTEMA');
      const idxEquip = headers.findIndex(h => h.includes('MAQUINA') || h.includes('EQUIPAMENTO'));
      const idxLocal = headers.findIndex(h => h.includes('LOCAL'));
      const idxTarefa = headers.findIndex(h => h.includes('TAREFA'));
      const idxPeriodicidade = headers.findIndex(h => h === 'NOVEMBRO' || h.includes('PERIODICIDADE') || h.includes('FREQUÊNCIA')); // O dump mostrou 'Novembro' por engano na coluna 5
      
      rows.slice(headerIdx + 1).forEach(row => {
        if (!row || row.length === 0) return;
        
        const sistema = idxSistema >= 0 ? row[idxSistema] : null;
        const equip = idxEquip >= 0 ? row[idxEquip] : null;
        const local = idxLocal >= 0 ? row[idxLocal] : null;
        const tarefa = idxTarefa >= 0 ? row[idxTarefa] : null;
        let periodicidade = idxPeriodicidade >= 0 ? row[idxPeriodicidade] : null;
        
        // Se a coluna de periodicidade pegou o nome de um mês por engano no Excel (ex: Novembro), tratar como string normal.
        if (equip && String(equip).trim() !== '') {
          const eqName = String(equip).trim();
          
          // Criar Equipamento com Relacionamentos
          const eqEntity = {
            type: 'Equipamento',
            name: eqName,
            synonyms: [],
            keywords: [],
            relationships: {
              locations: local ? [String(local).trim()] : [],
              maintenanceTypes: ['Preventiva']
            }
          };
          
          if (sistema) {
            eqEntity.relationships.category = String(sistema).trim();
            // Também cria a entidade da categoria
            entities.push({
               type: 'Categoria',
               name: String(sistema).trim(),
               synonyms: [], keywords: []
            });
          }
          if (periodicidade) {
            eqEntity.relationships.frequency = String(periodicidade).trim();
          }
          if (local) {
            entities.push({ type: 'Local', name: String(local).trim(), synonyms: [], keywords: [] });
          }
          
          entities.push(eqEntity);
          
          // Criar item no Cronograma
          schedule.push({
            equipmentRef: eqName,
            categoryRef: sistema ? String(sistema).trim() : null,
            locationRef: local ? String(local).trim() : null,
            task: tarefa ? String(tarefa).trim() : null,
            frequency: periodicidade ? String(periodicidade).trim() : null,
            month: sheetName.trim()
          });
        }
      });
    });
    
    // Auto-Enrich Entities (Alias Injection)
    entities.forEach(e => {
      if (e.type === 'Categoria') {
        const name = e.name.toUpperCase();
        if (name.includes('ELÉTRICA') || name.includes('ELETRICA')) {
          e.synonyms = [...new Set([...(e.synonyms || []), 'eletrica'])];
          e.keywords = [...new Set([...(e.keywords || []), 'lâmpada', 'luz', 'luminária', 'refletor', 'tomada', 'interruptor', 'disjuntor', 'quadro', 'energia', 'curto', 'faiscando', 'faisca', 'painel'])];
        } else if (name.includes('REFRIGERAÇÃO') || name.includes('REFRIGERACAO')) {
          e.synonyms = [...new Set([...(e.synonyms || []), 'refrigeracao', 'climatizacao'])];
          e.keywords = [...new Set([...(e.keywords || []), 'ar', 'split', 'evaporadora', 'condensadora', 'gelar', 'gela', 'quente', 'fria', 'freezer', 'pingando', 'vazando'])];
        } else if (name.includes('PREDIAL')) {
          e.synonyms = [...new Set([...(e.synonyms || []), 'civil'])];
          e.keywords = [...new Set([...(e.keywords || []), 'porta', 'portão', 'fechadura', 'piso', 'parede', 'telhado', 'vazamento', 'janela', 'emperrada', 'travada', 'quebrada'])];
        } else if (name.includes('TRACIONÁRIO') || name.includes('TRACIONARIO')) {
          e.synonyms = [...new Set([...(e.synonyms || []), 'tracionario', 'maquina'])];
          e.keywords = [...new Set([...(e.keywords || []), 'empilhadeira', 'bateria', 'carregador', 'liga', 'descarregando'])];
        }
      } else if (e.type === 'Equipamento') {
        const name = e.name.toUpperCase();
        if (name.includes('AR-CONDICIONADO') || name.includes('AR CONDICIONADO') || name.includes('SPLIT')) {
          e.synonyms = [...new Set([...(e.synonyms || []), 'ar', 'split', 'evaporadora', 'condensadora'])];
        } else if (name.includes('EMPILHADEIRA')) {
          e.synonyms = [...new Set([...(e.synonyms || []), 'empilha', 'empilhadera', 'máquina'])];
        } else if (name.includes('LÂMPADA') || name.includes('LAMPADA')) {
          e.synonyms = [...new Set([...(e.synonyms || []), 'luz', 'luminária', 'refletor'])];
        }
      }
    });
    
    return { entities, schedule };
  }
};

KnowledgeImporter.registerParser(gerencialParser);
KnowledgeImporter.registerParser(cronogramaParser);
