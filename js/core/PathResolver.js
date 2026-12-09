/**
 * PathResolver
 * Encapsula e centraliza toda a lógica de resolução de caminhos do Firebase.
 * Isola a infraestrutura do banco de dados das camadas de Repository.
 */
export const PathResolver = {
  
  /**
   * Retorna o caminho base da empresa na estrutura Multi-Tenant.
   */
  getCompanyRoot(companyId) {
    if (!companyId) throw new Error('PathResolver: companyId is required');
    return `empresas/${companyId}`;
  },

  /**
   * Retorna o caminho para a raiz da Central de Conhecimento da empresa.
   */
  getKnowledgePath(companyId) {
    return `${this.getCompanyRoot(companyId)}/knowledge`;
  },
  
  /**
   * Retorna o caminho exato de uma entidade de conhecimento.
   */
  getKnowledgeEntityPath(companyId, entityId) {
    if (!entityId) throw new Error('PathResolver: entityId is required');
    return `${this.getKnowledgePath(companyId)}/${entityId}`;
  },

  /**
   * Retorna o caminho para o cronograma de manutenção da empresa.
   */
  getCronogramaPath(companyId) {
    return `${this.getCompanyRoot(companyId)}/cronograma`;
  },

  /**
   * Retorna o caminho para os logs de importação.
   */
  getImportLogPath(companyId) {
    return `${this.getCompanyRoot(companyId)}/importLog`;
  }
};
