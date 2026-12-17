const permissions = {
  creator: ["content:read", "content:write", "content:publish", "media:write"],
  moderator: ["content:read", "reports:manage", "rooms:observe", "rooms:close"],
  analyst: ["content:read", "statistics:manage"],
  distinctions: ["content:read", "media:write", "distinctions:manage"],
  administrator: ["*"]
};
export function quizPermissions(actor, roles = []) {
  if (!actor || actor.guest || actor.active === false) return [];
  return actor.admin ? ["*"] : [...new Set(roles.flatMap(role => Object.hasOwn(permissions, role) ? permissions[role] : []))];
}
export function quizCan(actor, roles, capability) {
  const allowed = quizPermissions(actor, roles);
  return allowed.includes("*") || allowed.includes(capability);
}
export const quizRoleIds = Object.keys(permissions);

export const quizAccountTerm = value => String(value ?? "").trim().normalize("NFKD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");
export function searchQuizAccounts(users, query) {
  const term = quizAccountTerm(query);
  if (term.length < 2 || term.length > 80) return [];
  return users.filter(user => !user.guest && user.active !== false && [user.id, user.pseudo].some(value => quizAccountTerm(value).includes(term)))
    .sort((a, b) => Number([b.id, b.pseudo].some(value => quizAccountTerm(value) === term)) - Number([a.id, a.pseudo].some(value => quizAccountTerm(value) === term)) || String(a.pseudo).localeCompare(String(b.pseudo), "fr"))
    .slice(0, 12).map(({ id, pseudo, admin }) => ({ id, pseudo, administrator: Boolean(admin) }));
}
