<?php
/**
 * Database connection and initialization using SQLite
 * Sistema de Escala de Voluntários - Igreja
 */

define('DB_PATH', __DIR__ . '/../data/church.db');

function getDB() {
    static $db = null;
    if ($db === null) {
        $dataDir = __DIR__ . '/../data';
        if (!is_dir($dataDir)) {
            mkdir($dataDir, 0755, true);
        }
        $db = new PDO('sqlite:' . DB_PATH);
        $db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $db->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $db->exec('PRAGMA foreign_keys = ON;');
        initDatabase($db);
    }
    return $db;
}

function initDatabase(PDO $db) {
    $db->exec("
        CREATE TABLE IF NOT EXISTS ministerios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            descricao TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS voluntarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nome TEXT NOT NULL,
            telefone TEXT NOT NULL,
            email TEXT,
            ministerio_id INTEGER,
            foto TEXT,
            ativo INTEGER DEFAULT 1,
            observacoes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (ministerio_id) REFERENCES ministerios(id)
        );

        CREATE TABLE IF NOT EXISTS cultos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            titulo TEXT NOT NULL,
            data DATE NOT NULL,
            hora TIME NOT NULL,
            local TEXT DEFAULT 'Templo Principal',
            tipo TEXT DEFAULT 'culto',
            observacoes TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS escalas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            culto_id INTEGER NOT NULL,
            voluntario_id INTEGER NOT NULL,
            ministerio_id INTEGER,
            funcao TEXT,
            status TEXT DEFAULT 'confirmado',
            notificado_antes INTEGER DEFAULT 0,
            notificado_dia INTEGER DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (culto_id) REFERENCES cultos(id) ON DELETE CASCADE,
            FOREIGN KEY (voluntario_id) REFERENCES voluntarios(id) ON DELETE CASCADE,
            FOREIGN KEY (ministerio_id) REFERENCES ministerios(id)
        );

        CREATE TABLE IF NOT EXISTS configuracoes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chave TEXT UNIQUE NOT NULL,
            valor TEXT,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS notificacoes_log (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            escala_id INTEGER,
            voluntario_id INTEGER,
            tipo TEXT,
            mensagem TEXT,
            status TEXT DEFAULT 'enviado',
            enviado_em DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (escala_id) REFERENCES escalas(id),
            FOREIGN KEY (voluntario_id) REFERENCES voluntarios(id)
        );
    ");

    // Seed default ministerios
    $count = $db->query("SELECT COUNT(*) as c FROM ministerios")->fetch()['c'];
    if ($count == 0) {
        $ministerios = [
            ['Louvor e Adoração', 'Equipe de músicos, vocalistas e dançarinos'],
            ['Mídia e Transmissão', 'Operação de câmeras, som, telão e transmissão online'],
            ['Recepção e Acolhimento', 'Recepcionistas e porteiros'],
            ['Intercessão', 'Equipe de oração e intercessão'],
            ['Infantil', 'Professores e auxiliares da escola bíblica infantil'],
            ['Jovens', 'Líderes e auxiliares do ministério de jovens'],
            ['Diáconos e Obreiros', 'Diáconos e obreiros gerais'],
            ['Evangelismo', 'Equipe de evangelismo e missões'],
        ];
        $stmt = $db->prepare("INSERT INTO ministerios (nome, descricao) VALUES (?, ?)");
        foreach ($ministerios as $m) {
            $stmt->execute($m);
        }
    }

    // Seed default configurations
    $configs = [
        ['nome_igreja', 'Minha Igreja'],
        ['whatsapp_api_key', ''],
        ['whatsapp_instance', ''],
        ['whatsapp_base_url', 'https://api.z-api.io'],
        ['mensagem_antes', 'Olá {nome}! 🙏 Lembrando que amanhã ({data} às {hora}) você está escalado(a) para servir no {culto} - Função: {funcao}. Contamos com você! Que Deus abençoe. 🕊️'],
        ['mensagem_dia', 'Bom dia, {nome}! ☀️ Hoje é dia de servir! Você está escalado(a) para o {culto} às {hora} - Função: {funcao}. Que Deus te abençoe nesse serviço! 🙏'],
    ];
    $stmt = $db->prepare("INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES (?, ?)");
    foreach ($configs as $c) {
        $stmt->execute($c);
    }
}

function getConfig($chave) {
    $db = getDB();
    $stmt = $db->prepare("SELECT valor FROM configuracoes WHERE chave = ?");
    $stmt->execute([$chave]);
    $row = $stmt->fetch();
    return $row ? $row['valor'] : null;
}

function setConfig($chave, $valor) {
    $db = getDB();
    $stmt = $db->prepare("INSERT OR REPLACE INTO configuracoes (chave, valor, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)");
    $stmt->execute([$chave, $valor]);
}
