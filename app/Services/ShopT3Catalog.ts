/**
 * MIX AWARDS T3 · Catálogo de cosméticos (FONTE DE VERDADE DE PREÇOS)
 *
 * O preço cobrado SEMPRE vem daqui (nunca do cliente). Nenhum item altera
 * pontos, rating, XP, estatísticas ou resultado de partida.
 * Pacotes de figurinha continuam nos endpoints antigos (/shop/comprar).
 */

export type ShopKind =
  | "frame" | "banner" | "name" | "title" | "slot" | "entry"
  | "pick" | "vs" | "emote" | "sound" | "social" | "gift" | "concept";

export type ShopRarity = "normal" | "epic" | "legendary" | "mythic" | "god";

export interface ShopItem {
  id: string;
  tab: "perfil" | "pick" | "social";
  name: string;
  group: string;
  rarity: ShopRarity;
  price: number;
  art: string;
  kind: ShopKind;
  desc: string;
  effect?: string;
  frame?: string;
  /** Só por conquista / conceito: nunca vendido */
  locked?: boolean;
  requires?: string;
  tag?: string;
}

/** Slots equipáveis (um item por slot). Emotes são uma coleção: não ocupam slot. */
export const EQUIP_SLOTS: ShopKind[] = ["frame", "banner", "name", "title", "entry", "pick", "vs", "sound"];
/** Itens que não vão para o inventário (efeito único) */
export const CONSUMABLE_KINDS: ShopKind[] = ["social", "gift", "concept"];

