import Database from 'better-sqlite3';
import * as path from 'path';
import * as fs from 'fs';

const dbPath = path.join(__dirname, '../prisma/dev.db');

// Verificar se o banco existe, se não, criar
if (!fs.existsSync(dbPath)) {
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }

  // Criar o banco com o schema
  const db = new Database(dbPath);
  const schemaPath = path.join(__dirname, '../database/init.sql');
  const schema = fs.readFileSync(schemaPath, 'utf-8');

  schema.split(';').forEach((statement) => {
    if (statement.trim()) {
      db.exec(statement);
    }
  });

  db.close();
}

// Conectar ao banco
const db = new Database(dbPath);

// Habilitar WAL mode para melhor concorrência
db.pragma('journal_mode = WAL');

// Queries preparadas para Usuario
export const usuarioQueries = {
  login: db.prepare('SELECT id, nome, email, cargo FROM Usuario WHERE email = ? AND senha = ?'),
  getAll: db.prepare('SELECT id, nome, email, cargo FROM Usuario'),
  getById: db.prepare('SELECT * FROM Usuario WHERE id = ?'),
  getByEmail: db.prepare('SELECT * FROM Usuario WHERE email = ?'),
  create: db.prepare(`
    INSERT INTO Usuario (nome, email, senha, cargo)
    VALUES (?, ?, ?, ?)
  `),
  update: db.prepare(`
    UPDATE Usuario
    SET nome = COALESCE(?, nome),
        senha = COALESCE(?, senha),
        cargo = COALESCE(?, cargo),
        atualizadoEm = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  delete: db.prepare('DELETE FROM Usuario WHERE id = ?'),
};

// Queries preparadas para Evento
export const eventoQueries = {
  getAll: db.prepare(`
    SELECT e.* FROM Evento e
    ORDER BY e.data DESC
  `),
  getById: db.prepare('SELECT * FROM Evento WHERE id = ?'),
  create: db.prepare(`
    INSERT INTO Evento (titulo, data, responsavel, status, local, curso, tipoEvento, modalidade, descricao, imagem, documento, link)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  update: db.prepare(`
    UPDATE Evento
    SET titulo = COALESCE(?, titulo),
        data = COALESCE(?, data),
        responsavel = COALESCE(?, responsavel),
        status = COALESCE(?, status),
        local = COALESCE(?, local),
        curso = COALESCE(?, curso),
        tipoEvento = COALESCE(?, tipoEvento),
        modalidade = COALESCE(?, modalidade),
        descricao = COALESCE(?, descricao),
        imagem = COALESCE(?, imagem),
        documento = COALESCE(?, documento),
        link = COALESCE(?, link),
        atualizadoEm = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  delete: db.prepare('DELETE FROM Evento WHERE id = ?'),
};

// Queries preparadas para OdsEvento
export const odsEventoQueries = {
  getByEvento: db.prepare('SELECT * FROM OdsEvento WHERE eventoId = ?'),
  deleteByEvento: db.prepare('DELETE FROM OdsEvento WHERE eventoId = ?'),
  create: db.prepare(`
    INSERT INTO OdsEvento (eventoId, odsNumero)
    VALUES (?, ?)
  `),
};

// Queries preparadas para AnexoEvento
export const anexoEventoQueries = {
  getByEvento: db.prepare('SELECT * FROM AnexoEvento WHERE eventoId = ?'),
  deleteByEvento: db.prepare('DELETE FROM AnexoEvento WHERE eventoId = ?'),
  create: db.prepare(`
    INSERT INTO AnexoEvento (eventoId, nome)
    VALUES (?, ?)
  `),
};

// Queries preparadas para ComentarioEvento
export const comentarioQueries = {
  getByEvento: db.prepare(`
    SELECT c.*, u.nome as usuarioNome, u.email as usuarioEmail
    FROM ComentarioEvento c
    LEFT JOIN Usuario u ON c.usuarioId = u.id
    WHERE c.eventoId = ?
    ORDER BY c.criadoEm DESC
  `),
  getById: db.prepare('SELECT * FROM ComentarioEvento WHERE id = ?'),
  create: db.prepare(`
    INSERT INTO ComentarioEvento (eventoId, usuarioId, autor, conteudo)
    VALUES (?, ?, ?, ?)
  `),
  update: db.prepare(`
    UPDATE ComentarioEvento
    SET conteudo = ?,
        atualizadoEm = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  delete: db.prepare('DELETE FROM ComentarioEvento WHERE id = ?'),
};

// Queries preparadas para ProfessorCoordenador
export const professorQueries = {
  getAll: db.prepare('SELECT * FROM ProfessorCoordenador'),
  getById: db.prepare('SELECT * FROM ProfessorCoordenador WHERE id = ?'),
  getByEmail: db.prepare('SELECT * FROM ProfessorCoordenador WHERE email = ?'),
  create: db.prepare(`
    INSERT INTO ProfessorCoordenador (nome, email, senha, curso)
    VALUES (?, ?, ?, ?)
  `),
  update: db.prepare(`
    UPDATE ProfessorCoordenador
    SET nome = ?, email = ?, senha = ?, curso = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  delete: db.prepare('DELETE FROM ProfessorCoordenador WHERE id = ?'),
};

// Queries preparadas para ProjetoPesquisa
export const projetoPesquisaQueries = {
  getAll: db.prepare('SELECT * FROM ProjetoPesquisa ORDER BY createdAt DESC'),
  getById: db.prepare('SELECT * FROM ProjetoPesquisa WHERE id = ?'),
  getByProfessor: db.prepare('SELECT * FROM ProjetoPesquisa WHERE professorCoordenadorId = ? ORDER BY createdAt DESC'),
  create: db.prepare(`
    INSERT INTO ProjetoPesquisa (titulo, areaTematica, descricao, momentoOcorre, problemaPesquisa, metodologia, resultadosEsperados, imagem, professorCoordenadorId)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),
  update: db.prepare(`
    UPDATE ProjetoPesquisa
    SET titulo = ?, areaTematica = ?, descricao = ?, momentoOcorre = ?, problemaPesquisa = ?, metodologia = ?, resultadosEsperados = ?, imagem = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  delete: db.prepare('DELETE FROM ProjetoPesquisa WHERE id = ?'),
};

// Queries preparadas para ProjetoExtensao
export const projetoExtensaoQueries = {
  getAll: db.prepare('SELECT * FROM ProjetoExtensao ORDER BY createdAt DESC'),
  getById: db.prepare('SELECT * FROM ProjetoExtensao WHERE id = ?'),
  getByProfessor: db.prepare('SELECT * FROM ProjetoExtensao WHERE professorCoordenadorId = ? ORDER BY createdAt DESC'),
  create: db.prepare(`
    INSERT INTO ProjetoExtensao (titulo, areaTematica, descricao, momentoOcorre, tipoPessoasProcuram, comunidadeEnvolvida, imagem, professorCoordenadorId)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),
  update: db.prepare(`
    UPDATE ProjetoExtensao
    SET titulo = ?, areaTematica = ?, descricao = ?, momentoOcorre = ?, tipoPessoasProcuram = ?, comunidadeEnvolvida = ?, imagem = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  delete: db.prepare('DELETE FROM ProjetoExtensao WHERE id = ?'),
};

// Queries preparadas para Materia
export const materiaQueries = {
  getAll: db.prepare('SELECT * FROM Materia'),
  getById: db.prepare('SELECT * FROM Materia WHERE id = ?'),
  getByNome: db.prepare('SELECT * FROM Materia WHERE nome = ?'),
  create: db.prepare(`
    INSERT INTO Materia (nome, descricao)
    VALUES (?, ?)
  `),
  update: db.prepare(`
    UPDATE Materia
    SET nome = ?, descricao = ?, updatedAt = CURRENT_TIMESTAMP
    WHERE id = ?
  `),
  delete: db.prepare('DELETE FROM Materia WHERE id = ?'),
};

// Queries preparadas para MateriaProfessor
export const materiaProfessorQueries = {
  getAll: db.prepare('SELECT * FROM MateriaProfessor'),
  getByMateria: db.prepare('SELECT * FROM MateriaProfessor WHERE materiaId = ?'),
  getByProfessor: db.prepare('SELECT * FROM MateriaProfessor WHERE professorId = ?'),
  create: db.prepare(`
    INSERT INTO MateriaProfessor (professorId, materiaId, tipoCoordenacao)
    VALUES (?, ?, ?)
  `),
  delete: db.prepare('DELETE FROM MateriaProfessor WHERE id = ?'),
};

export function getDatabase() {
  return db;
}

export function closeDatabase() {
  db.close();
}
