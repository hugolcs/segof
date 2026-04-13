const express = require('express');
const router = express.Router();
const { getDb } = require('../database/db');

// Listar todas as funções
router.get('/', (req, res) => {
  try {
    const db = getDb();
    const funcoes = db.prepare(`
      SELECT f.*,
        COUNT(DISTINCT e.id) as total_usos
      FROM funcoes f
      LEFT JOIN escalas e ON f.id = e.funcao_id
      WHERE f.ativo = 1
      GROUP BY f.id
      ORDER BY f.nome ASC
    `).all();
    res.json({ success: true, data: funcoes });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Criar função
router.post('/', (req, res) => {
  try {
    const db = getDb();
    const { nome, descricao, cor, icone } = req.body;

    if (!nome) {
      return res.status(400).json({ success: false, error: 'Nome é obrigatório' });
    }

    const result = db.prepare(`
      INSERT INTO funcoes (nome, descricao, cor, icone) VALUES (?, ?, ?, ?)
    `).run(nome, descricao || null, cor || '#4A90D9', icone || '🎯');

    const funcao = db.prepare('SELECT * FROM funcoes WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json({ success: true, data: funcao, message: 'Função criada com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Atualizar função
router.put('/:id', (req, res) => {
  try {
    const db = getDb();
    const { nome, descricao, cor, icone, ativo } = req.body;

    const funcao = db.prepare('SELECT * FROM funcoes WHERE id = ?').get(req.params.id);
    if (!funcao) {
      return res.status(404).json({ success: false, error: 'Função não encontrada' });
    }

    db.prepare(`
      UPDATE funcoes SET nome = ?, descricao = ?, cor = ?, icone = ?, ativo = ? WHERE id = ?
    `).run(
      nome || funcao.nome,
      descricao !== undefined ? descricao : funcao.descricao,
      cor || funcao.cor,
      icone || funcao.icone,
      ativo !== undefined ? (ativo ? 1 : 0) : funcao.ativo,
      req.params.id
    );

    const updated = db.prepare('SELECT * FROM funcoes WHERE id = ?').get(req.params.id);
    res.json({ success: true, data: updated, message: 'Função atualizada com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Deletar função
router.delete('/:id', (req, res) => {
  try {
    const db = getDb();
    db.prepare('UPDATE funcoes SET ativo = 0 WHERE id = ?').run(req.params.id);
    res.json({ success: true, message: 'Função removida com sucesso!' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
