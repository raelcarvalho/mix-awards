import BaseSchema from "@ioc:Adonis/Lucid/Schema";

/**
 * Shop T3 — compras (recibos idempotentes), equipamento por slot e ativações sociais.
 * O inventário reaproveita tb_jogadores_cosmeticos (codigo = id do item, tipo = kind).
 */
export default class TbShopT3 extends BaseSchema {
  public async up() {
    if (!(await this.schema.hasTable("tb_shop_compras"))) {
      this.schema.createTable("tb_shop_compras", (table) => {
        table.increments("id").primary();
        table.integer("jogador_id").unsigned().notNullable().references("id").inTable("tb_jogadores").onDelete("CASCADE");
        table.string("item_id", 64).notNullable();
        table.string("tipo", 24).notNullable();
        table.integer("preco").notNullable();
        table.integer("saldo_antes").notNullable();
        table.integer("saldo_depois").notNullable();
        table.string("idempotency_key", 80).notNullable();
        table.integer("destinatario_jogador_id").unsigned().nullable().references("id").inTable("tb_jogadores").onDelete("SET NULL");
        table.string("item_presenteado_id", 64).nullable();
        table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(this.now());
        table.unique(["jogador_id", "idempotency_key"]);
        table.index(["jogador_id", "created_at"]);
      });
    }

    if (!(await this.schema.hasTable("tb_shop_equipamentos"))) {
      this.schema.createTable("tb_shop_equipamentos", (table) => {
        table.increments("id").primary();
        table.integer("jogador_id").unsigned().notNullable().references("id").inTable("tb_jogadores").onDelete("CASCADE");
        table.string("slot", 24).notNullable();
        table.string("item_id", 64).notNullable();
        table.timestamp("updated_at", { useTz: true }).notNullable().defaultTo(this.now());
        table.unique(["jogador_id", "slot"]);
      });
    }

    if (!(await this.schema.hasTable("tb_shop_social"))) {
      this.schema.createTable("tb_shop_social", (table) => {
        table.increments("id").primary();
        table.integer("jogador_id").unsigned().notNullable().references("id").inTable("tb_jogadores").onDelete("CASCADE");
        table.integer("alvo_jogador_id").unsigned().nullable().references("id").inTable("tb_jogadores").onDelete("CASCADE");
        table.string("item_id", 64).notNullable();
        table.string("tipo", 16).notNullable(); // mural | shout | prank
        table.string("conteudo", 120).nullable();
        // ativo | pendente_consentimento | recusado | removido
        table.string("status", 32).notNullable().defaultTo("ativo");
        table.timestamp("consentido_em", { useTz: true }).nullable();
        table.timestamp("expira_em", { useTz: true }).nullable();
        table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(this.now());
        table.index(["tipo", "status", "expira_em"]);
        table.index(["alvo_jogador_id", "status"]);
      });
    }
  }

  public async down() {
    this.schema.dropTableIfExists("tb_shop_social");
    this.schema.dropTableIfExists("tb_shop_equipamentos");
    this.schema.dropTableIfExists("tb_shop_compras");
  }
}
