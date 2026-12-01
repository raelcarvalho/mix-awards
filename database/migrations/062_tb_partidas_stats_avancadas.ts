import BaseSchema from "@ioc:Adonis/Lucid/Schema";

// Estatísticas extras do novo resultado da GC: HS, 1K-5K, bomba, dano,
// rounds jogados (por jogador) e linha do tempo de rounds (por partida).
const PJ_COLS = ["hs", "k1", "k2", "k3", "k4", "k5", "defuse", "bombe", "damage", "rounds_played"];

export default class TbPartidasStatsAvancadas extends BaseSchema {
  public async up() {
    this.schema.alterTable("tb_partidas_jogadores", (table) => {
      PJ_COLS.forEach((c) => table.integer(c).notNullable().defaultTo(0));
    });
    this.schema.alterTable("tb_partidas", (table) => {
      table.jsonb("rounds").nullable();
    });
  }

  public async down() {
    this.schema.alterTable("tb_partidas_jogadores", (table) => {
      PJ_COLS.forEach((c) => table.dropColumn(c));
    });
    this.schema.alterTable("tb_partidas", (table) => {
      table.dropColumn("rounds");
    });
  }
}
