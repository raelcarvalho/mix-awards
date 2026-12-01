import { HttpContextContract } from "@ioc:Adonis/Core/HttpContext";
import Database from "@ioc:Adonis/Lucid/Database";
import Jogadores from "App/Models/Jogadores";
import UsuarioAdm from "App/Models/UsuarioAdm";

const CUSTO_COMENTARIO = 10;
const POR_PAGINA = 10;
const MAX_CHARS = 500;

export default class ComentariosController {
  public async listar({ params, request, response }: HttpContextContract) {
    const page = Math.max(1, Number(request.input("page", 1)) || 1);
    const result = await Database.from("tb_jogadores_comentarios as c")
      .join("tb_jogadores as a", "a.id", "c.autor_jogador_id")
      .where("c.perfil_jogador_id", Number(params.id))
      .orderBy("c.created_at", "desc")
      .orderBy("c.id", "desc")
      .select("c.id", "c.texto", "c.created_at", "a.id as autor_id", "a.nome as autor_nome", "a.imagem as autor_imagem")
      .paginate(page, POR_PAGINA);

    const json = result.toJSON();
    return response.json({
      data: json.data,
      page: json.meta.current_page,
      lastPage: json.meta.last_page,
      total: json.meta.total,
      custo: CUSTO_COMENTARIO,
    });
  }

  public async excluir({ auth, params, response }: HttpContextContract) {
    const user = await auth.authenticate();
    const comentario = await Database.from("tb_jogadores_comentarios")
      .where("id", Number(params.comentarioId))
      .where("perfil_jogador_id", Number(params.id))
      .first();
    if (!comentario) return response.notFound({ message: "Comentário não encontrado." });

    const usuario = await UsuarioAdm.find(user.id);
    const autor = await Jogadores.query().where("usuario_adm_id", user.id).first();
    const podeExcluir = !!usuario?.usuario_admin || (!!autor && autor.id === comentario.autor_jogador_id);
    if (!podeExcluir) return response.forbidden({ message: "Sem permissão para excluir este comentário." });

    await Database.from("tb_jogadores_comentarios").where("id", comentario.id).delete();
    return response.json({ message: "Comentário excluído." });
  }

  public async criar({ auth, params, request, response }: HttpContextContract) {
    const user = await auth.authenticate();
    const texto = String(request.input("texto", "")).trim();
    if (!texto) return response.badRequest({ message: "Escreva um comentário." });
    if (texto.length > MAX_CHARS)
      return response.badRequest({ message: `Máximo de ${MAX_CHARS} caracteres.` });

    const perfilId = Number(params.id);
    const trx = await Database.transaction();
    try {
      const autor = await Jogadores.query({ client: trx })
        .where("usuario_adm_id", user.id)
        .forUpdate()
        .first();
      if (!autor) {
        await trx.rollback();
        return response.badRequest({ message: "Vincule um jogador à sua conta para comentar." });
      }
      const perfil = await Jogadores.query({ client: trx }).where("id", perfilId).first();
      if (!perfil) {
        await trx.rollback();
        return response.notFound({ message: "Jogador não encontrado." });
      }
      if ((autor.gold || 0) < CUSTO_COMENTARIO) {
        await trx.rollback();
        return response.badRequest({ message: `Gold insuficiente. Comentar custa ${CUSTO_COMENTARIO} gold.` });
      }

      autor.gold = (autor.gold || 0) - CUSTO_COMENTARIO;
      await autor.useTransaction(trx).save();
      await trx.table("tb_jogadores_comentarios").insert({
        perfil_jogador_id: perfilId,
        autor_jogador_id: autor.id,
        texto,
      });
      await trx.commit();
      return response.json({ message: "Comentário publicado.", saldo_atual: autor.gold });
    } catch (error) {
      await trx.rollback();
      return response.internalServerError({ message: "Erro ao publicar comentário." });
    }
  }
}
