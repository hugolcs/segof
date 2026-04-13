const express = require('express');
const router = express.Router();
const { getDb } = require('../database/db');

// Listar todos os voluntários
router.get('/', (req, res) => {
  try {
    const db = getDb();
    const { ativo, ministerio, search } = req.query;

    let query = `
      SELECT v.*,
        COUNT(DISTINCT e.id) as total_escalas,
        COUNT(DISTINCT CASE WHEN c.data >= date('now') THEN e.id END) as escalas_futuras
      FROM voluntarios v
      LEFT JOIN escalas e ON v.id = e.voluntario_id
      LEFT JOIN cultos c ON e.culto_id = c.id
      WHERE 1=1
    `;
    const params = [];

    if (ativo !== undefined) {
      query += ' AND v.ativo = ?';
      params.push(ativo === 'true' ? 1 : 0);
    }

    if (ministerio) {
      query += ' AND v.ministerio = ?';
      params.push(ministerio);
    }

    if (search) {
      query += ' AND (v.nome LIKE ? OR v.telefone LIKE ? OR v.ministerio LIKE ?)';
      const searchParam = `%${search}%`;
      params.push(searchParam, searchParam, searchParam);
    }

    query += ' GROUP BY v.id ORDER BY v.nome ASC';

    const voluntarios = db.prepare(query).all(...params);
    res.json({ success: true, data: voluntarios });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Buscar voluntário por ID
router.get('/:id', (req, res) => {
  try {
    const db = getDb();
    const voluntario = db.prepare('SELECT * FROM voluntarios WHERE id = ?').get(req.params.id);

    if (!voluntario) {
      return res.status(404).json({ success: false, error: 'Voluntário não encontrado' });
    }

    // Buscar escalas do voluntário
    const escalas = db.prepare(`
      SELECT e.*, c.nome as culto_nome, c.data, c.horario, c.local, c.tipo,
             f.nome as funcao_nome, f.cor as funcao_cor, f.icone as funcao_icone
      FROM escalas e
      JOIN cultos c ON e.culto_id = c.id
      LEFT JOIN funcoes f ON e.funcao_id = f.id
      WHERE e.voluntario_id = ?
      ORDER BY c.data DESC, c.horario DESC
    `).all(req.params.id);

    res.json({ success: true, data: { ...voluntario, escalas } });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Criar voluntário
router.post('/', (req, res) => {
  try {
    const db = getDb();
    const { nome, telefone, whatsapp_apikey, email, ministerio, cargo, observacoes } = req.body;

    if (!nome || !telefone) {
      return res.status(400).json({ success: false, error: 'Nome e telefone são obrigatórios' });
    }

    // Formata o telefone (remove caracteres não numéricos)
    const telefoneLimpo = telefone.replace(/\D/g, '');

    const result = db.prepare(`
      INSERT INTO voluntarios (nome, telefone, whatsapp_apikey, email, ministerio, cargo, observacoes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(nome, telefoneLimpo, whatsapp_apikey || null, email || null, ministerio || null, cargo || null, observacoes || null);

    const voluntario = db.prepare('SELECT * FROM voluntarios WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ success: true, data: voluntario, message: 'Voluntário cadastrado com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Atualizar voluntário
router.put('/:id', (req, res) => {
  try {
    const db = getDb();
    const { nome, telefone, whatsapp_apikey, email, ministerio, cargo, ativo, observacoes } = req.body;

    const voluntario = db.prepare('SELECT * FROM voluntarios WHERE id = ?').get(req.params.id);
    if (!voluntario) {
      return res.status(404).json({ success: false, error: 'Voluntário não encontrado' });
    }

    const telefoneLimpo = telefone ? telefone.replace(/\D/g, '') : voluntario.telefone;

    db.prepare(`
      UPDATE voluntarios SET
        nome = ?, telefone = ?, whatsapp_apikey = ?, email = ?,
        ministerio = ?, cargo = ?, ativo = ?, observacoes = ?,
        atualizado_em = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      nome || voluntario.nome,
      telefoneLimpo,
      whatsapp_apikey !== undefined ? whatsapp_apikey : voluntario.whatsapp_apikey,
      email !== undefined ? email : voluntario.email,
      ministerio !== undefined ? ministerio : voluntario.ministerio,
      cargo !== undefined ? cargo : voluntario.cargo,
      ativo !== undefined ? (ativo ? 1 : 0) : voluntario.ativo,
      observacoes !== undefined ? observacoes : voluntario.observacoes,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM voluntarios WHERE id = ?').get(req.params.id);
    res.json({ success: true, data: updated, message: 'Voluntário atualizado com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Deletar voluntário
router.delete('/:id', (req, res) => {
  try {
    const db = getDb();
    const voluntario = db.prepare('SELECT * FROM voluntarios WHERE id = ?').get(req.params.id);

    if (!voluntario) {
      return res.status(404).json({ success: false, error: 'Voluntário não encontrado' });
    }

    db.prepare('DELETE FROM voluntarios WHERE id = ?').run(req.params.id);
    res.json({ success: true, message: 'Voluntário removido com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
