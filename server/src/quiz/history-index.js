import { quizPlayerStatistics } from '../../../client/src/features/quiz/quiz-statistics.js';

const fail = message => { throw Object.assign(new Error(message), { status: 400 }); };
export function quizHistoryFilters(input = {}) {
  const result = {};
  for (const [key, choices] of Object.entries({ outcome: ['win','loss','abandoned'], visibility: ['public','private','friends'], difficulty: ['easy','medium','hard'] })) {
    if (input[key]) { if (!choices.includes(input[key])) fail('Filtre historique invalide.'); result[key] = input[key]; }
  }
  for (const key of ['ambience','category','format','participant']) if (input[key]) {
    if (typeof input[key] !== 'string' || input[key].length > 100) fail('Filtre historique invalide.'); result[key] = input[key];
  }
  for (const key of ['from','to']) if (input[key]) {
    if (typeof input[key] !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(input[key])) fail('Période invalide.');
    const time = Date.parse(`${input[key]}T00:00:00Z`);
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,10) !== input[key]) fail('Période invalide.');
    result[key] = time + (key === 'to' ? 86400000 - 1 : 0);
  }
  if (result.from > result.to) fail('Période invalide.');
  result.page = Number(input.page ?? 1); result.limit = Number(input.limit ?? 20);
  if (!Number.isSafeInteger(result.page) || result.page < 1 || result.page > 100000 || !Number.isSafeInteger(result.limit) || result.limit < 1 || result.limit > 50) fail('Pagination invalide.');
  return result;
}

