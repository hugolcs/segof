const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.join(__dirname, '../../.env') });

const dbPath = process.env.DATABASE_PATH || './database/escala.db';
const fullDbPath = path.resolve(__dirname, '../../', dbPath);

// Garante que o diretório existe
const dbDir = path.dirname(fullDbPath);
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(fullDbPath);

// Habilita WAL mode para melhor performance
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

console.log('📦 Configurando banco de dados...');

// Tabela de Voluntários
db.exec(`
  CREATE TABLE IF NOT EXISTS voluntarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    telefone TEXT NOT NULL,
    whatsapp_apikey TEXT,
    email TEXT,
    ministerio TEXT,
    cargo TEXT,
    ativo INTEGER DEFAULT 1,
    observacoes TEXT,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Tabela de Cultos/Eventos
db.exec(`
  CREATE TABLE IF NOT EXISTS cultos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    data DATE NOT NULL,
    horario TIME NOT NULL,
    tipo TEXT DEFAULT 'culto',
    local TEXT DEFAULT 'Templo Principal',
    descricao TEXT,
    ativo INTEGER DEFAULT 1,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Tabela de Funções/Ministérios
db.exec(`
  CREATE TABLE IF NOT EXISTS funcoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    descricao TEXT,
    cor TEXT DEFAULT '#4A90D9',
    icone TEXT DEFAULT '🎯',
    ativo INTEGER DEFAULT 1,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Tabela de Escalas
db.exec(`
  CREATE TABLE IF NOT EXISTS escalas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    culto_id INTEGER NOT NULL,
    voluntario_id INTEGER NOT NULL,
    funcao_id INTEGER,
    status TEXT DEFAULT 'confirmado',
    observacoes TEXT,
    notificado_antes INTEGER DEFAULT 0,
    notificado_dia INTEGER DEFAULT 0,
    criado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    atualizado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (culto_id) REFERENCES cultos(id) ON DELETE CASCADE,
    FOREIGN KEY (voluntario_id) REFERENCES voluntarios(id) ON DELETE CASCADE,
    FOREIGN KEY (funcao_id) REFERENCES funcoes(id) ON DELETE SET NULL,
    UNIQUE(culto_id, voluntario_id)
  );
`);

// Tabela de Log de Notificações
db.exec(`
  CREATE TABLE IF NOT EXISTS notificacoes_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    escala_id INTEGER,
    voluntario_id INTEGER,
    culto_id INTEGER,
    tipo TEXT NOT NULL,
    mensagem TEXT,
    status TEXT DEFAULT 'enviado',
    erro TEXT,
    enviado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (escala_id) REFERENCES escalas(id) ON DELETE SET NULL,
    FOREIGN KEY (voluntario_id) REFERENCES voluntarios(id) ON DELETE SET NULL,
    FOREIGN KEY (culto_id) REFERENCES cultos(id) ON DELETE SET NULL
  );
`);

// Inserir funções padrão
const funcoesPadrao = [
  { nome: 'Louvor / Música', descricao: 'Equipe de louvor e instrumentistas', cor: '#E74C3C', icone: '🎵' },
  { nome: 'Recepção', descricao: 'Recepção e acolhimento dos membros', cor: '#27AE60', icone: '🤝' },
  { nome: 'Multimídia', descricao: 'Projeção, som e transmissão', cor: '#8E44AD', icone: '🎬' },
  { nome: 'Infantil', descricao: 'Ministério infantil e escola dominical', cor: '#F39C12', icone: '👶' },
  { nome: 'Intercessão', descricao: 'Equipe de oração e intercessão', cor: '#2980B9', icone: '🙏' },
  { nome: 'Diáconos', descricao: 'Servos e diáconos da igreja', cor: '#1ABC9C', icone: '⭐' },
  { nome: 'Segurança', descricao: 'Equipe de segurança patrimonial', cor: '#7F8C8D', icone: '🛡️' },
  { nome: 'Limpeza', descricao: 'Equipe de limpeza e organização', cor: '#95A5A6', icone: '🧹' },
];

const insertFuncao = db.prepare(`
  INSERT OR IGNORE INTO funcoes (nome, descricao, cor, icone) VALUES (?, ?, ?, ?)
`);

for (const funcao of funcoesPadrao) {
  insertFuncao.run(funcao.nome, funcao.descricao, funcao.cor, funcao.icone);
}

// Inserir cultos de exemplo
const cultosExemplo = [
  {
    nome: 'Culto de Domingo Manhã',
    data: getNextDayOfWeek(0),
    horario: '09:00',
    tipo: 'culto',
    local: 'Templo Principal',
    descricao: 'Culto dominical da manhã'
  },
  {
    nome: 'Culto de Domingo Noite',
    data: getNextDayOfWeek(0),
    horario: '19:00',
    tipo: 'culto',
    local: 'Templo Principal',
    descricao: 'Culto dominical da noite'
  },
  {
    nome: 'Culto de Quarta-feira',
    data: getNextDayOfWeek(3),
    horario: '19:30',
    tipo: 'culto',
    local: 'Templo Principal',
    descricao: 'Culto de meio de semana'
  }
];

const insertCulto = db.prepare(`
  INSERT OR IGNORE INTO cultos (nome, data, horario, tipo, local, descricao) VALUES (?, ?, ?, ?, ?, ?)
`);

for (const culto of cultosExemplo) {
  insertCulto.run(culto.nome, culto.data, culto.horario, culto.tipo, culto.local, culto.descricao);
}

function getNextDayOfWeek(dayOfWeek) {
  const today = new Date();
  const day = today.getDay();
  const diff = (dayOfWeek - day + 7) % 7 || 7;
  const nextDay = new Date(today);
  nextDay.setDate(today.getDate() + diff);
  return nextDay.toISOString().split('T')[0];
}

console.log('✅ Banco de dados configurado com sucesso!');
console.log(`📁 Localização: ${fullDbPath}`);

db.close();

module.exports = { fullDbPath };
