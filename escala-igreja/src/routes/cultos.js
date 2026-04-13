const express = require('express');
const router = express.Router();
const { getDb } = require('../database/db');

// Listar todos os cultos
router.get('/', (req, res) => {
  try {
    const db = getDb();
    const { ativo, tipo, upcoming } = req.query;

    let query = `
      SELECT c.*,
        COUNT(DISTINCT e.id) as total_escalados
      FROM cultos c
      LEFT JOIN escalas e ON c.id = e.culto_id
      WHERE 1=1
    `;
    const params = [];

    if (ativo !== undefined) {
      query += ' AND c.ativo = ?';
      params.push(ativo === 'true' ? 1 : 0);
    }

    if (tipo) {
      query += ' AND c.tipo = ?';
      params.push(tipo);
    }

    if (upcoming === 'true') {
      query += " AND c.data >= date('now')";
    }

    query += ' GROUP BY c.id ORDER BY c.data ASC, c.horario ASC';

    const cultos = db.prepare(query).all(...params);
    res.json({ success: true, data: cultos });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Buscar culto por ID com escalas
router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const culto = db.prepare('SELECT * FROM cultos WHERE id = ?').get(req.params.id);

    if (!culto) {
      return res.status(404).json({ success: false, error: 'Culto não encontrado' });
    }

    // Buscar escalas do culto com detalhes dos voluntários
    const escalas = db.prepare(`
      SELECT e.*,
             v.nome as voluntario_nome, v.telefone, v.ministerio,
             f.nome as funcao_nome, f.cor as funcao_cor, f.icone as funcao_icone
      FROM escalas e
      JOIN voluntarios v ON e.voluntario_id = v.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE e.culto_id = ?
      ORDER BY f.nome ASC, v.nome ASC
    `).all(req.params.id);

    res.json({ success: true, data: { ...culto, escalas } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Criar culto
router.post('/', (req, res) => {
  try {
    const db = getDb();
    const { nome, data, horario, tipo, local, descricao } = req.body;

    if (!nome || !data || !horario) {
      return res.status(400).json({ success: false, error: 'Nome, data e horário são obrigatórios' });
    }

    const result = db.prepare(`
      INSERT INTO cultos (nome, data, horario, tipo, local, descricao)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(nome, data, horario, tipo || 'culto', local || 'Templo Principal', descricao || null);

    const culto = db.prepare('SELECT * FROM cultos WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ success: true, data: culto, message: 'Culto criado com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Atualizar culto
router.put('/:id', (req, res) => {
  try {
    const db = getDb();
    const { nome, data, horario, tipo, local, descricao, ativo } = req.body;

    const culto = db.prepare('SELECT * FROM cultos WHERE id = ?').get(req.params.id);
    if (!culto) {
      return res.status(404).json({ success: false, error: 'Culto não encontrado' });
    }

    db.prepare(`
      UPDATE cultos SET
        nome = ?, data = ?, horario = ?, tipo = ?, local = ?,
        descricao = ?, ativo = ?, atualizado_em = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      nome || culto.nome,
      data || culto.data,
      horario || culto.horario,
      tipo || culto.tipo,
      local || culto.local,
      descricao !== undefined ? descricao : culto.descricao,
      ativo !== undefined ? (ativo ? 1 : 0) : culto.ativo,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM cultos WHERE id = ?').get(req.params.id);
    res.json({ success: true, data: updated, message: 'Culto atualizado com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Deletar culto
router.delete('/:id', (req, res) => {
  try {
    const db = getDb();
    const culto = db.prepare('SELECT * FROM cultos WHERE id = ?').get(req.params.id);

    if (!culto) {
      return res.status(404).json({ success: false, error: 'Culto não encontrado' });
    }

    db.prepare('DELETE FROM cultos WHERE id = ?').run(req.params.id);
    res.json({ success: true, message: 'Culto removido com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
