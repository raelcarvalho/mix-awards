// app/Controllers/Http/ShopT3Controller.ts
// Shop T3 — cosméticos e itens sociais. Gold debitado e item concedido na MESMA transação,
// com trava da linha do jogador e chave de idempotência. Preço vem do catálogo do servidor.
// Nada aqui altera pontos, rating, XP, estatísticas ou partidas.
import { HttpContextContract } from "@ioc:Adonis/Core/HttpContext";
import Database, { TransactionClientContract } from "@ioc:Adonis/Lucid/Database";
import { DateTime } from "luxon";
import CustomResponse from "App/Utils/CustomResponse";
import Jogadores from "App/Models/Jogadores";
import {
  CONSUMABLE_KINDS,
  EQUIP_SLOTS,
  SHOP_ITEMS,
  SOCIAL_DURATION_MS,
  SOCIAL_MAX_CHARS,
  ShopItem,
  ShopKind,
  currentWeek,
  effectivePrice,
  findItem,
  isGiftable,
} from "App/Services/ShopT3Catalog";

// ── Emotes do draft: efêmeros, guardados em memória (duram 3s na tela) ──────
type EmoteEvent = { id: number; jogadorId: number; emoteId: string; art: string; at: number };
const EMOTE_TTL_MS = 6000; // guarda um pouco mais que os 3s exibidos (latência do polling)
const EMOTE_COOLDOWN_MS = 2500; // anti-spam por jogador
let emoteSeq = 0;
let emoteEvents: EmoteEvent[] = [];
const lastEmoteAt = new Map<number, number>();
function pruneEmotes(now = Date.now()) {
  emoteEvents = emoteEvents.filter((e) => now - e.at < EMOTE_TTL_MS).slice(-100);
}

class ShopError extends Error {
  constructor(public status: number, message: string, public data: Record<string, unknown> = {}) {
    super(message);
  }
}

const FRAME_ASSET = (frame: string) => `/shop-t3/assets/frames/avatar-${frame}.svg`;

/** Limpa mensagem social: sem quebras/controle, espaços colapsados, limite de tamanho */
function sanitizeMessage(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, SOCIAL_MAX_CHARS);
}

function nowSQL() {
  return DateTime.now().toSQL();
}

export default class ShopT3Controller {
  protected customResponse = new CustomResponse();

  private async jogadorDoUsuario(auth: HttpContextContract["auth"]) {
    const user = await auth.authenticate();
    const jogador = await Jogadores.query().where("usuario_adm_id", user.id).first();
    if (!jogador) throw new ShopError(403, "Vincule seu jogador para usar o Shop.");
    return { user, jogador };
  }

  private fail(response: HttpContextContract["response"], error: unknown, fallback: string) {
    if (error instanceof ShopError) {
      return this.customResponse.erro(response, error.message, error.data, error.status);
    }
    // erro inesperado: loga stack (exception) sem expor detalhes ao cliente
    return this.customResponse.exception(response, fallback, error, 500);
  }

  // ── GET /api/shop-t3/catalog (público) ─────────────────────────────────
  public async catalog({ response }: HttpContextContract) {
    const week = currentWeek();
    return this.customResponse.sucesso(response, "Catálogo do Shop T3.", {
      items: SHOP_ITEMS.map((i) => ({ ...i, effectivePrice: effectivePrice(i) })),
      offers: week.offers,
      offersEndAt: week.endsAt,
    });
  }

  // ── GET /api/shop-t3/me ────────────────────────────────────────────────
  public async me({ auth, response }: HttpContextContract) {
    try {
      const { jogador } = await this.jogadorDoUsuario(auth);
      const [owned, equipped, pending, mine] = await Promise.all([
        Database.from("tb_jogadores_cosmeticos").where("jogador_id", jogador.id).select("codigo"),
        Database.from("tb_shop_equipamentos").where("jogador_id", jogador.id).select("slot", "item_id"),
        Database.from("tb_shop_social as s")
          .join("tb_jogadores as j", "j.id", "s.jogador_id")
          .where("s.alvo_jogador_id", jogador.id)
          .where("s.status", "pendente_consentimento")
          .select("s.id", "s.item_id", "s.tipo", "s.conteudo", "s.created_at", "j.nome as autor"),
        Database.from("tb_shop_social")
          .where("jogador_id", jogador.id)
          .whereIn("status", ["ativo", "pendente_consentimento"])
          .orderBy("id", "desc")
          .limit(20),
      ]);
      const equippedBySlot: Record<string, string> = {};
      for (const e of equipped) equippedBySlot[e.slot] = e.item_id;
      return this.customResponse.sucesso(response, "Inventário do Shop T3.", {
        gold: Number(jogador.gold || 0),
        jogadorId: jogador.id,
        ownedItemIds: owned.map((o) => String(o.codigo)).filter((c) => !!findItem(c)),
        equippedBySlot,
        pendingConsents: pending,
        mySocial: mine,
      });
    } catch (error) {
      return this.fail(response, error, "Erro ao carregar inventário.");
    }
  }

