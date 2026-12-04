const permissions = {
  creator: ["content:read", "content:write", "content:publish", "media:write"],
  moderator: ["content:read", "reports:manage", "rooms:observe", "rooms:close"],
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
