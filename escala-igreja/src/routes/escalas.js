const express = require('express');
const router = express.Router();
const { getDb } = require('../database/db');
const { enviarNotificacaoWhatsApp } = require('../services/whatsapp');

// Listar todas as escalas
router.get('/', (req, res) => {
  try {
    const db = getDb();
    const { culto_id, voluntario_id, data_inicio, data_fim } = req.query;

    let query = `
      SELECT e.*,
             v.nome as voluntario_nome, v.telefone, v.ministerio,
             c.nome as culto_nome, c.data, c.horario, c.local, c.tipo,
             f.nome as funcao_nome, f.cor as funcao_cor, f.icone as funcao_icone
      FROM escalas e
      JOIN voluntarios v ON e.voluntario_id = v.id
      JOIN cultos c ON e.culto_id = c.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE 1=1
    `;
    const params = [];

    if (culto_id) {
      query += ' AND e.culto_id = ?';
      params.push(culto_id);
    }

    if (voluntario_id) {
      query += ' AND e.voluntario_id = ?';
      params.push(voluntario_id);
    }

    if (data_inicio) {
      query += ' AND c.data >= ?';
      params.push(data_inicio);
    }

    if (data_fim) {
      query += ' AND c.data <= ?';
      params.push(data_fim);
    }

    query += ' ORDER BY c.data ASC, c.horario ASC, v.nome ASC';

    const escalas = db.prepare(query).all(...params);
    res.json({ success: true, data: escalas });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Buscar escala por ID
router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const escala = db.prepare(`
      SELECT e.*,
             v.nome as voluntario_nome, v.telefone, v.ministerio,
             c.nome as culto_nome, c.data, c.horario, c.local, c.tipo,
             f.nome as funcao_nome, f.cor as funcao_cor, f.icone as funcao_icone
      FROM escalas e
      JOIN voluntarios v ON e.voluntario_id = v.id
      JOIN cultos c ON e.culto_id = c.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE e.id = ?
    `).get(req.params.id);

    if (!escala) {
      return res.status(404).json({ success: false, error: 'Escala não encontrada' });
    }

    res.json({ success: true, data: escala });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Criar escala (adicionar voluntário ao culto)
router.post('/', (req, res) => {
  try {
    const db = getDb();
    const { culto_id, voluntario_id, funcao_id, observacoes } = req.body;

    if (!culto_id || !voluntario_id) {
      return res.status(400).json({ success: false, error: 'Culto e voluntário são obrigatórios' });
    }

    // Verificar se já existe essa escala
    const existing = db.prepare('SELECT id FROM escalas WHERE culto_id = ? AND voluntario_id = ?').get(culto_id, voluntario_id);
    if (existing) {
      return res.status(400).json({ success: false, error: 'Este voluntário já está escalado para este culto' });
    }

    // Verificar se culto existe
    const culto = db.prepare('SELECT * FROM cultos WHERE id = ?').get(culto_id);
    if (!culto) {
      return res.status(400).json({ success: false, error: 'Culto não encontrado' });
    }

    // Verificar se voluntário existe e está ativo
    const voluntario = db.prepare('SELECT * FROM voluntarios WHERE id = ? AND ativo = 1').get(voluntario_id);
    if (!voluntario) {
      return res.status(400).json({ success: false, error: 'Voluntário não encontrado ou inativo' });
    }

    const result = db.prepare(`
      INSERT INTO escalas (culto_id, voluntario_id, funcao_id, observacoes)
      VALUES (?, ?, ?, ?)
    `).run(culto_id, voluntario_id, funcao_id || null, observacoes || null);

    const escala = db.prepare(`
      SELECT e.*,
             v.nome as voluntario_nome, v.telefone, v.ministerio,
             c.nome as culto_nome, c.data, c.horario, c.local, c.tipo,
             f.nome as funcao_nome, f.cor as funcao_cor, f.icone as funcao_icone
      FROM escalas e
      JOIN voluntarios v ON e.voluntario_id = v.id
      JOIN cultos c ON e.culto_id = c.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE e.id = ?
    `).get(result.lastInsertRowid);

    res.status(201).json({ success: true, data: escala, message: 'Voluntário escalado com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Adicionar múltiplos voluntários a um culto
router.post('/lote', (req, res) => {
  try {
    const db = getDb();
    const { culto_id, voluntarios } = req.body;

    if (!culto_id || !voluntarios || !Array.isArray(voluntarios)) {
      return res.status(400).json({ success: false, error: 'Culto e lista de voluntários são obrigatórios' });
    }

    const culto = db.prepare('SELECT * FROM cultos WHERE id = ?').get(culto_id);
    if (!culto) {
      return res.status(400).json({ success: false, error: 'Culto não encontrado' });
    }

    const insertMany = db.transaction((voluntariosData) => {
      const results = { adicionados: 0, duplicados: 0, erros: [] };

      for (const v of voluntariosData) {
        try {
          const existing = db.prepare('SELECT id FROM escalas WHERE culto_id = ? AND voluntario_id = ?').get(culto_id, v.voluntario_id);
          if (existing) {
            results.duplicados++;
            continue;
          }

          db.prepare(`
            INSERT INTO escalas (culto_id, voluntario_id, funcao_id, observacoes)
            VALUES (?, ?, ?, ?)
          `).run(culto_id, v.voluntario_id, v.funcao_id || null, v.observacoes || null);

          results.adicionados++;
        } catch (e) {
          results.erros.push({ voluntario_id: v.voluntario_id, erro: e.message });
        }
      }

      return results;
    });

    const results = insertMany(voluntarios);
    res.status(201).json({
      success: true,
      data: results,
      message: `${results.adicionados} voluntário(s) escalado(s) com sucesso!`
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Atualizar escala
router.put('/:id', (req, res) => {
  try {
    const db = getDb();
    const { funcao_id, status, observacoes } = req.body;

    const escala = db.prepare('SELECT * FROM escalas WHERE id = ?').get(req.params.id);
    if (!escala) {
      return res.status(404).json({ success: false, error: 'Escala não encontrada' });
    }

    db.prepare(`
      UPDATE escalas SET
        funcao_id = ?, status = ?, observacoes = ?,
        atualizado_em = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      funcao_id !== undefined ? funcao_id : escala.funcao_id,
      status || escala.status,
      observacoes !== undefined ? observacoes : escala.observacoes,
      req.params.id
    );

    const updated = db.prepare(`
      SELECT e.*,
             v.nome as voluntario_nome, v.telefone, v.ministerio,
             c.nome as culto_nome, c.data, c.horario, c.local, c.tipo,
             f.nome as funcao_nome, f.cor as funcao_cor, f.icone as funcao_icone
      FROM escalas e
      JOIN voluntarios v ON e.voluntario_id = v.id
      JOIN cultos c ON e.culto_id = c.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE e.id = ?
    `).get(req.params.id);

    res.json({ success: true, data: updated, message: 'Escala atualizada com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Remover voluntário da escala
router.delete('/:id', (req, res) => {
  try {
    const db = getDb();
    const escala = db.prepare('SELECT * FROM escalas WHERE id = ?').get(req.params.id);

    if (!escala) {
      return res.status(404).json({ success: false, error: 'Escala não encontrada' });
    }

    db.prepare('DELETE FROM escalas WHERE id = ?').run(req.params.id);
    res.json({ success: true, message: 'Voluntário removido da escala com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Enviar notificação manual para um voluntário escalado
router.post('/:id/notificar', async (req, res) => {
  try {
    const db = getDb();
    const { tipo } = req.body; // 'teste', 'lembrete', 'dia'

    const escala = db.prepare(`
      SELECT e.*,
             v.nome as voluntario_nome, v.telefone, v.whatsapp_apikey, v.ministerio,
             c.nome as culto_nome, c.data, c.horario, c.local, c.tipo as culto_tipo,
             f.nome as funcao_nome, f.icone as funcao_icone
      FROM escalas e
      JOIN voluntarios v ON e.voluntario_id = v.id
      JOIN cultos c ON e.culto_id = c.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE e.id = ?
    `).get(req.params.id);

    if (!escala) {
      return res.status(404).json({ success: false, error: 'Escala não encontrada' });
    }

    if (!escala.whatsapp_apikey) {
      return res.status(400).json({
        success: false,
        error: 'Voluntário não possui API Key do WhatsApp configurada. Configure na edição do voluntário.'
      });
    }

    const resultado = await enviarNotificacaoWhatsApp(escala, tipo || 'lembrete');

    if (resultado.success) {
      // Log da notificação
      db.prepare(`
        INSERT INTO notificacoes_log (escala_id, voluntario_id, culto_id, tipo, mensagem, status)
        VALUES (?, ?, ?, ?, ?, 'enviado')
      `).run(escala.id, escala.voluntario_id, escala.culto_id, tipo || 'lembrete', resultado.mensagem);

      res.json({ success: true, message: 'Notificação enviada com sucesso!' });
    } else {
      db.prepare(`
        INSERT INTO notificacoes_log (escala_id, voluntario_id, culto_id, tipo, mensagem, status, erro)
        VALUES (?, ?, ?, ?, ?, 'erro', ?)
      `).run(escala.id, escala.voluntario_id, escala.culto_id, tipo || 'lembrete', resultado.mensagem, resultado.error);

      res.status(500).json({ success: false, error: resultado.error });
    }
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Enviar notificações para todos os escalados de um culto
router.post('/culto/:culto_id/notificar-todos', async (req, res) => {
  try {
    const db = getDb();
    const { tipo } = req.body;

    const escalas = db.prepare(`
      SELECT e.*,
             v.nome as voluntario_nome, v.telefone, v.whatsapp_apikey, v.ministerio,
             c.nome as culto_nome, c.data, c.horario, c.local, c.tipo as culto_tipo,
             f.nome as funcao_nome, f.icone as funcao_icone
      FROM escalas e
      JOIN voluntarios v ON e.voluntario_id = v.id
      JOIN cultos c ON e.culto_id = c.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE e.culto_id = ? AND v.ativo = 1
    `).all(req.params.culto_id);

    if (escalas.length === 0) {
      return res.json({ success: true, message: 'Nenhum voluntário escalado encontrado', data: { enviados: 0 } });
    }

    const resultados = { enviados: 0, erros: 0, semApiKey: 0 };

    for (const escala of escalas) {
      if (!escala.whatsapp_apikey) {
        resultados.semApiKey++;
        continue;
      }

      const resultado = await enviarNotificacaoWhatsApp(escala, tipo || 'lembrete');

      if (resultado.success) {
        resultados.enviados++;
        db.prepare(`
          INSERT INTO notificacoes_log (escala_id, voluntario_id, culto_id, tipo, mensagem, status)
          VALUES (?, ?, ?, ?, ?, 'enviado')
        `).run(escala.id, escala.voluntario_id, escala.culto_id, tipo || 'lembrete', resultado.mensagem);
      } else {
        resultados.erros++;
        db.prepare(`
          INSERT INTO notificacoes_log (escala_id, voluntario_id, culto_id, tipo, mensagem, status, erro)
          VALUES (?, ?, ?, ?, ?, 'erro', ?)
        `).run(escala.id, escala.voluntario_id, escala.culto_id, tipo || 'lembrete', resultado.mensagem, resultado.error);
      }

      // Aguarda 1 segundo entre envios para não sobrecarregar a API
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    res.json({
      success: true,
      data: resultados,
      message: `${resultados.enviados} notificação(ões) enviada(s) com sucesso!`
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