export function createQuizHistoryIndex(db) {
  function index(snapshot) {
    db.prepare('DELETE FROM quiz_match_search WHERE match_id=?').run(snapshot.id);
    db.prepare('DELETE FROM quiz_match_facets WHERE match_id=?').run(snapshot.id);
    const facet = db.prepare('INSERT OR IGNORE INTO quiz_match_facets VALUES(?,?,?,?,?)');
    for (const record of snapshot.history ?? []) {
      const question = record.question;
      for (const category of new Set([question.categoryId,...(question.subcategoryIds ?? [])].filter(Boolean))) facet.run(snapshot.id,question.id,category,question.format,question.difficulty ?? '');
    }
    for (const player of snapshot.players.filter(row=>!row.id.startsWith("deleted-"))) {
      const stats = quizPlayerStatistics(snapshot.history ?? [],player.id), rank = snapshot.ranking.find(row=>row.id===player.id);
      const complete = !stats.incomplete, award = snapshot.awards?.[player.id];
      const outcome = player.abandoned ? 'abandoned' : snapshot.status === 'finished' && rank ? rank.winner ? 'win' : 'loss' : snapshot.status;
      const summary = { id:snapshot.id, startedAt:snapshot.startedAt, finishedAt:snapshot.finishedAt, activeDurationMs:snapshot.activeDurationMs,
        ambience:snapshot.ambience, visibility:snapshot.visibility, participants:snapshot.players.length, rank:rank?.rank ?? null, score:player.score,
        rounds:snapshot.options?.rounds ?? snapshot.summaries?.length ?? null, correct:complete ? stats.correct : null, questions:complete ? stats.questions : null,
        successRate:complete ? stats.successRate : null, bestStreak:complete ? stats.bestStreak : null,
        distinctions:Array.isArray(snapshot.distinctions) ? snapshot.distinctions.filter(row=>row.playerId===player.id) : snapshot.distinctions?.[player.id] ?? null, xp:award?.xp ?? null, tokens:award?.tokens ?? null,
        outcome, status:snapshot.status, incomplete:!complete || snapshot.dataVersion===0 };
      db.prepare('INSERT INTO quiz_match_search VALUES(?,?,?,?,?,?,?,?)').run(snapshot.id,player.id,snapshot.finishedAt,snapshot.ambience?.id ?? '',snapshot.visibility,outcome,snapshot.status,JSON.stringify(summary));
    }
  }
  if (!db.prepare("SELECT 1 FROM quiz_migrations WHERE id='history-search-v1'").get()) {
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(`CREATE TABLE quiz_match_search(match_id TEXT NOT NULL REFERENCES quiz_matches(id) ON DELETE CASCADE,user_id TEXT NOT NULL,finished_at INTEGER NOT NULL,ambience_id TEXT NOT NULL,visibility TEXT NOT NULL,outcome TEXT NOT NULL,status TEXT NOT NULL,data TEXT NOT NULL,PRIMARY KEY(match_id,user_id));
        CREATE INDEX quiz_match_search_user ON quiz_match_search(user_id,finished_at DESC,match_id DESC);
        CREATE INDEX quiz_match_search_outcome ON quiz_match_search(user_id,outcome,finished_at DESC);
        CREATE TABLE quiz_match_facets(match_id TEXT NOT NULL REFERENCES quiz_matches(id) ON DELETE CASCADE,question_id TEXT NOT NULL,category_id TEXT NOT NULL,format TEXT NOT NULL,difficulty TEXT NOT NULL,PRIMARY KEY(match_id,question_id,category_id));
        CREATE INDEX quiz_match_facets_category ON quiz_match_facets(category_id,format,difficulty,match_id);`);
      let cursor='';
      while(true){
        const batch=db.prepare('SELECT id,data FROM quiz_matches WHERE id>? ORDER BY id LIMIT 100').all(cursor);
        if(!batch.length)break;
        for(const row of batch)index(JSON.parse(row.data));
        cursor=batch.at(-1).id;
      }
      db.prepare('INSERT INTO quiz_migrations VALUES(?,?)').run('history-search-v1',Date.now()); db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
  }
  function list(userId, filters) {
    const where=['s.user_id=?'], args=[userId];
    for (const [key,column] of [['ambience','ambience_id'],['visibility','visibility'],['outcome','outcome']]) if(filters[key]) {where.push(`s.${column}=?`);args.push(filters[key]);}
    for (const [key,op] of [['from','>='],['to','<=']]) if(filters[key]!=null){where.push(`s.finished_at${op}?`);args.push(filters[key]);}
    if(filters.participant){where.push('EXISTS(SELECT 1 FROM quiz_match_members member WHERE member.match_id=s.match_id AND member.user_id=?)');args.push(filters.participant);}
    const facets=[];
    for(const [key,column] of [['category','category_id'],['format','format'],['difficulty','difficulty']]) if(filters[key]) {facets.push(`f.${column}=?`);args.push(filters[key]);}
    if(facets.length)where.push(`EXISTS(SELECT 1 FROM quiz_match_facets f WHERE f.match_id=s.match_id AND ${facets.join(' AND ')})`);
    const clause=where.join(' AND '),total=db.prepare(`SELECT count(*) n FROM quiz_match_search s WHERE ${clause}`).get(...args).n;
    const items=db.prepare(`SELECT s.data FROM quiz_match_search s WHERE ${clause} ORDER BY s.finished_at DESC,s.match_id DESC LIMIT ? OFFSET ?`).all(...args,filters.limit,(filters.page-1)*filters.limit).map(row=>JSON.parse(row.data));
    return {items,total,page:filters.page,limit:filters.limit};
  }
  function choices(userId) {
    return {
      ambiences:db.prepare("SELECT DISTINCT s.ambience_id id,json_extract(s.data,'$.ambience.name') name FROM quiz_match_search s WHERE s.user_id=? AND s.ambience_id<>'' ORDER BY name").all(userId),
      categories:db.prepare('SELECT DISTINCT f.category_id id FROM quiz_match_facets f JOIN quiz_match_search s ON s.match_id=f.match_id WHERE s.user_id=? ORDER BY id').all(userId),
      participants:db.prepare("SELECT m.user_id id,max(json_extract(m.data,'$.pseudo')) name FROM quiz_match_members m JOIN quiz_match_search s ON s.match_id=m.match_id WHERE s.user_id=? AND m.user_id<>? GROUP BY m.user_id ORDER BY name").all(userId,userId),
    };
  }
  return { index, list, choices, deleteUser:id=>db.prepare('DELETE FROM quiz_match_search WHERE user_id=?').run(id) };
}
