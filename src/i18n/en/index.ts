/**
 * Dicionário português → inglês. Este arquivo (e tudo que ele junta) só é baixado por quem
 * escolhe inglês. Cada arquivo desta pasta exporta um objeto { 'Texto em português': 'English' }.
 */
const modules = import.meta.glob<{ default: Record<string, string> }>('./*.ts', { eager: true });

const dict: Record<string, string> = {};
for (const [path, mod] of Object.entries(modules)) {
  if (path.endsWith('/index.ts')) continue;
  Object.assign(dict, mod.default);
}

export default dict;
