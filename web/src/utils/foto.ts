import { TAMANHO_MAX_FOTO, TIPOS_FOTO } from "../dominio/regras";

/**
 * Valida (tipo e tamanho — requisito não funcional) e reduz a foto no próprio aparelho
 * antes de enviar, economizando dados móveis. Devolve um data URL em WEBP.
 */
export async function lerFoto(arquivo: File, larguraMax = 1000): Promise<{ url: string } | { erro: string }> {
  if (!TIPOS_FOTO.includes(arquivo.type)) return { erro: "Use uma imagem JPG, PNG ou WEBP." };
  if (arquivo.size > TAMANHO_MAX_FOTO) return { erro: "A foto precisa ter no máximo 5 MB." };
  try {
    const bitmap = await createImageBitmap(arquivo);
    const escala = Math.min(1, larguraMax / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { url: canvas.toDataURL("image/webp", 0.82) };
  } catch {
    return { erro: "Não foi possível ler essa imagem." };
  }
}