  // ── POST /api/shop-t3/purchase ─────────────────────────────────────────
  // body: { itemId, idempotencyKey, recipientId?, giftItemId?, message?, targetId? }
  public async purchase({ auth, request, response }: HttpContextContract) {
    try {
      const { jogador } = await this.jogadorDoUsuario(auth);
      const itemId = String(request.input("itemId", "")).trim();
      const key = String(request.input("idempotencyKey", "")).trim().slice(0, 80);
      if (!key || key.length < 8) throw new ShopError(400, "Chave de idempotência inválida.");

      const item = findItem(itemId);
      if (!item) throw new ShopError(404, "Item não encontrado.");
      if (item.locked) throw new ShopError(403, "Este item não pode ser comprado (exclusivo de conquista).");

      const result = await Database.transaction(async (trx) => {
        // 🔒 trava a linha do jogador: compras simultâneas esperam a anterior terminar
        const row = await trx.from("tb_jogadores").where("id", jogador.id).forUpdate().first();
        if (!row) throw new ShopError(404, "Jogador não encontrado.");

        // Idempotência: mesmo request repetido devolve o recibo original, sem cobrar de novo
        const replay = await trx
          .from("tb_shop_compras")
          .where("jogador_id", jogador.id)
          .where("idempotency_key", key)
          .first();
        if (replay) return { replay: true, receipt: replay, newBalance: Number(row.gold || 0) };

        const gold = Number(row.gold || 0);
        let price = effectivePrice(item);
        let recipientId: number | null = null;
        let giftItem: ShopItem | undefined;
        let socialId: number | null = null;

        if (item.kind === "gift") {
          recipientId = Number(request.input("recipientId"));
          giftItem = findItem(String(request.input("giftItemId", "")));
          if (!Number.isInteger(recipientId) || recipientId <= 0) throw new ShopError(400, "Escolha um amigo para presentear.");
          if (recipientId === jogador.id) throw new ShopError(400, "Você não pode presentear a si mesmo.");
          if (!giftItem || !isGiftable(giftItem)) throw new ShopError(400, "Esse item não pode ser presenteado.");
          const recipient = await trx.from("tb_jogadores").where("id", recipientId).first();
          if (!recipient) throw new ShopError(404, "Amigo não encontrado.");
          const already = await trx.from("tb_jogadores_cosmeticos").where({ jogador_id: recipientId, codigo: giftItem.id }).first();
          if (already) throw new ShopError(409, `${recipient.nome} já possui esse item.`);
          if (giftItem.requires) {
            const req = await trx.from("tb_jogadores_cosmeticos").where({ jogador_id: recipientId, codigo: giftItem.requires }).first();
            if (!req) throw new ShopError(409, "O amigo precisa ter o 4º slot antes do 5º.");
          }
          price = Math.max(item.price, effectivePrice(giftItem));
        } else if (!CONSUMABLE_KINDS.includes(item.kind)) {
          const owned = await trx.from("tb_jogadores_cosmeticos").where({ jogador_id: jogador.id, codigo: item.id }).first();
          if (owned) throw new ShopError(409, "Você já possui esse item.");
          if (item.requires) {
            const req = await trx.from("tb_jogadores_cosmeticos").where({ jogador_id: jogador.id, codigo: item.requires }).first();
            if (!req) throw new ShopError(409, "Compre primeiro o 4º slot da vitrine.");
          }
        }

        if (gold < price) throw new ShopError(400, "Gold insuficiente.", { gold, price });

        // ── Efeito do item ───────────────────────────────────────────────
        if (item.kind === "gift" && giftItem && recipientId) {
          await trx.table("tb_jogadores_cosmeticos").insert({
            jogador_id: recipientId, codigo: giftItem.id, tipo: giftItem.kind, created_at: nowSQL(), updated_at: nowSQL(),
          });
        } else if (item.kind === "social") {
          socialId = await this.criarSocial(trx, jogador.id, item, request);
        } else {
          await trx.table("tb_jogadores_cosmeticos").insert({
            jogador_id: jogador.id, codigo: item.id, tipo: item.kind, created_at: nowSQL(), updated_at: nowSQL(),
          });
        }

        const newBalance = gold - price;
        await trx.from("tb_jogadores").where("id", jogador.id).update({ gold: newBalance });
        const [receipt] = await trx
          .table("tb_shop_compras")
          .insert({
            jogador_id: jogador.id,
            item_id: item.id,
            tipo: item.kind,
            preco: price,
            saldo_antes: gold,
            saldo_depois: newBalance,
            idempotency_key: key,
            destinatario_jogador_id: recipientId,
            item_presenteado_id: giftItem?.id ?? null,
            created_at: nowSQL(),
          })
          .returning("*");
        return { replay: false, receipt, newBalance, socialId };
      });

      // Comprou um cosmético equipável → já equipa (pode trocar depois)
      if (!result.replay && EQUIP_SLOTS.includes(item.kind)) {
        await this.equiparInterno(jogador.id, item.kind, item.id);
      }

      return this.customResponse.sucesso(response, result.replay ? "Compra já processada." : "Compra concluída.", {
        purchaseId: result.receipt.id,
        chargedGold: Number(result.receipt.preco),
        newBalance: result.newBalance,
        grantedItemId: result.receipt.item_presenteado_id ?? result.receipt.item_id,
        purchasedAt: result.receipt.created_at,
        replayed: result.replay,
        socialId: (result as any).socialId ?? null,
      });
    } catch (error) {
      return this.fail(response, error, "Erro ao concluir a compra.");
    }
  }

