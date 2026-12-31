import NAMES from './attack-names.json';

const names = new Map(Object.entries(NAMES));

/** What an attack is called on the Traditional Chinese server. Logs have it in English. What is not known stays as it is. */
export const attackName = (name: string): string => names.get(name.trim().toLowerCase()) ?? name;
