/** Initiales d'un nom : deux lettres au plus, sans les signes (« Karray & Fils » donne « KF »). */
export const initialsOf = (name?: string | null) =>
  (name || '').split(/\s+/).filter(w => /^[\p{L}\p{N}]/u.test(w)).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';

const COMPANY = /&|^(soci[ée]t[ée]|sté|ste|ets|entreprise|sarl|suarl|peinture|fer forgé|staff|menuiserie|plomberie|carrelage|électricité|bâtiment)(?=[\s.])/i;

/** Prénom d'une personne ; une société garde son nom entier (« Société Trabelsi Menuiserie »). */
export const shortNameOf = (name?: string | null) => {
  const full = (name || '').trim();
  return COMPANY.test(full) ? full : full.split(/\s+/)[0];
};
