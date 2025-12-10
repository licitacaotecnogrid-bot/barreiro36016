import { Hono } from "hono";
import { cors } from "hono/cors";

interface D1Database {
  prepare(sql: string): D1Statement;
}

interface D1Statement {
  bind(...values: any[]): D1Statement;
  run(): Promise<D1Result>;
  all(): Promise<D1Result>;
  first(): Promise<any>;
  raw(): Promise<any[]>;
}

interface D1Result {
  success: boolean;
  results?: any[];
}

// Define the type for the Cloudflare context
type HonoWithD1 = Hono<{
  Bindings: {
    DB: D1Database;
  };
}>;

const app: HonoWithD1 = new Hono();

// Middleware
app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["Content-Type"],
    credentials: false,
  })
);

// Handle preflight requests explicitly
app.options("*", (c) => c.text("", 204));

// ============= USUARIOS ENDPOINTS =============

app.post("/login", async (c) => {
  try {
    const { email, senha } = await c.req.json();
    if (!email || !senha) {
      return c.json({ error: "Email e senha são obrigatórios" }, 400);
    }

    const db = c.env.DB;
    const result = await db.prepare('SELECT id, nome, email, cargo FROM Usuario WHERE email = ? AND senha = ?')
      .bind(email, senha)
      .first();

    if (!result) {
      return c.json({ error: "Usuário não encontrado ou senha incorreta" }, 401);
    }

    return c.json({
      id: result.id,
      nome: result.nome,
      email: result.email,
      cargo: result.cargo,
    });
  } catch (error) {
    console.error("Login error:", error);
    return c.json({ error: "Erro ao fazer login" }, 500);
  }
});

app.get("/usuarios", async (c) => {
  try {
    const db = c.env.DB;
    const result = await db.prepare('SELECT id, nome, email, cargo FROM Usuario')
      .all();

    return c.json(result.results || []);
  } catch (error) {
    return c.json({ error: "Erro ao buscar usuários" }, 500);
  }
});

app.post("/usuarios", async (c) => {
  try {
    const { nome, email, senha, cargo } = await c.req.json();

    if (!nome || !email || !senha || !cargo) {
      return c.json({ error: "Todos os campos são obrigatórios" }, 400);
    }

    const db = c.env.DB;
    
    // Check if email already exists
    const existing = await db.prepare('SELECT id FROM Usuario WHERE email = ?')
      .bind(email)
      .first();

    if (existing) {
      return c.json({ error: "Email já cadastrado" }, 400);
    }

    const result = await db.prepare(
      'INSERT INTO Usuario (nome, email, senha, cargo) VALUES (?, ?, ?, ?)'
    ).bind(nome, email, senha, cargo).run();

    if (result.success) {
      return c.json({
        id: result.meta?.last_row_id,
        nome,
        email,
        cargo,
      }, 201);
    }

    return c.json({ error: "Erro ao criar usuário" }, 500);
  } catch (error) {
    return c.json({ error: "Erro ao criar usuário" }, 500);
  }
});

app.put("/usuarios/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const { nome, senha, cargo } = await c.req.json();

    const db = c.env.DB;
    
    const updateParts = [];
    const values = [];

    if (nome) {
      updateParts.push("nome = ?");
      values.push(nome);
    }
    if (senha) {
      updateParts.push("senha = ?");
      values.push(senha);
    }
    if (cargo) {
      updateParts.push("cargo = ?");
      values.push(cargo);
    }

    if (updateParts.length === 0) {
      return c.json({ error: "Nenhum campo para atualizar" }, 400);
    }

    updateParts.push("atualizadoEm = CURRENT_TIMESTAMP");
    values.push(id);

    const result = await db.prepare(
      `UPDATE Usuario SET ${updateParts.join(", ")} WHERE id = ?`
    ).bind(...values).run();

    if (result.success) {
      const user = await db.prepare('SELECT * FROM Usuario WHERE id = ?').bind(id).first();
      return c.json({
        id: user.id,
        nome: user.nome,
        email: user.email,
        cargo: user.cargo,
      });
    }

    return c.json({ error: "Erro ao atualizar usuário" }, 500);
  } catch (error) {
    return c.json({ error: "Erro ao atualizar usuário" }, 500);
  }
});