  private async criarSocial(
    trx: TransactionClientContract,
    jogadorId: number,
    item: ShopItem,
    request: HttpContextContract["request"]
  ): Promise<number> {
    const tipo = String(item.effect);
    const conteudo = sanitizeMessage(request.input("message"));
    const duracao = SOCIAL_DURATION_MS[tipo];

    if (tipo === "mural" || tipo === "shout") {
      if (conteudo.length < 3) throw new ShopError(400, `Escreva uma mensagem de 3 a ${SOCIAL_MAX_CHARS} caracteres.`);
      // anti-spam: 1 ativação ativa por tipo por jogador
      const ativa = await trx
        .from("tb_shop_social")
        .where({ jogador_id: jogadorId, tipo, status: "ativo" })
        .where("expira_em", ">", nowSQL())
        .first();
      if (ativa) throw new ShopError(409, "Você já tem uma mensagem desse tipo ativa.");
    }

    let alvo: number | null = null;
    if (tipo === "prank" || tipo === "mural") {
      const raw = Number(request.input("targetId"));
      alvo = Number.isInteger(raw) && raw > 0 ? raw : tipo === "mural" ? jogadorId : null;
      if (!alvo) throw new ShopError(400, "Escolha o jogador da placa.");
      if (tipo === "prank" && alvo === jogadorId) throw new ShopError(400, "Escolha outro jogador.");
      const alvoRow = await trx.from("tb_jogadores").where("id", alvo).first();
      if (!alvoRow) throw new ShopError(404, "Jogador não encontrado.");
    }

    const [row] = await trx
      .table("tb_shop_social")
      .insert({
        jogador_id: jogadorId,
        alvo_jogador_id: alvo,
        item_id: item.id,
        tipo,
        conteudo: tipo === "prank" ? sanitizeMessage(request.input("message")) || null : conteudo,
        // placa de zoeira só vale depois do aceite; expiração começa no aceite
        status: tipo === "prank" ? "pendente_consentimento" : "ativo",
        expira_em: tipo === "prank" ? null : DateTime.now().plus({ milliseconds: duracao }).toSQL(),
        created_at: nowSQL(),
      })
      .returning("id");
    return Number((row as any)?.id ?? row);
  }

