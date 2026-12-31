/**
 * Arama karşılaştırması için metni sadeleştirir: küçük harf + İ, I, ı, i hepsi "i".
 * Düz toLowerCase() "İ"yi iki karaktere çevirdiği için "işler" araması "İşler"i bulamıyordu.
 */
export function toSearchText(text: string): string {
  return text.replace(/[İIı]/g, 'i').toLowerCase();
}
