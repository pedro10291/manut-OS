import { ref, update, remove, get, query, orderByChild, equalTo, push, set } from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-database.js';
import { database } from '../firebase.js';
import { getUsuarioAtual } from '../auth.js';

class UserService {
  
  /**
   * Registra um evento estruturado de auditoria
   */
  static async logAudit(action, resource, resourceId, metadata = {}) {
    const currentUser = getUsuarioAtual();
    if (!currentUser) return;
    
    // Obter dados do admin
    const adminSnap = await get(ref(database, `usuarios/${currentUser.uid}`));
    const adminData = adminSnap.exists() ? adminSnap.val() : { nome: 'Admin' };
    
    const eventData = {
      empresaId: adminData.empresaId || 'default',
      timestamp: new Date().toISOString(),
      actor: {
        uid: currentUser.uid,
        nome: adminData.nome
      },
      action,
      resource,
      resourceId,
      metadata
    };
    
    await push(ref(database, 'auditoria'), eventData);
  }

  /**
   * Desativa um usuário (Soft Delete)
   */
  static async deactivateUser(uid, reason) {
    if (uid === getUsuarioAtual()?.uid) {
      throw new Error("Você não pode desativar sua própria conta.");
    }
    
    // Bloquear na base de dados
    await update(ref(database, `usuarios/${uid}`), { ativo: false });
    
    // Atualizar no perfil do técnico se houver
    const tecSnap = await get(ref(database, `tecnicos/${uid}`));
    if (tecSnap.exists()) {
      await update(ref(database, `tecnicos/${uid}`), { ativo: false });
    }
    
    // Log estruturado
    await this.logAudit("USER_DEACTIVATED", "usuario", uid, { reason });
  }

  /**
   * Reativa um usuário
   */
  static async reactivateUser(uid, reason) {
    await update(ref(database, `usuarios/${uid}`), { ativo: true });
    
    const tecSnap = await get(ref(database, `tecnicos/${uid}`));
    if (tecSnap.exists()) {
      await update(ref(database, `tecnicos/${uid}`), { ativo: true });
    }
    
    await this.logAudit("USER_REACTIVATED", "usuario", uid, { reason });
  }

  /**
   * Retorna os IDs das Ordens de Serviço atreladas ao usuário (como técnico)
   */
  static async checkUserOS(uid) {
    const osQuery = query(ref(database, 'ordensServico'), orderByChild('tecUid'), equalTo(uid));
    const osSnap = await get(osQuery);
    
    if (!osSnap.exists()) return [];
    
    const result = [];
    osSnap.forEach(child => {
      result.push({ id: child.key, ...child.val() });
    });
    return result;
  }

  /**
   * Exclui definitivamente um usuário do sistema (Hard Delete)
   */
  static async hardDeleteUser(uid, reassignToUid = null, newTecNome = null) {
    if (uid === getUsuarioAtual()?.uid) {
      throw new Error("Você não pode excluir sua própria conta.");
    }

    const userSnap = await get(ref(database, `usuarios/${uid}`));
    if (!userSnap.exists()) {
      throw new Error("Usuário não encontrado.");
    }
    
    const userData = userSnap.val();
    if (userData.criadoAutomaticamente) {
      throw new Error("Não é permitido excluir o administrador principal da empresa.");
    }

    // 1. Lidar com as OS atreladas
    const osList = await this.checkUserOS(uid);
    if (osList.length > 0) {
      if (!reassignToUid) {
        throw new Error("Usuário possui OS pendentes. É necessário informar um novo técnico para reatribuição.");
      }
      
      const currentUser = getUsuarioAtual();
      const adminSnap = await get(ref(database, `usuarios/${currentUser.uid}`));
      const adminData = adminSnap.exists() ? adminSnap.val() : { nome: 'Admin' };

      for (const os of osList) {
        // Mudar o tecUid
        await update(ref(database, `ordensServico/${os.id}`), {
          tecUid: reassignToUid,
          tecNome: newTecNome || 'Reatribuído'
        });
        
        // Log estruturado na timeline
        const timelineEvent = {
          event: "OS_REASSIGNED",
          fromUid: uid,
          toUid: reassignToUid,
          reason: "USER_DELETED",
          timestamp: new Date().toISOString(),
          actorUid: currentUser.uid,
          actorNome: adminData.nome
        };
        await push(ref(database, `timeline/${os.id}`), timelineEvent);
      }
    }

    // 2. Limpeza do Banco
    await remove(ref(database, `usuarios/${uid}`));
    await remove(ref(database, `tecnicos/${uid}`));
    
    // Varredura para limpar convites por email (já que convite é por token)
    if (userData.email) {
      const convitesSnap = await get(ref(database, 'convites'));
      if (convitesSnap.exists()) {
        const updates = {};
        convitesSnap.forEach(child => {
          if (child.val().email === userData.email) {
            updates[child.key] = null;
          }
        });
        if (Object.keys(updates).length > 0) {
          await update(ref(database, 'convites'), updates);
        }
      }
    }

    // 3. Registrar auditoria
    await this.logAudit("USER_DELETED", "usuario", uid, {
      nome: userData.nome,
      email: userData.email,
      osReatribuidas: osList.length
    });

    // 4. Integração com Cloud Function (Development Mode)
    console.warn(`[DEVELOPMENT MODE] Chamada para Cloud Function "deleteUserAuth" simulada para o UID: ${uid}`);
    // throw new Error("Cloud Function ainda não publicada."); // Pode ser decomentado para simular o erro
  }
}

export default UserService;