export const SHOP_ITEMS: ShopItem[] = [
  { id: "frame-neon", tab: "perfil", name: "Moldura — Eclipse Neon", group: "Moldura de avatar", rarity: "epic", price: 590, art: "item-art/avatar-neon.webp", frame: "neon", kind: "frame", desc: "Arco neon roxo pulsante no avatar do ranking, pick e comentários.", tag: "MAIS DESEJADO" },
  { id: "frame-prisma", tab: "perfil", name: "Moldura — Prisma Holo", group: "Moldura de avatar", rarity: "god", price: 890, art: "item-art/avatar-prisma.webp", frame: "prisma", kind: "frame", desc: "Contorno dourado com reflexo holográfico de raridade máxima.", tag: "PREMIUM" },
  { id: "frame-inferno", tab: "perfil", name: "Moldura — Inferno", group: "Moldura de avatar", rarity: "legendary", price: 750, art: "item-art/avatar-inferno.webp", frame: "inferno", kind: "frame", desc: "Chamas estilizadas e calor visual ao redor do avatar." },
  { id: "frame-circuit", tab: "perfil", name: "Moldura — Circuito", group: "Moldura de avatar", rarity: "mythic", price: 680, art: "item-art/avatar-circuit.webp", frame: "circuito", kind: "frame", desc: "Trilhas de circuito iluminadas em ciano e violeta." },
  { id: "banner-mirage", tab: "perfil", name: "Banner — Mirage Sunset", group: "Banner do perfil", rarity: "legendary", price: 280, art: "item-art/mirage-sunset.webp", kind: "banner", desc: "Ambiente árido ao entardecer com tratamento cinematográfico." },
  { id: "banner-nuke", tab: "perfil", name: "Banner — Nuke Blueprint", group: "Banner do perfil", rarity: "epic", price: 240, art: "item-art/nuke-blueprint.webp", kind: "banner", desc: "Arquitetura industrial em linhas técnicas e luz ciano." },
  { id: "banner-hud", tab: "perfil", name: "Banner — Tactical HUD", group: "Banner do perfil", rarity: "normal", price: 140, art: "item-art/nameplate-holo.webp", kind: "banner", desc: "Grade tática com retículas e linhas de transmissão." },
  { id: "name-cyan", tab: "perfil", name: "Nick — CT Cyan", group: "Cor do nome", rarity: "normal", price: 40, art: "item-art/avatar-circuit.webp", kind: "name", effect: "cyan", desc: "Cor de nick inspirada no lado CT." },
  { id: "name-orange", tab: "perfil", name: "Nick — TR Orange", group: "Cor do nome", rarity: "normal", price: 40, art: "item-art/avatar-inferno.webp", kind: "name", effect: "orange", desc: "Cor de nick inspirada no lado TR." },
  { id: "name-holo", tab: "perfil", name: "Nick — Holo Gradient", group: "Cor do nome", rarity: "epic", price: 280, art: "item-art/nameplate-holo.webp", kind: "name", effect: "gradient", desc: "Gradiente roxo-ciano com destaque no ranking e no Pick Mix." },
  { id: "name-animated", tab: "perfil", name: "Nick — Pulsewave", group: "Cor do nome", rarity: "mythic", price: 560, art: "item-art/nameplate-holo.webp", kind: "name", effect: "animated", desc: "Gradiente animado com efeito discreto de varredura." },
  { id: "title-clutch", tab: "perfil", name: "Título — Rei do Clutch", group: "Título", rarity: "epic", price: 120, art: "item-art/nameplate-holo.webp", kind: "title", effect: "Rei do Clutch", desc: "Título exibido abaixo do nick nos cards e no perfil." },
  { id: "title-awp", tab: "perfil", name: "Título — Dono da AWP", group: "Título", rarity: "epic", price: 120, art: "item-art/pick-phantom.webp", kind: "title", effect: "Dono da AWP", desc: "Um título para quem vive de scope." },
  { id: "title-bait", tab: "perfil", name: "Título — Baiter Oficial", group: "Título", rarity: "normal", price: 80, art: "item-art/emotes-gg.webp", kind: "title", effect: "Baiter Oficial", desc: "Zoação leve e autoatribuída no seu perfil." },
  { id: "title-ace", tab: "perfil", name: "Título — O Implacável", group: "Título exclusivo", rarity: "god", price: 0, art: "item-art/avatar-prisma.webp", kind: "title", effect: "O Implacável", locked: true, desc: "Exclusivo de conquista: não pode ser comprado." },
  { id: "showcase-4", tab: "perfil", name: "4º Slot da Vitrine", group: "Vitrine de medalhas", rarity: "epic", price: 540, art: "item-art/nameplate-holo.webp", kind: "slot", effect: "4 slots", desc: "Amplie sua vitrine de 3 para 4 medalhas." },
  { id: "showcase-5", tab: "perfil", name: "5º Slot da Vitrine", group: "Vitrine de medalhas", rarity: "legendary", price: 700, art: "item-art/nameplate-holo.webp", kind: "slot", requires: "showcase-4", effect: "5 slots", desc: "Amplie sua vitrine de 4 para 5 medalhas. Exige o 4º slot." },
  { id: "entrance-scan", tab: "perfil", name: "Entrada — Scanner", group: "Entrada no lobby", rarity: "epic", price: 420, art: "item-art/versus-ct-tr.webp", kind: "entry", effect: "scan", desc: "Sua carta chega à seleção com varredura e linhas de HUD." },
  { id: "entrance-glory", tab: "perfil", name: "Entrada — Glória", group: "Entrada no lobby", rarity: "legendary", price: 640, art: "item-art/pick-phantom.webp", kind: "entry", effect: "glory", desc: "Explosão de luz no card quando você entra no lobby." },
  { id: "pick-phantom", tab: "pick", name: "Pick Card — Fantasma", group: "Card de pick", rarity: "legendary", price: 750, art: "item-art/pick-phantom.webp", kind: "pick", desc: "Card exclusivo ao ser escolhido por um capitão.", tag: "PREMIUM" },
  { id: "pick-champion", tab: "pick", name: "Pick Card — Champion", group: "Card de pick", rarity: "god", price: 990, art: "item-art/avatar-prisma.webp", kind: "pick", desc: "Animação holográfica dourada de escolha, sem bônus de jogo." },
  { id: "vs-dual", tab: "pick", name: "VS — CT × TR", group: "Tela de confronto", rarity: "epic", price: 360, art: "item-art/versus-ct-tr.webp", kind: "vs", desc: "Visuais opostos em azul e laranja para os capitães." },
  { id: "vs-reactor", tab: "pick", name: "VS — Reactor", group: "Tela de confronto", rarity: "mythic", price: 580, art: "item-art/nuke-blueprint.webp", kind: "vs", desc: "Introdução de confronto em grade técnica de reator." },
  { id: "emote-gg", tab: "pick", name: "Emote — GG", group: "Reações do draft", rarity: "normal", price: 25, art: "emotes/gg.svg", kind: "emote", effect: "gg", desc: "Reação rápida GG no lobby." },
  { id: "emote-ez", tab: "pick", name: "Emote — EZ", group: "Reações do draft", rarity: "normal", price: 25, art: "emotes/ez.svg", kind: "emote", effect: "ez", desc: "Reação EZ para as brincadeiras do draft." },
  { id: "emote-chicken", tab: "pick", name: "Emote — Galinha", group: "Reações do draft", rarity: "normal", price: 30, art: "emotes/chicken.svg", kind: "emote", effect: "chicken", desc: "Reação de galinha para momentos de zoeira." },
  { id: "emote-bait", tab: "pick", name: "Emote — BAIT", group: "Reações do draft", rarity: "normal", price: 30, art: "emotes/bait.svg", kind: "emote", effect: "bait", desc: "Uma provocação inofensiva em formato de sticker." },
  { id: "mvp-sting", tab: "pick", name: "MVP — Victory Sting", group: "Som de MVP", rarity: "epic", price: 220, art: "item-art/nameplate-holo.webp", kind: "sound", effect: "mvp", desc: "Vinheta original e curta de vitória, ativável pelo jogador." },
  { id: "social-bolao", tab: "social", name: "Bolão do Mix — Conceito", group: "Interação social", rarity: "mythic", price: 0, art: "item-art/versus-ct-tr.webp", kind: "concept", locked: true, desc: "Conceito visual: não aceita apostas nem movimenta Gold." },
  { id: "social-mural", tab: "social", name: "Recado em Destaque — 24h", group: "Mural", rarity: "epic", price: 80, art: "item-art/nameplate-holo.webp", kind: "social", effect: "mural", desc: "Recado em destaque no mural do perfil por 24 horas." },
  { id: "social-gift", tab: "social", name: "Presentear um Amigo", group: "Presentear", rarity: "legendary", price: 20, art: "item-art/gift-crate.webp", kind: "gift", desc: "Escolha um cosmético e um amigo; o preço é o do item escolhido." },
  { id: "social-prank", tab: "social", name: "Placa de Zoeira — 24h", group: "Social e zoeira", rarity: "epic", price: 90, art: "item-art/emotes-gg.webp", kind: "social", effect: "prank", desc: "Só aparece depois que o amigo aceitar; remoção sempre gratuita." },
  { id: "social-shout", tab: "social", name: "Shoutout — 1 hora", group: "Kill feed", rarity: "legendary", price: 95, art: "item-art/shoutout.webp", kind: "social", effect: "shout", desc: "Sua mensagem no kill feed da página inicial por 1 hora." },
];

