import BaseSchema from "@ioc:Adonis/Lucid/Schema";

export default class TbJogadoresComentarios extends BaseSchema {
  protected tableName = "tb_jogadores_comentarios";

  public async up() {
    this.schema.createTable(this.tableName, (table) => {
      table.increments("id");
      table.integer("perfil_jogador_id").notNullable().references("id").inTable("tb_jogadores").onDelete("CASCADE");
      table.integer("autor_jogador_id").notNullable().references("id").inTable("tb_jogadores").onDelete("CASCADE");
      table.string("texto", 500).notNullable();
      table.timestamp("created_at", { useTz: true }).notNullable().defaultTo(this.now());
      table.index(["perfil_jogador_id", "created_at"], "tb_jogadores_comentarios_perfil_idx");
    });
  }

  public async down() {
    this.schema.dropTable(this.tableName);
  }
}
