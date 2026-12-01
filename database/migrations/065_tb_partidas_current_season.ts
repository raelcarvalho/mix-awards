import BaseSchema from "@ioc:Adonis/Lucid/Schema";

export default class SetCurrentSeasonOnPartidas extends BaseSchema {
  public async up() {
    await this.db.rawQuery(`ALTER TABLE tb_partidas ALTER COLUMN season_id SET DEFAULT 3`);
  }

  public async down() {
    await this.db.rawQuery(`ALTER TABLE tb_partidas ALTER COLUMN season_id SET DEFAULT 2`);
  }
}
