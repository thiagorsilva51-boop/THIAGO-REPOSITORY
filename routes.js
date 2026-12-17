// routes.js — rotas da API. Uso no server.js:  require('./routes')(app, db);
module.exports = (app, db) => {
  const rota = (fn) => async (req, res) => {
    try { res.json(await fn(req)); }
    catch (e) { console.error(e); res.status(500).json({ erro: e.message }); }
  };
  const like = (s) => `%${s}%`;

  // Lista de bairros (para filtros)
  app.get('/api/bairros', rota(async () =>
    (await db.query('SELECT bairrosaude_codigo AS codigo, bairrosaude_descricao AS nome, distritosanitario_codigo AS distrito FROM lista_de_bairros ORDER BY nome'))[0]));

  // RPAs (sem geometria) e uma RPA com geometria
  app.get('/api/rpas', rota(async () =>
    (await db.query('SELECT crpaaacodi AS rpa, count_cbai AS bairros, st_area_sh AS area FROM limites_por_rpa_2023 ORDER BY rpa'))[0]));

  app.get('/api/rpas/:id', rota(async (req) => {
    const [[r]] = await db.query('SELECT * FROM limites_por_rpa_2023 WHERE crpaaacodi = ?', [req.params.id]);
    if (!r) return { erro: 'RPA não encontrada' };
    r.geom_geojson = JSON.parse(r.geom_geojson);
    return r;
  }));

  // Escolas: /api/escolas?ano=2023&rpa=3&bairro=CABANGA&q=dutra
  app.get('/api/escolas', rota(async (req) => {
    const tabela = req.query.ano === '2022' ? 'unidades_ensino_municipal_2022' : 'unidades_ensino_municipal_2023';
    const where = [], args = [];
    if (req.query.rpa)    { where.push('rpa = ?');       args.push(req.query.rpa); }
    if (req.query.bairro) { where.push('bairro = ?');    args.push(req.query.bairro); }
    if (req.query.q)      { where.push('escola LIKE ?'); args.push(like(req.query.q)); }
    const sql = `SELECT rpa, tipo, escola, rua, numero, bairro, qtd_alunos, qtd_turmas, qtd_professores,
                 escola_climatizada, quadra_coberta, biblioteca, sala_recurso, gestor, latitude, longitude
                 FROM ${tabela}` + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY escola LIMIT 500';
    return (await db.query(sql, args))[0];
  }));

  // Saúde: /api/saude?rpa=2&bairro=Torre&tipo=Hospitais&q=maria
  app.get('/api/saude', rota(async (req) => {
    const where = [], args = [];
    if (req.query.rpa)    { where.push('rpa = ?');             args.push(req.query.rpa); }
    if (req.query.bairro) { where.push('bairro = ?');          args.push(req.query.bairro); }
    if (req.query.tipo)   { where.push('tipo_unidade LIKE ?'); args.push(like(req.query.tipo)); }
    if (req.query.q)      { where.push('nome_oficial LIKE ?'); args.push(like(req.query.q)); }
    const sql = `SELECT tipo_unidade, nome_oficial, rpa, cnes, endereco, bairro, fone, horario, latitude, longitude
                 FROM rede_atencao_saude_recife` + (where.length ? ' WHERE ' + where.join(' AND ') : '') + ' ORDER BY nome_oficial LIMIT 500';
    return (await db.query(sql, args))[0];
  }));

  // CRAS (banco censo_suas_2024). Evita SELECT * — a tabela tem ~900 colunas.
  app.get('/api/cras', rota(async () =>
    (await db.query(`SELECT ibge, latitude, longitude, q0_1 AS nome, q0_2 AS tipo_logradouro, q0_3 AS rua, q0_4 AS numero,
                     q0_6 AS bairro, q0_8 AS cep, q0_9 AS cidade, q0_11 AS email, q0_12 AS telefone
                     FROM censo_suas_2024.censo_suas_2024_cras_dados_gerais`))[0]));

  // Resumo por RPA (para cards/gráficos)
  app.get('/api/resumo', rota(async () => {
    const [esc] = await db.query('SELECT rpa, COUNT(*) escolas, SUM(qtd_alunos) alunos FROM unidades_ensino_municipal_2023 GROUP BY rpa ORDER BY rpa');
    const [sau] = await db.query('SELECT rpa, COUNT(*) unidades_saude FROM rede_atencao_saude_recife GROUP BY rpa ORDER BY rpa');
    return { escolas: esc, saude: sau };
  }));
};
