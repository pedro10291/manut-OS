import { createBootstrapContext } from './types.js';
import { CsvParser } from './CsvParser.js';
import { TextPreprocessor } from './TextPreprocessor.js';
import { EntityNormalizer } from './EntityNormalizer.js';
import { CandidateGenerator } from './CandidateGenerator.js';
import { EntityExtractor } from './EntityExtractor.js';
import { EntityResolver } from './EntityResolver.js';
import { RelationshipEngine } from './RelationshipEngine.js';
import { KnowledgeClusterEngine } from './KnowledgeClusterEngine.js';
import { ConfidenceEngine } from './ConfidenceEngine.js';
import { SuggestionEngine } from './SuggestionEngine.js';

export const BootstrapEngine = {
    // --- HOOKS PARA FUTURA INTEGRAÇÃO (WEB WORKERS / PLUGINS) ---
    hooks: {
        beforeParse: async (context) => {},
        afterParse: async (context) => {},
        beforeNormalize: async (context) => {},
        afterNormalize: async (context) => {
            // Knowledge Discovery Pipeline
            context.diagnostics.discovery = "RUNNING";
            try {
                CandidateGenerator.generate(context);
                EntityExtractor.extract(context);
                EntityResolver.resolve(context);
                RelationshipEngine.discover(context);
                KnowledgeClusterEngine.clusterize(context);
                ConfidenceEngine.calculate(context);
                SuggestionEngine.generate(context);
                context.diagnostics.discovery = "OK";
            } catch (error) {
                context.errors.push(`Erro no Discovery: ${error.message}`);
                context.diagnostics.discovery = "FAILED";
            }
        }
    },
    /**
     * Ponto de entrada público do Pipeline.
     * Recebe uma string (o texto do CSV, o FileReader será feito na UI).
     * Retorna o BootstrapContext completo.
     */
    async processCsvText(csvText, options = {}) {
        const context = createBootstrapContext();
        const startTime = performance.now();
        
        try {
            // --- 1. Parser ---
            context.diagnostics.parser = "RUNNING";
            if (this.hooks.beforeParse) await this.hooks.beforeParse(context);

            const parserResult = CsvParser.parse(csvText, context.statistics);
            context.warnings.push(...parserResult.warnings);
            context.errors.push(...parserResult.errors);
            
            if (!parserResult.success || !parserResult.data || parserResult.data.length === 0) {
                context.errors.push('Processamento interrompido na fase Parser.');
                context.diagnostics.parser = "FAILED";
                return context;
            }
            
            context.records = parserResult.data;
            context.diagnostics.parser = "OK";
            if (this.hooks.afterParse) await this.hooks.afterParse(context);

            // --- 2. Preprocessor ---
            context.diagnostics.preprocessor = "RUNNING";
            const preprocessor = new TextPreprocessor(options.preprocessor || {});
            const preprocessorResult = preprocessor.process(context.records);
            context.warnings.push(...preprocessorResult.warnings);
            context.errors.push(...preprocessorResult.errors);

            if (!preprocessorResult.success) {
                context.errors.push('Processamento interrompido na fase TextPreprocessor.');
                context.diagnostics.preprocessor = "FAILED";
                return context;
            }
            context.diagnostics.preprocessor = "OK";

            // --- 3. Normalizer ---
            context.diagnostics.normalizer = "RUNNING";
            if (this.hooks.beforeNormalize) await this.hooks.beforeNormalize(context);

            const normalizerResult = EntityNormalizer.normalize(context.records, options.normalizer || { language: 'pt-BR' });
            context.warnings.push(...normalizerResult.warnings);
            context.errors.push(...normalizerResult.errors);

            if (!normalizerResult.success) {
                context.errors.push('Processamento interrompido na fase EntityNormalizer.');
                context.diagnostics.normalizer = "FAILED";
                return context;
            }
            context.diagnostics.normalizer = "OK";
            if (this.hooks.afterNormalize) await this.hooks.afterNormalize(context);

        } catch (error) {
            context.errors.push(`Erro crítico no Pipeline: ${error.message}`);
        } finally {
            const endTime = performance.now();
            context.statistics.processingTime = Math.round(endTime - startTime);
        }
        
        return context;
    }
};
