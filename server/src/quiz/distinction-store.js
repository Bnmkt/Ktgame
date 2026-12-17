import { quizDistinctionSeeds, quizDistinctionMetrics } from './distinction-catalogue.js';
import { evaluateQuizDistinctions, displayedQuizDistinctions, normalizeQuizDistinction } from './distinctions.js';
import { quizFailure } from './ambiences.js';

export function attachQuizDistinctions(db,transaction,audit,{shopCatalogue}){
  if(!db.prepare("SELECT 1 FROM quiz_migrations WHERE id='distinctions-v1'").get())transaction(()=>{
    db.exec(`CREATE TABLE quiz_distinction_earns(user_id TEXT NOT NULL,distinction_id TEXT NOT NULL,match_id TEXT NOT NULL,at INTEGER NOT NULL,data TEXT NOT NULL,PRIMARY KEY(user_id,distinction_id,match_id));
      CREATE INDEX quiz_distinction_collection ON quiz_distinction_earns(user_id,distinction_id,at DESC);
      CREATE INDEX quiz_distinction_match ON quiz_distinction_earns(match_id,user_id);
      CREATE TABLE quiz_distinction_settlements(match_id TEXT PRIMARY KEY,at INTEGER NOT NULL);
      CREATE TABLE quiz_distinction_grants(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,item_id TEXT NOT NULL,state TEXT NOT NULL,data TEXT NOT NULL,UNIQUE(user_id,item_id));
      CREATE INDEX quiz_distinction_grants_pending ON quiz_distinction_grants(state);`);
    db.prepare('INSERT INTO quiz_migrations VALUES(?,?)').run('distinctions-v1',Date.now());
  });
  const catalogue=()=>JSON.parse(db.prepare("SELECT value FROM quiz_meta WHERE key='distinctions-v1'").get()?.value??JSON.stringify({revision:0,displayLimit:3,items:quizDistinctionSeeds}));
  const publicProfile=id=>JSON.parse(db.prepare('SELECT data FROM quiz_public_profiles WHERE user_id=?').get(id)?.data??'{}');
  const preferences=id=>({teasing:publicProfile(id).distinctionPreferences?.teasing!==false,neutralText:publicProfile(id).distinctionPreferences?.neutralText===true,featured:publicProfile(id).distinctionPreferences?.featured??[]});
  function project(item,neutral=false){const {conditions,ranking,...rest}=item;return neutral&&item.tone==='teasing'?{...rest,name:item.neutralName,humor:'',translations:{en:{...item.translations?.en,name:item.translations?.en?.neutralName||item.neutralName,humor:''}}}:rest;}
  function settle(room){
    if(room.status!=='finished'||!room.matchId)return;
    if(!db.prepare('INSERT OR IGNORE INTO quiz_distinction_settlements VALUES(?,?)').run(room.matchId,room.finishedAt).changes)return;
    const config=catalogue(),prefs=Object.fromEntries(room.players.map(p=>[p.id,preferences(p.id)]));
    const awards=evaluateQuizDistinctions(room,config.items,prefs);room.distinctions={};
    for(const [id,items]of Object.entries(awards)){
      room.distinctions[id]=displayedQuizDistinctions(items,config.displayLimit).map(item=>project(item,prefs[id].neutralText));
      for(const item of items){
        db.prepare('INSERT OR IGNORE INTO quiz_distinction_earns VALUES(?,?,?,?,?)').run(id,item.id,room.matchId,room.finishedAt,JSON.stringify(project(item)));
        if(!item.reward)continue;
        const count=db.prepare('SELECT count(*) n FROM quiz_distinction_earns WHERE user_id=? AND distinction_id=?').get(id,item.id).n;
        const cosmetic=shopCatalogue().items.find(row=>row.id===item.reward.itemId);
        if(count<item.reward.threshold||!cosmetic)continue;
        const grant={id:`distinction:${id}:${cosmetic.id}`,userId:id,item:structuredClone(cosmetic),distinctionId:item.id,matchId:room.matchId,at:room.finishedAt};
        db.prepare("INSERT OR IGNORE INTO quiz_distinction_grants VALUES(?,?,?,'pending',?)").run(grant.id,id,cosmetic.id,JSON.stringify(grant));
      }
    }
  }
  function collection(id,viewer){
    const clause=id===viewer?'':' AND (m.visibility=\'public\' OR EXISTS(SELECT 1 FROM quiz_match_members member WHERE member.match_id=m.id AND member.user_id=?))';
    const args=id===viewer?[id]:[id,viewer];
    const rows=db.prepare(`SELECT e.distinction_id id,count(*) count,min(e.at) firstAt,max(e.at) lastAt FROM quiz_distinction_earns e JOIN quiz_matches m ON m.id=e.match_id WHERE e.user_id=?${clause} GROUP BY e.distinction_id`).all(...args);
    const counts=new Map(rows.map(row=>[row.id,{...row}])),prefs=preferences(id);
    // Associated reports are restricted to participants, including public rooms.
    const latest=db.prepare(`SELECT id,matchId,at FROM (SELECT e.distinction_id id,e.match_id matchId,e.at,row_number() OVER(PARTITION BY e.distinction_id ORDER BY e.at DESC,e.match_id) position FROM quiz_distinction_earns e JOIN quiz_matches m ON m.id=e.match_id WHERE e.user_id=?${clause}) WHERE position=1`).all(...args);
    const permitted=new Set(db.prepare('SELECT match_id id FROM quiz_match_members WHERE user_id=? AND match_id IN (SELECT match_id FROM quiz_distinction_earns WHERE user_id=?)').all(viewer,id).map(r=>r.id));
    const items=catalogue().items.filter(item=>!item.archived||counts.has(item.id)).map(item=>{
      const count=counts.get(item.id),secret=item.secret&&!count;
      const row=project(item,prefs.neutralText);
      if(secret){delete row.minQuestions;delete row.minPlayers;delete row.group;delete row.requiresPowers;row.description='Distinction secrète';row.humor='';row.reward=null;row.translations={...row.translations,en:{...row.translations?.en,description:'Secret distinction',humor:''}};}
      const associated=latest.find(r=>r.id===item.id);
      return {...row,count:count?.count??0,firstAt:count?.firstAt??null,lastAt:count?.lastAt??null,matchId:associated&&permitted.has(associated.matchId)?associated.matchId:null,
        condition:secret?null:{conditions:item.conditions,ranking:item.ranking,minQuestions:item.minQuestions,minPlayers:item.minPlayers,ties:item.ties},
        featured:prefs.featured.includes(item.id),progress:item.reward&&!secret?{value:count?.count??0,target:item.reward.threshold}:null};
    });
    return {items,metrics:quizDistinctionMetrics,preferences:id===viewer?prefs:null,scope:id===viewer?'own':'accessible-matches'};
  }
  return {
    settle,collection,catalogue,preferences,
    savePreferences(user,input){
      if(!user||user.guest||user.active===false)quizFailure('Compte joueur actif requis.',403);
      if(!input||Object.keys(input).some(k=>!['teasing','neutralText','featured'].includes(k)))quizFailure('Préférences invalides.');
      const next={...preferences(user.id),...input};
      if(typeof next.teasing!=='boolean'||typeof next.neutralText!=='boolean'||!Array.isArray(next.featured)||next.featured.length>3||new Set(next.featured).size!==next.featured.length||next.featured.some(id=>typeof id!=='string'||!db.prepare('SELECT 1 FROM quiz_distinction_earns WHERE user_id=? AND distinction_id=?').get(user.id,id)))quizFailure('Choisis au maximum trois distinctions obtenues.');
      transaction(()=>{const profile=publicProfile(user.id);profile.distinctionPreferences=next;db.prepare('INSERT INTO quiz_public_profiles VALUES(?,?) ON CONFLICT(user_id) DO UPDATE SET data=excluded.data').run(user.id,JSON.stringify(profile));audit(user.id,'distinctions.preferences',user.id);});return next;
    },
    saveCatalogue(input,actor,mediaExists){return transaction(()=>{
      const old=catalogue();if(!input||input.revision!==old.revision)quizFailure('Le catalogue a changé. Recharge les distinctions.',409);
      if(!Array.isArray(input.items)||input.items.length>200||!Number.isSafeInteger(input.displayLimit)||input.displayLimit<1||input.displayLimit>3)quizFailure('Catalogue invalide.');
      const items=input.items.map(item=>normalizeQuizDistinction(item,{mediaExists,itemExists:id=>shopCatalogue().items.some(row=>row.id===id&&(!row.mediaId||mediaExists(row.mediaId)))}));
      if(new Set(items.map(item=>item.id)).size!==items.length||old.items.some(item=>!items.some(row=>row.id===item.id)))quizFailure('Identifiants dupliqués ou supprimés : archive une distinction existante.');
      const saved={revision:old.revision+1,displayLimit:input.displayLimit,items};db.prepare("INSERT INTO quiz_meta VALUES('distinctions-v1',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").run(JSON.stringify(saved));audit(actor,'distinctions.catalogue','catalogue',{revision:saved.revision});return saved;
    });},
    pendingGrants:()=>db.prepare("SELECT data FROM quiz_distinction_grants WHERE state='pending' LIMIT 32").all().map(row=>JSON.parse(row.data)),
    delivered:id=>db.prepare("UPDATE quiz_distinction_grants SET state='delivered' WHERE id=?").run(id),
    deleteUser:id=>{db.prepare('DELETE FROM quiz_distinction_earns WHERE user_id=?').run(id);db.prepare('DELETE FROM quiz_distinction_grants WHERE user_id=?').run(id);},
  };
}