/** Duração dos itens sociais (ms) */
export const SOCIAL_DURATION_MS: Record<string, number> = {
  mural: 24 * 3600_000,
  prank: 24 * 3600_000,
  shout: 3600_000,
};
export const SOCIAL_MAX_CHARS = 80;

// ── Ofertas da semana: rotação determinada NO SERVIDOR ────────────────────
const ROTATIONS: Record<string, number>[] = [
  { "frame-inferno": 690, "name-holo": 235, "pick-phantom": 650, "social-shout": 75 },
  { "frame-prisma": 790, "name-animated": 480, "vs-reactor": 490, "social-mural": 65 },
  { "frame-circuit": 540, "banner-mirage": 225, "pick-champion": 860, "entrance-glory": 520 },
];
const ROTATION_START = Date.UTC(2026, 10, 23, 3); // segunda 23/11/2026 00:00 (BRT)
const WEEK_MS = 7 * 86400_000;

export function currentWeek(now = Date.now()) {
  const idx = Math.floor((now - ROTATION_START) / WEEK_MS);
  const rotation = ROTATIONS[((idx % ROTATIONS.length) + ROTATIONS.length) % ROTATIONS.length];
  const endsAt = new Date(ROTATION_START + (idx + 1) * WEEK_MS).toISOString();
  return { offers: rotation, endsAt };
}

export function findItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.id === id);
}

/** Preço efetivo agora (com oferta da semana, se houver) */
export function effectivePrice(item: ShopItem, now = Date.now()): number {
  const { offers } = currentWeek(now);
  return offers[item.id] !== undefined ? offers[item.id] : item.price;
}

/** Itens que podem ser dados de presente (cosméticos de inventário) */
export function isGiftable(item: ShopItem) {
  return !item.locked && !CONSUMABLE_KINDS.includes(item.kind);
}