  // ── PUT /api/shop-t3/equipment/:slot   body: { itemId | null } ──────────
  public async equip({ auth, params, request, response }: HttpContextContract) {
    try {
      const { jogador } = await this.jogadorDoUsuario(auth);
      const slot = String(params.slot) as ShopKind;
      if (!EQUIP_SLOTS.includes(slot)) throw new ShopError(400, "Slot inválido.");
      const raw = request.input("itemId");
      const itemId = raw === null || raw === undefined || raw === "" ? null : String(raw);

      if (itemId) {
        const item = findItem(itemId);
        if (!item || item.kind !== slot) throw new ShopError(400, "Esse item não pertence a este slot.");
        const owned = await Database.from("tb_jogadores_cosmeticos").where({ jogador_id: jogador.id, codigo: itemId }).first();
        if (!owned) throw new ShopError(403, "Você não possui esse item.");
      }
      await this.equiparInterno(jogador.id, slot, itemId);
      return this.customResponse.sucesso(response, itemId ? "Item equipado." : "Item removido.", { slot, itemId });
    } catch (error) {
      return this.fail(response, error, "Erro ao equipar.");
    }
  }

  /** Grava o slot e mantém moldura/título do perfil antigo sincronizados */
  private async equiparInterno(jogadorId: number, slot: ShopKind, itemId: string | null) {
    await Database.transaction(async (trx) => {
      if (itemId) {
        await trx.rawQuery(
          `insert into tb_shop_equipamentos (jogador_id, slot, item_id, updated_at)
           values (?, ?, ?, now())
           on conflict (jogador_id, slot) do update set item_id = excluded.item_id, updated_at = now()`,
          [jogadorId, slot, itemId]
        );
      } else {
        await trx.from("tb_shop_equipamentos").where({ jogador_id: jogadorId, slot }).delete();
      }
      const item = itemId ? findItem(itemId) : undefined;
      if (slot === "frame") {
        await trx.from("tb_jogadores").where("id", jogadorId).update({ moldura_equipada: item?.frame ? FRAME_ASSET(item.frame) : null });
      }
      if (slot === "title") {
        await trx.from("tb_jogadores").where("id", jogadorId).update({ titulo_equipado: item?.effect ?? null });
      }
    });
  }

  // ── GET /api/shop-t3/equipped?ids=1,2,3 (público) ──────────────────────
  public async equipped({ request, response }: HttpContextContract) {
    const ids = String(request.input("ids", ""))
      .split(",")
      .map((x) => Number(x))
      .filter((x) => Number.isInteger(x) && x > 0)
      .slice(0, 200);
    if (!ids.length) return this.customResponse.sucesso(response, "Equipamentos.", { players: {} });
    const [rows, slotRows] = await Promise.all([
      Database.from("tb_shop_equipamentos").whereIn("jogador_id", ids).select("jogador_id", "slot", "item_id"),
      Database.from("tb_jogadores_cosmeticos").whereIn("jogador_id", ids).whereIn("codigo", ["showcase-4", "showcase-5"]).select("jogador_id", "codigo"),
    ]);
    const players: Record<number, Record<string, { id: string; effect?: string; art: string; frame?: string }>> = {};
    for (const r of rows) {
      const item = findItem(r.item_id);
      if (!item) continue;
      players[r.jogador_id] ??= {};
      players[r.jogador_id][r.slot] = { id: item.id, effect: item.effect, art: item.art, frame: item.frame ? FRAME_ASSET(item.frame) : undefined };
    }
    // vitrine de medalhas: 3 padrão + slots comprados (o 5º exige o 4º)
    const showcaseSlots: Record<number, number> = {};
    for (const id of ids) {
      const codes = slotRows.filter((r) => r.jogador_id === id).map((r) => r.codigo);
      showcaseSlots[id] = 3 + (codes.includes("showcase-4") ? 1 : 0) + (codes.includes("showcase-4") && codes.includes("showcase-5") ? 1 : 0);
    }
    return this.customResponse.sucesso(response, "Equipamentos.", { players, showcaseSlots });
  }

