/**
 * Contratos Públicos e Tipos do Knowledge Bootstrap Engine
 */

export function createBootstrapContext(file = null) {
    return {
        file,
        records: [],
        statistics: {
            totalRows: 0,
            validRows: 0,
            invalidRows: 0,
            emptyRows: 0,
            duplicatedRows: 0,
            processingTime: 0,
            parserWarnings: 0
        },
        diagnostics: {
            parser: "PENDING",
            preprocessor: "PENDING",
            normalizer: "PENDING",
            discovery: "PENDING",
            evaluation: "PENDING"
        },
        warnings: [],
        errors: [],
        
        // Knowledge Discovery Collections
        candidates: [],
        entities: [],
        resolvedEntities: [],
        relationships: [],
        knowledgeClusters: [],
        evidenceIndex: {},
        suggestions: {
            entities: [],
            clusters: []
        },
        
        // Knowledge Evaluation Metrics
        evaluation: {
            metrics: {},
            warnings: [],
            recommendations: []
        }
    };
}

/**
 * Gera um ID único e estável para a sessão de processamento
 */
let _idCounter = 0;
export function generateRecordId() {
    _idCounter++;
    return `bootstrap_${_idCounter.toString().padStart(6, '0')}`;
}

export function createRecord(rawData) {
    return {
        id: generateRecordId(),
        raw: {
            titulo: rawData.titulo || "",
            descricao: rawData.descricao || "",
            categoria: rawData.categoria || "",
            local: rawData.local || ""
        },
        clean: {
            titulo: "",
            descricao: "",
            texto: ""
        },
        normalized: {
            titulo: "",
            descricao: "",
            texto: "",
            tokens: []
        },
        metadata: {
            row: rawData.row || 0,
            source: "GLPI",
            importedAt: new Date().toISOString()
        }
    };
}

export function createResult(success, data = null, warnings = [], errors = []) {
    return {
        success,
        data,
        warnings,
        errors
    };
}
