import { LLMProviderInterface } from './LLMProviderInterface.js';

export class GeminiProvider extends LLMProviderInterface {
  
  async interpret(context, prompt, apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;
    
    // Preparando o contexto enxuto conforme solicitado
    const payloadContent = `
TEXTO ORIGINAL: ${context.text}
TEXTO NORMALIZADO: ${context.normalizedText}

CONTEXTO PARCIAL DO KNOWLEDGE GRAPH:
- Categoria Sugerida: ${context.category ? context.category.entity.name : 'Nenhuma'}
- Equipamento Sugerido: ${context.equipment ? context.equipment.entity.name : 'Nenhum'}
- Local Sugerido: ${context.location ? context.location.entity.name : 'Nenhum'}
- Confiança Atual: ${context.confidence}%
- Keywords Encontradas: ${JSON.stringify(context.matchedKeywords || [])}

Sua tarefa: Analisar este contexto e retornar um JSON contendo a interpretação final corrigida (se necessário). Utilize apenas as categorias da empresa (Elétrica, Predial, Refrigeração, Tracionário).
    `.trim();

    const requestBody = {
      system_instruction: {
        parts: [{ text: prompt }]
      },
      contents: [{
        parts: [{ text: payloadContent }]
      }],
      generationConfig: {
        response_mime_type: "application/json",
        response_schema: {
          type: "OBJECT",
          properties: {
            category: { type: "STRING", nullable: true },
            equipment: { type: "STRING", nullable: true },
            location: { type: "STRING", nullable: true },
            priority: { type: "STRING", nullable: true },
            confidence: { type: "INTEGER" },
            justification: { type: "STRING" }
          }
        }
      }
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Gemini API Error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    const resultText = data.candidates[0].content.parts[0].text;
    const tokensUsed = data.usageMetadata ? data.usageMetadata.totalTokenCount : 0;
    
    const parsed = JSON.parse(resultText);
    
    return {
      category: parsed.category,
      equipment: parsed.equipment,
      location: parsed.location,
      priority: parsed.priority,
      confidence: parsed.confidence,
      justification: parsed.justification,
      _metadata: {
        tokensUsed,
        provider: 'gemini'
      }
    };
  }
}