app.delete("/usuarios/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const db = c.env.DB;
    const result = await db.prepare('DELETE FROM Usuario WHERE id = ?').bind(id).run();

    if (result.success) {
      return c.json({ message: "Usuário deletado com sucesso" });
    }

    return c.json({ error: "Erro ao deletar usuário" }, 500);
  } catch (error) {
    return c.json({ error: "Erro ao deletar usuário" }, 500);
  }
});

// ============= EVENTOS ENDPOINTS =============

app.get("/eventos", async (c) => {
  try {
    const db = c.env.DB;
    const result = await db.prepare('SELECT * FROM Evento ORDER BY data DESC').all();
    
    const eventos = result.results || [];
    
    // Get ODS and anexos for each event
    const eventosComDetalhes = await Promise.all(
      eventos.map(async (evento) => {
        const ods = await db.prepare('SELECT * FROM OdsEvento WHERE eventoId = ?')
          .bind(evento.id).all();
        const anexos = await db.prepare('SELECT * FROM AnexoEvento WHERE eventoId = ?')
          .bind(evento.id).all();

        return {
          ...evento,
          odsAssociadas: ods.results || [],
          anexos: anexos.results || [],
        };
      })
    );

    return c.json(eventosComDetalhes);
  } catch (error) {
    return c.json({ error: "Erro ao buscar eventos" }, 500);
  }
});

app.get("/eventos/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const db = c.env.DB;
    const evento = await db.prepare('SELECT * FROM Evento WHERE id = ?').bind(id).first();

    if (!evento) {
      return c.json({ error: "Evento não encontrado" }, 404);
    }

    const ods = await db.prepare('SELECT * FROM OdsEvento WHERE eventoId = ?').bind(id).all();
    const anexos = await db.prepare('SELECT * FROM AnexoEvento WHERE eventoId = ?').bind(id).all();

    return c.json({
      ...evento,
      odsAssociadas: ods.results || [],
      anexos: anexos.results || [],
    });
  } catch (error) {
    return c.json({ error: "Erro ao buscar evento" }, 500);
  }
});

