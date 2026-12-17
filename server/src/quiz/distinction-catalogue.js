// Declarative definitions only. The evaluator accepts the metrics/operators below.
export const quizDistinctionMetrics = {
  questions:'Questions rencontrées', players:'Participants', correct:'Réponses correctes', incorrect:'Réponses incorrectes', absent:'Sans réponse', successRate:'Taux de réussite',
  meanCorrectMs:'Temps moyen correct', meanMs:'Temps moyen', bestStreak:'Meilleure série', alwaysFirst:'Premier après chaque correction', comeback:'Places remontées',
  sniper:'Réponses correctes sous deux secondes', complete:'Participation complète', diverse:'Catégories réussies à 80 % (au moins 3 questions)', fastestWrong:'Mauvaise réponse la plus rapide',
  wrongStreak:'Série de mauvaises réponses', lastSecondCorrect:'Bonnes réponses dans la dernière seconde', fall:'Places perdues', spoiled:'Bonnes réponses devenues mauvaises',
  last:'Dernière place', emptyCategories:'Catégories sans bonne réponse (au moins 3 questions)', halfFirst:'Premier à mi-partie', score:'Score final', lastSecondWrong:'Erreurs dans la dernière seconde', changes:'Changements de réponse',
  attacks:'Attaques effectuées', received:'Attaques reçues', blocked:'Attaques bloquées', attackAvailable:'Pouvoir offensif disponible', repeatedTarget:'Attaques vers une même personne', risks:'Pouvoirs de risque utilisés',
  ownLoss:'Pertes dues à ses propres pouvoirs', counters:'Contre-attaques efficaces', attackers:'Adversaires ayant attaqué', useless:'Pouvoirs sans effet mesurable', removed:'Points retirés aux adversaires', allAttacked:'Attaqué par tous', unused:'Cartes inutilisées', retaliation:'Attaques en représailles',
  winner:'Victoire', effectiveReceived:'Attaques non bloquées', finalWin:'Victoire gagnée à la dernière question', identical:'Score et bonnes réponses identiques', majorityLast:'Dernier après la majorité des corrections', booleanPerfect:'Vrai ou faux tous corrects (au moins 5)', lateLast:'Dernier en seconde moitié', powersUsed:'Pouvoirs utilisés'
};
export const quizDistinctionOperators = ['eq','gte','lte','gt','lt'];
const condition=(metric,op,value)=>({metric,op,value});
const atLeast=(metric,value)=>condition(metric,'gte',value);
const equal=(metric,value)=>condition(metric,'eq',value);
const seed=(id,name,category,metric,mode,conditions=[],extra={})=>({id,name,description:'',neutralName:name,humor:'',translations:{en:{}},mediaId:'',category,rarity:'common',tone:category==='questionable'?'teasing':'positive',enabled:true,archived:false,secret:false,priority:50,minQuestions:5,minPlayers:2,ties:'shared',group:metric,conditions,ranking:mode?{metric,mode}:null,reward:null,...extra});
const englishNames=["Walking Wikipedia", "Fiber optic", "On fire", "Absolute monarch", "Comeback", "Sniper", "Top of the class", "Slow and steady", "The machine", "All-rounder", "Internet Explorer", "Physically present", "Absolute confidence", "The wall", "Overheating CPU", "Pure talent", "Crypto investor", "I was so sure", "Lost but motivated", "Memory unavailable", "Such a good start", "Reverse champion", "Clean slate", "Deep thought", "Second thoughts", "Agent of chaos", "Official target", "Firewall", "Nobel Peace Prize", "Professional traitor", "High roller", "Bad investment", "Return to sender", "Trouble magnet", "Weekend magician", "Ranking destroyer", "Collective targeting", "Collector", "Grudge keeper", "The legend", "Untouchable", "Survivor", "Hollywood ending", "Identical twins", "Cool under pressure", "Buried alive", "The chosen one", "Return of the king", "Without a safety net"];
const englishMetrics={"questions": "Questions encountered", "players": "Participants", "correct": "Correct answers", "incorrect": "Incorrect answers", "absent": "No answer", "successRate": "Success rate", "meanCorrectMs": "Average correct response time", "meanMs": "Average response time", "bestStreak": "Best streak", "alwaysFirst": "First after every correction", "comeback": "Positions recovered", "sniper": "Correct answers under two seconds", "complete": "Complete participation", "diverse": "Categories with 80% accuracy (at least 3 questions)", "fastestWrong": "Fastest incorrect answer", "wrongStreak": "Incorrect answer streak", "lastSecondCorrect": "Correct answers in the last second", "fall": "Positions lost", "spoiled": "Correct answers changed to incorrect", "last": "Last place", "emptyCategories": "Categories without a correct answer (at least 3 questions)", "halfFirst": "First at halfway", "score": "Final score", "lastSecondWrong": "Incorrect answers in the last second", "changes": "Answer changes", "attacks": "Attacks made", "received": "Attacks received", "blocked": "Attacks blocked", "attackAvailable": "Offensive power available", "repeatedTarget": "Attacks against the same person", "risks": "Risk powers used", "ownLoss": "Losses from own powers", "counters": "Effective counterattacks", "attackers": "Different attackers", "useless": "Powers without a measurable effect", "removed": "Points removed from opponents", "allAttacked": "Attacked by everyone", "unused": "Unused cards", "retaliation": "Retaliatory attacks", "winner": "Victory", "effectiveReceived": "Unblocked attacks", "finalWin": "Win gained on the last question", "identical": "Identical score and correct answers", "majorityLast": "Last after most corrections", "booleanPerfect": "All true-or-false answers correct (at least 5)", "lateLast": "Last in the second half", "powersUsed": "Powers used"};
export const quizDistinctionSeeds = [
  seed('walking-wiki','Wikipédia ambulant','performance','successRate','max',[atLeast('successRate',.6)]),
  seed('fiber','Fibre optique','performance','meanCorrectMs','min',[atLeast('correct',3)]),
  seed('on-fire','En feu','performance','bestStreak','max',[atLeast('bestStreak',3)]),
  seed('monarch','Monarque absolu','performance','alwaysFirst',null,[equal('alwaysFirst',1),equal('winner',1)],{rarity:'epic',priority:80}),
  seed('comeback','Remontada','performance','comeback','max',[atLeast('comeback',2)]),
  seed('sniper','Sniper','performance','sniper','max',[atLeast('sniper',3)]),
  seed('perfect','Premier de classe','performance','successRate',null,[equal('successRate',1),equal('complete',1)],{priority:70}),
  seed('steady','Doucement mais sûrement','performance','meanCorrectMs','max',[atLeast('successRate',.8),atLeast('meanCorrectMs',10000)]),
  seed('machine','La machine','performance','correct','max',[atLeast('correct',5)]),
  seed('versatile','Polyvalent','performance','diverse',null,[atLeast('diverse',3)],{rarity:'rare'}),
  seed('internet-explorer','Internet Explorer','questionable','meanMs','max',[equal('complete',1),atLeast('meanMs',5000)],{neutralName:'À son rythme'}),
  seed('physically-present','Présent physiquement','questionable','absent','max',[atLeast('absent',3)],{neutralName:'Observateur attentif'}),
  seed('absolute-confidence','Confiance absolue','questionable','fastestWrong','min',[condition('fastestWrong','lt',2000)],{neutralName:'Décision éclair'}),
  seed('wall','Le mur','questionable','wrongStreak','max',[atLeast('wrongStreak',3)],{neutralName:'Persévérant'}),
  seed('overheating','Processeur en surchauffe','questionable','meanMs',null,[condition('successRate','lte',.2),atLeast('meanMs',10000)],{neutralName:'Défi de réflexion'}),
  seed('talent','Au talent','questionable','lastSecondCorrect','max',[atLeast('lastSecondCorrect',2)],{neutralName:'Juste à temps'}),
  seed('crypto','Investisseur en crypto','questionable','fall','max',[atLeast('fall',2)],{neutralName:'Parcours mouvementé'}),
  seed('was-sure','J’étais pourtant sûr','questionable','spoiled','max',[atLeast('spoiled',2)],{neutralName:'Seconde intuition'}),
  seed('motivated','Perdu mais motivé','questionable','last',null,[equal('last',1),equal('complete',1)],{neutralName:'Jusqu’au bout',priority:60}),
  seed('memory-unavailable','Mémoire vive indisponible','questionable','emptyCategories',null,[atLeast('emptyCategories',1)],{neutralName:'Catégorie à découvrir'}),
  seed('good-start','Ça partait bien','questionable','last',null,[equal('halfFirst',1),equal('last',1)],{neutralName:'Départ en tête',rarity:'rare',priority:70}),
  seed('reverse-champion','Champion à l’envers','questionable','last',null,[equal('last',1)],{neutralName:'Dernier acte',priority:40}),
  seed('cleaner','Technicien de surface','questionable','score',null,[equal('score',0),equal('complete',1)],{neutralName:'Compteur intact'}),
  seed('intense-thinking','Réflexion intense','questionable','lastSecondWrong',null,[atLeast('lastSecondWrong',1)],{neutralName:'Dernière tentative'}),
  seed('doubt','Le doute m’habite','questionable','changes','max',[atLeast('changes',3)],{neutralName:'Explorateur des réponses'}),
  seed('chaos','Agent du chaos','powers','attacks','max',[atLeast('attacks',3)]),
  seed('official-target','Victime officielle','powers','received','max',[atLeast('received',3)],{tone:'teasing',neutralName:'Au centre de l’action'}),
  seed('firewall','Pare feu','powers','blocked','max',[atLeast('blocked',2)]),
  seed('peace','Prix Nobel de la paix','powers','attacks',null,[equal('attacks',0),equal('attackAvailable',1)]),
  seed('traitor','Traître professionnel','powers','repeatedTarget',null,[atLeast('repeatedTarget',3)],{tone:'teasing',neutralName:'Cible favorite'}),
  seed('gambler','Joueur compulsif','powers','risks','max',[atLeast('risks',3)],{tone:'teasing',neutralName:'Le goût du risque'}),
  seed('bad-investment','Mauvais investissement','powers','ownLoss','max',[atLeast('ownLoss',1)],{tone:'teasing',neutralName:'Pari coûteux'}),
  seed('return-sender','Retour à l’envoyeur','powers','counters','max',[atLeast('counters',2)]),
  seed('magnet','Aimant à problèmes','powers','attackers','max',[atLeast('attackers',2)],{tone:'teasing',neutralName:'Point de rencontre'}),
  seed('sunday-magician','Magicien du dimanche','powers','useless','max',[atLeast('useless',3)],{tone:'teasing',neutralName:'Expérimentateur'}),
  seed('destroyer','Destructeur de classement','powers','removed','max',[atLeast('removed',1)]),
  seed('collective-target','Acharnement collectif','powers','allAttacked',null,[equal('allAttacked',1)],{minPlayers:3}),
  seed('collector','Collectionneur','powers','unused','max',[atLeast('unused',2)]),
  seed('revenge','Rancunier','powers','retaliation',null,[atLeast('retaliation',2)],{tone:'teasing',neutralName:'Riposte préparée'}),
  seed('legend','La légende','rare','successRate',null,[equal('successRate',1),equal('complete',1)],{minQuestions:20,rarity:'legendary',priority:100}),
  seed('untouchable','Intouchable','rare','effectiveReceived',null,[equal('winner',1),atLeast('received',3),equal('effectiveReceived',0)],{requiresPowers:true,rarity:'epic'}),
  seed('survivor','Survivant','rare','received','max',[equal('winner',1),atLeast('received',3)],{requiresPowers:true,rarity:'epic'}),
  seed('hollywood','Scénario hollywoodien','rare','finalWin',null,[equal('finalWin',1)],{rarity:'rare'}),
  seed('identical','Copie conforme','rare','identical',null,[equal('identical',1)],{rarity:'rare'}),
  seed('cool','Sang froid','rare','lastSecondCorrect',null,[atLeast('lastSecondCorrect',3)],{rarity:'epic',priority:70}),
  seed('buried','Enterré vivant','rare','majorityLast',null,[equal('winner',1),equal('majorityLast',1)],{rarity:'legendary',priority:90}),
  seed('chosen','L’élu','rare','booleanPerfect',null,[equal('booleanPerfect',1)],{rarity:'rare'}),
  seed('king-return','Retour du roi','rare','lateLast',null,[equal('winner',1),equal('lateLast',1)],{rarity:'epic'}),
  seed('no-net','Sans filet','rare','powersUsed',null,[equal('winner',1),equal('powersUsed',0)],{requiresPowers:true,rarity:'epic'})
].map((row,index)=>({...row,requiresPowers:row.category==='powers'||row.requiresPowers===true,order:index,translations:{en:{name:englishNames[index],neutralName:englishNames[index],description:row.conditions.map(c=>`${englishMetrics[c.metric]} ${ {eq:'=',gte:'≥',lte:'≤',gt:'>',lt:'<'}[c.op]} ${c.value}`).join(' · '),humor:englishNames[index]}},description:row.conditions.map(c=>`${quizDistinctionMetrics[c.metric]} ${ {eq:'=',gte:'≥',lte:'≤',gt:'>',lt:'<'}[c.op]} ${c.value}`).join(' · '),humor:row.name}));