  // ── GET /api/shop-t3/social/feed (público): shoutouts e recados ativos ──
  public async socialFeed({ request, response }: HttpContextContract) {
    const alvo = Number(request.input("jogadorId"));
    const q = Database.from("tb_shop_social as s")
      .join("tb_jogadores as j", "j.id", "s.jogador_id")
      .leftJoin("tb_jogadores as a", "a.id", "s.alvo_jogador_id")
      .where("s.status", "ativo")
      .where("s.expira_em", ">", nowSQL())
      .orderBy("s.id", "desc")
      .limit(30)
      .select("s.id", "s.tipo", "s.conteudo", "s.expira_em", "s.jogador_id", "s.alvo_jogador_id", "j.nome as autor", "a.nome as alvo");
    if (Number.isInteger(alvo) && alvo > 0) q.where("s.alvo_jogador_id", alvo).whereIn("s.tipo", ["mural", "prank"]);
    else q.where("s.tipo", "shout");
    return this.customResponse.sucesso(response, "Feed social.", { items: await q });
  }

  // ── POST /api/shop-t3/social/:id/consent  body: { accept: boolean } ─────
  public async consent({ auth, params, request, response }: HttpContextContract) {
    try {
      const { jogador } = await this.jogadorDoUsuario(auth);
      const row = await Database.from("tb_shop_social").where("id", Number(params.id)).first();
      if (!row || row.alvo_jogador_id !== jogador.id) throw new ShopError(404, "Pedido não encontrado.");
      if (row.status !== "pendente_consentimento") throw new ShopError(409, "Esse pedido já foi respondido.");
      const accept = request.input("accept") === true || request.input("accept") === "true";
      await Database.from("tb_shop_social")
        .where("id", row.id)
        .update(
          accept
            ? { status: "ativo", consentido_em: nowSQL(), expira_em: DateTime.now().plus({ milliseconds: SOCIAL_DURATION_MS.prank }).toSQL() }
            : { status: "recusado" }
        );
      return this.customResponse.sucesso(response, accept ? "Placa aceita por 24h." : "Placa recusada.", {});
    } catch (error) {
      return this.fail(response, error, "Erro ao responder o pedido.");
    }
  }

  // ── POST /api/shop-t3/emotes   body: { emoteId } ───────────────────────
  public async sendEmote({ auth, request, response }: HttpContextContract) {
    try {
      const { jogador } = await this.jogadorDoUsuario(auth);
      const emoteId = String(request.input("emoteId", ""));
      const item = findItem(emoteId);
      if (!item || item.kind !== "emote") throw new ShopError(400, "Emote inválido.");
      const owned = await Database.from("tb_jogadores_cosmeticos").where({ jogador_id: jogador.id, codigo: emoteId }).first();
      if (!owned) throw new ShopError(403, "Compre este emote no Shop para usar.");
      const now = Date.now();
      const last = lastEmoteAt.get(jogador.id) ?? 0;
      if (now - last < EMOTE_COOLDOWN_MS) throw new ShopError(429, "Calma! Espere um pouco para mandar outro emote.");
      lastEmoteAt.set(jogador.id, now);
      pruneEmotes(now);
      const ev: EmoteEvent = { id: ++emoteSeq, jogadorId: jogador.id, emoteId, art: item.art, at: now };
      emoteEvents.push(ev);
      return this.customResponse.sucesso(response, "Emote enviado.", { event: ev });
    } catch (error) {
      return this.fail(response, error, "Erro ao enviar emote.");
    }
  }

  // ── GET /api/shop-t3/emotes?since=<id> — reações recentes (polling) ─────
  public async recentEmotes({ request, response }: HttpContextContract) {
    pruneEmotes();
    const since = Number(request.input("since", 0)) || 0;
    return this.customResponse.sucesso(response, "Emotes recentes.", {
      events: emoteEvents.filter((e) => e.id > since),
      serverNow: Date.now(),
    });
  }

  // ── DELETE /api/shop-t3/social/:id — remoção sempre gratuita ───────────
  public async removeSocial({ auth, params, response }: HttpContextContract) {
    try {
      const { user, jogador } = await this.jogadorDoUsuario(auth);
      const row = await Database.from("tb_shop_social").where("id", Number(params.id)).first();
      if (!row) throw new ShopError(404, "Item não encontrado.");
      const isAdmin = !!(user as any).usuario_admin;
      if (row.jogador_id !== jogador.id && row.alvo_jogador_id !== jogador.id && !isAdmin) {
        throw new ShopError(403, "Você não pode remover este item.");
      }
      await Database.from("tb_shop_social").where("id", row.id).update({ status: "removido" });
      return this.customResponse.sucesso(response, "Removido.", {});
    } catch (error) {
      return this.fail(response, error, "Erro ao remover.");
    }
  }
}