app.post("/eventos", async (c) => {
  try {
    const {
      titulo,
      data,
      responsavel,
      status,
      local,
      curso,
      tipoEvento,
      modalidade,
      descricao,
      imagem,
      documento,
      link,
      odsAssociadas,
      anexos,
    } = await c.req.json();

    if (!titulo || !data || !responsavel || !tipoEvento || !modalidade) {
      return c.json({ error: "Campos obrigatórios faltando" }, 400);
    }

    const db = c.env.DB;
    
    const result = await db.prepare(`
      INSERT INTO Evento (titulo, data, responsavel, status, local, curso, tipoEvento, modalidade, descricao, imagem, documento, link)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(
      titulo,
      new Date(data).toISOString(),
      responsavel,
      status || "Pendente",
      local || null,
      curso || "Análise e Desenvolvimento de Sistemas",
      tipoEvento,
      modalidade,
      descricao || null,
      imagem || null,
      documento || null,
      link || null
    ).run();

    if (!result.success) {
      return c.json({ error: "Erro ao criar evento" }, 500);
    }

    const eventoId = result.meta?.last_row_id;

    // Insert ODS
    if (odsAssociadas && Array.isArray(odsAssociadas)) {
      for (const ods of odsAssociadas) {
        await db.prepare('INSERT INTO OdsEvento (eventoId, odsNumero) VALUES (?, ?)')
          .bind(eventoId, ods).run();
      }
    }

    // Insert Anexos
    if (anexos && Array.isArray(anexos)) {
      for (const nome of anexos) {
        await db.prepare('INSERT INTO AnexoEvento (eventoId, nome) VALUES (?, ?)')
          .bind(eventoId, nome).run();
      }
    }

    const evento = await db.prepare('SELECT * FROM Evento WHERE id = ?').bind(eventoId).first();
    const odsData = await db.prepare('SELECT * FROM OdsEvento WHERE eventoId = ?').bind(eventoId).all();
    const anexosData = await db.prepare('SELECT * FROM AnexoEvento WHERE eventoId = ?').bind(eventoId).all();

    return c.json({
      ...evento,
      odsAssociadas: odsData.results || [],
      anexos: anexosData.results || [],
    }, 201);
  } catch (error) {
    console.error(error);
    return c.json({ error: "Erro ao criar evento" }, 500);
  }
});

app.put("/eventos/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const {
      titulo,
      data,
      responsavel,
      status,
      local,
      curso,
      tipoEvento,
      modalidade,
      descricao,
      imagem,
      documento,
      link,
      odsAssociadas,
      anexos,
    } = await c.req.json();

    const db = c.env.DB;

    const updateParts = [];
    const values = [];

    if (titulo) {
      updateParts.push("titulo = ?");
      values.push(titulo);
    }
    if (data) {
      updateParts.push("data = ?");
      values.push(new Date(data).toISOString());
    }
    if (responsavel) {
      updateParts.push("responsavel = ?");
      values.push(responsavel);
    }
    if (status !== undefined) {
      updateParts.push("status = ?");
      values.push(status);
    }
    if (local !== undefined) {
      updateParts.push("local = ?");
      values.push(local);
    }
    if (curso) {
      updateParts.push("curso = ?");
      values.push(curso);
    }
    if (tipoEvento) {
      updateParts.push("tipoEvento = ?");
      values.push(tipoEvento);
    }
    if (modalidade) {
      updateParts.push("modalidade = ?");
      values.push(modalidade);
    }
    if (descricao !== undefined) {
      updateParts.push("descricao = ?");
      values.push(descricao);
    }
    if (imagem) {
      updateParts.push("imagem = ?");
      values.push(imagem);
    }
    if (documento) {
      updateParts.push("documento = ?");
      values.push(documento);
    }
    if (link !== undefined) {
      updateParts.push("link = ?");
      values.push(link);
    }

    if (updateParts.length > 0) {
      updateParts.push("atualizadoEm = CURRENT_TIMESTAMP");
      values.push(id);

      await db.prepare(
        `UPDATE Evento SET ${updateParts.join(", ")} WHERE id = ?`
      ).bind(...values).run();
    }

    // Delete and recreate ODS and Anexos
    if (odsAssociadas) {
      await db.prepare('DELETE FROM OdsEvento WHERE eventoId = ?').bind(id).run();
      for (const ods of odsAssociadas) {
        await db.prepare('INSERT INTO OdsEvento (eventoId, odsNumero) VALUES (?, ?)')
          .bind(id, ods).run();
      }
    }

    if (anexos) {
      await db.prepare('DELETE FROM AnexoEvento WHERE eventoId = ?').bind(id).run();
      for (const nome of anexos) {
        await db.prepare('INSERT INTO AnexoEvento (eventoId, nome) VALUES (?, ?)')
          .bind(id, nome).run();
      }
    }

    const evento = await db.prepare('SELECT * FROM Evento WHERE id = ?').bind(id).first();
    const odsData = await db.prepare('SELECT * FROM OdsEvento WHERE eventoId = ?').bind(id).all();
    const anexosData = await db.prepare('SELECT * FROM AnexoEvento WHERE eventoId = ?').bind(id).all();

    return c.json({
      ...evento,
      odsAssociadas: odsData.results || [],
      anexos: anexosData.results || [],
    });
  } catch (error) {
    return c.json({ error: "Erro ao atualizar evento" }, 500);
  }
});

app.delete("/eventos/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const db = c.env.DB;
    const result = await db.prepare('DELETE FROM Evento WHERE id = ?').bind(id).run();

    if (result.success) {
      return c.json({ message: "Evento deletado com sucesso" });
    }

    return c.json({ error: "Erro ao deletar evento" }, 500);
  } catch (error) {
    return c.json({ error: "Erro ao deletar evento" }, 500);
  }
});

// ============= COMENTÁRIOS ENDPOINTS =============

app.get("/eventos/:eventoId/comentarios", async (c) => {
  try {
    const eventoId = parseInt(c.req.param("eventoId"));
    const db = c.env.DB;
    const result = await db.prepare(`
      SELECT c.*, u.nome as usuarioNome, u.email as usuarioEmail
      FROM ComentarioEvento c
      LEFT JOIN Usuario u ON c.usuarioId = u.id
      WHERE c.eventoId = ?
      ORDER BY c.criadoEm DESC
    `).bind(eventoId).all();

    return c.json(result.results || []);
  } catch (error) {
    return c.json({ error: "Erro ao buscar comentários" }, 500);
  }
});

app.post("/eventos/:eventoId/comentarios", async (c) => {
  try {
    const eventoId = parseInt(c.req.param("eventoId"));
    const { conteudo, autor, usuarioId } = await c.req.json();

    if (!conteudo || !autor) {
      return c.json({ error: "Conteúdo e autor são obrigatórios" }, 400);
    }

    const db = c.env.DB;
    const result = await db.prepare(
      'INSERT INTO ComentarioEvento (eventoId, usuarioId, autor, conteudo) VALUES (?, ?, ?, ?)'
    ).bind(eventoId, usuarioId || null, autor, conteudo).run();

    if (result.success) {
      const comentario = await db.prepare('SELECT * FROM ComentarioEvento WHERE id = ?')
        .bind(result.meta?.last_row_id).first();
      return c.json(comentario, 201);
    }

    return c.json({ error: "Erro ao criar comentário" }, 500);
  } catch (error) {
    return c.json({ error: "Erro ao criar comentário" }, 500);
  }
});

app.put("/eventos/:eventoId/comentarios/:comentarioId", async (c) => {
  try {
    const comentarioId = parseInt(c.req.param("comentarioId"));
    const { conteudo } = await c.req.json();

    const db = c.env.DB;
    const result = await db.prepare(
      'UPDATE ComentarioEvento SET conteudo = ?, atualizadoEm = CURRENT_TIMESTAMP WHERE id = ?'
    ).bind(conteudo, comentarioId).run();

    if (result.success) {
      const comentario = await db.prepare('SELECT * FROM ComentarioEvento WHERE id = ?')
        .bind(comentarioId).first();
      return c.json(comentario);
    }

    return c.json({ error: "Erro ao atualizar comentário" }, 500);
  } catch (error) {
    return c.json({ error: "Erro ao atualizar comentário" }, 500);
  }
});

app.delete("/eventos/:eventoId/comentarios/:comentarioId", async (c) => {
  try {
    const comentarioId = parseInt(c.req.param("comentarioId"));
    const db = c.env.DB;
    const result = await db.prepare('DELETE FROM ComentarioEvento WHERE id = ?').bind(comentarioId).run();

    if (result.success) {
      return c.json({ message: "Comentário deletado com sucesso" });
    }

    return c.json({ error: "Erro ao deletar comentário" }, 500);
  } catch (error) {
    return c.json({ error: "Erro ao deletar comentário" }, 500);
  }
});

// ============= PROFESSORES ENDPOINTS =============

app.get("/professores", async (c) => {
  try {
    const db = c.env.DB;
    const result = await db.prepare('SELECT * FROM ProfessorCoordenador').all();
    return c.json(result.results || []);
  } catch (error) {
    return c.json({ error: "Failed to fetch professors" }, 500);
  }
});

app.post("/professores", async (c) => {
  try {
    const { nome, email, senha, curso } = await c.req.json();
    if (!nome || !email || !senha || !curso) {
      return c.json({ error: "Missing required fields" }, 400);
    }

    const db = c.env.DB;
    
    const existing = await db.prepare('SELECT id FROM ProfessorCoordenador WHERE email = ?')
      .bind(email).first();

    if (existing) {
      return c.json({ error: "Email já cadastrado" }, 400);
    }

    const result = await db.prepare(
      'INSERT INTO ProfessorCoordenador (nome, email, senha, curso) VALUES (?, ?, ?, ?)'
    ).bind(nome, email, senha, curso).run();

    if (result.success) {
      const professor = await db.prepare('SELECT * FROM ProfessorCoordenador WHERE id = ?')
        .bind(result.meta?.last_row_id).first();
      return c.json(professor, 201);
    }

    return c.json({ error: "Failed to create professor" }, 500);
  } catch (error) {
    return c.json({ error: "Failed to create professor" }, 500);
  }
});

app.get("/professores/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const db = c.env.DB;
    const professor = await db.prepare('SELECT * FROM ProfessorCoordenador WHERE id = ?').bind(id).first();

    if (!professor) {
      return c.json({ error: "Professor not found" }, 404);
    }

    return c.json(professor);
  } catch (error) {
    return c.json({ error: "Failed to fetch professor" }, 500);
  }
});

app.put("/professores/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const { nome, email, senha, curso } = await c.req.json();

    const db = c.env.DB;
    
    const updateParts = [];
    const values = [];

    if (nome) {
      updateParts.push("nome = ?");
      values.push(nome);
    }
    if (email) {
      updateParts.push("email = ?");
      values.push(email);
    }
    if (senha) {
      updateParts.push("senha = ?");
      values.push(senha);
    }
    if (curso) {
      updateParts.push("curso = ?");
      values.push(curso);
    }

    if (updateParts.length === 0) {
      return c.json({ error: "Nenhum campo para atualizar" }, 400);
    }

    updateParts.push("updatedAt = CURRENT_TIMESTAMP");
    values.push(id);

    const result = await db.prepare(
      `UPDATE ProfessorCoordenador SET ${updateParts.join(", ")} WHERE id = ?`
    ).bind(...values).run();

    if (result.success) {
      const professor = await db.prepare('SELECT * FROM ProfessorCoordenador WHERE id = ?').bind(id).first();
      return c.json(professor);
    }

    return c.json({ error: "Failed to update professor" }, 500);
  } catch (error) {
    return c.json({ error: "Failed to update professor" }, 500);
  }
});

app.delete("/professores/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const db = c.env.DB;
    const result = await db.prepare('DELETE FROM ProfessorCoordenador WHERE id = ?').bind(id).run();

    if (result.success) {
      return c.json({ message: "Professor deletado com sucesso" });
    }

    return c.json({ error: "Failed to delete professor" }, 500);
  } catch (error) {
    return c.json({ error: "Failed to delete professor" }, 500);
  }
});

// ============= MATERIAS ENDPOINTS =============

app.get("/materias", async (c) => {
  try {
    const db = c.env.DB;
    const result = await db.prepare('SELECT * FROM Materia').all();
    return c.json(result.results || []);
  } catch (error) {
    return c.json({ error: "Failed to fetch subjects" }, 500);
  }
});

app.post("/materias", async (c) => {
  try {
    const { nome, descricao } = await c.req.json();

    const db = c.env.DB;
    
    const existing = await db.prepare('SELECT id FROM Materia WHERE nome = ?')
      .bind(nome).first();

    if (existing) {
      return c.json({ error: "Matéria com esse nome já existe" }, 400);
    }

    const result = await db.prepare(
      'INSERT INTO Materia (nome, descricao) VALUES (?, ?)'
    ).bind(nome, descricao).run();

    if (result.success) {
      const materia = await db.prepare('SELECT * FROM Materia WHERE id = ?')
        .bind(result.meta?.last_row_id).first();
      return c.json(materia, 201);
    }

    return c.json({ error: "Failed to create subject" }, 500);
  } catch (error) {
    return c.json({ error: "Failed to create subject" }, 500);
  }
});

app.get("/materias/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const db = c.env.DB;
    const materia = await db.prepare('SELECT * FROM Materia WHERE id = ?').bind(id).first();

    if (!materia) {
      return c.json({ error: "Materia not found" }, 404);
    }

    return c.json(materia);
  } catch (error) {
    return c.json({ error: "Failed to fetch subject" }, 500);
  }
});

app.put("/materias/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const { nome, descricao } = await c.req.json();

    const db = c.env.DB;
    
    const updateParts = [];
    const values = [];

    if (nome) {
      updateParts.push("nome = ?");
      values.push(nome);
    }
    if (descricao) {
      updateParts.push("descricao = ?");
      values.push(descricao);
    }

    if (updateParts.length === 0) {
      return c.json({ error: "Nenhum campo para atualizar" }, 400);
    }

    updateParts.push("updatedAt = CURRENT_TIMESTAMP");
    values.push(id);

    const result = await db.prepare(
      `UPDATE Materia SET ${updateParts.join(", ")} WHERE id = ?`
    ).bind(...values).run();

    if (result.success) {
      const materia = await db.prepare('SELECT * FROM Materia WHERE id = ?').bind(id).first();
      return c.json(materia);
    }

    return c.json({ error: "Failed to update subject" }, 500);
  } catch (error) {
    return c.json({ error: "Failed to update subject" }, 500);
  }
});

app.delete("/materias/:id", async (c) => {
  try {
    const id = parseInt(c.req.param("id"));
    const db = c.env.DB;
    const result = await db.prepare('DELETE FROM Materia WHERE id = ?').bind(id).run();

    if (result.success) {
      return c.json({ message: "Matéria deletada com sucesso" });
    }

    return c.json({ error: "Failed to delete subject" }, 500);
  } catch (error) {
    return c.json({ error: "Failed to delete subject" }, 500);
  }
});

// Health check
app.get("/ping", (c) => {
  return c.json({ message: "pong" });
});

app.get("/demo", (c) => {
  return c.json({ message: "Demo endpoint working" });
});

export default app;
