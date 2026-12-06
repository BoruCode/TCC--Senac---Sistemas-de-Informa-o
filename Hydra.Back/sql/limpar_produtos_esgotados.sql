-- ============================================================
-- Limpeza de produtos ESGOTADOS (quantidade = 0) — loja 1 (VIVO)
--
-- Rode em partes, na ordem:
--   1) PRÉVIA      — veja o que vai sair, antes de apagar
--   2) EXCLUIR     — apaga os esgotados que NUNCA foram vendidos
--   3) INATIVAR    — os que já tiveram venda não podem ser apagados
--                    (itens_venda ON DELETE RESTRICT, RN03): ficam
--                    inativos, somem da venda e da busca, e o histórico
--                    de vendas continua consultável
--
-- Ao excluir, o banco apaga junto (ON DELETE CASCADE): movimentações de
-- estoque, lotes, itens de documentos de entrada/saída e promoções do
-- produto. Faça backup antes se quiser guardar esse histórico:
--     mysqldump -u root -p hydra_db > backup_antes_limpeza.sql
-- ============================================================

SET @id_loja = 1;


-- ------------------------------------------------------------
-- 1) PRÉVIA: produtos esgotados e o que acontece com cada um
-- ------------------------------------------------------------
SELECT p.id_produto,
       f.nome  AS filial,
       p.nome,
       p.categoria,
       p.quantidade,
       p.status,
       CASE WHEN EXISTS (SELECT 1 FROM itens_venda iv WHERE iv.id_produto = p.id_produto)
            THEN 'TEM VENDA -> será INATIVADO'
            ELSE 'sem venda -> será EXCLUÍDO'
       END AS acao
  FROM produtos p
  JOIN filiais f ON f.id_filial = p.id_filial
 WHERE p.id_loja = @id_loja
   AND p.quantidade <= 0
 ORDER BY acao, f.nome, p.categoria, p.nome;


-- ------------------------------------------------------------
-- 2) EXCLUIR os esgotados sem nenhuma venda
--
--    Quer apagar só ALGUNS? Descomente a linha "AND p.id_produto IN (...)"
--    e coloque os ids escolhidos na prévia acima.
-- ------------------------------------------------------------
START TRANSACTION;

DELETE p
  FROM produtos p
 WHERE p.id_loja = @id_loja
   AND p.quantidade <= 0
   AND NOT EXISTS (SELECT 1 FROM itens_venda iv WHERE iv.id_produto = p.id_produto)
   -- AND p.id_produto IN (10, 11, 12)
;

SELECT ROW_COUNT() AS produtos_excluidos;

-- Conferiu e está certo? COMMIT;   Algo errado? ROLLBACK;
COMMIT;


-- ------------------------------------------------------------
-- 3) INATIVAR os esgotados que já tiveram venda (não podem ser apagados)
-- ------------------------------------------------------------
UPDATE produtos p
   SET p.status = 'inativo'
 WHERE p.id_loja = @id_loja
   AND p.quantidade <= 0
   AND p.status = 'ativo'
   AND EXISTS (SELECT 1 FROM itens_venda iv WHERE iv.id_produto = p.id_produto)
   -- AND p.id_produto IN (10, 11, 12)
;

SELECT ROW_COUNT() AS produtos_inativados;
